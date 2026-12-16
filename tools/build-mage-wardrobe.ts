import type { Accessor, Document, Material, Primitive, Skin } from '@gltf-transform/core';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { Color, CylinderGeometry, MathUtils, Matrix3, SphereGeometry, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { choice, choiceList, colour, each, fields, text, textList } from '../sim/content/read.ts';
import colours from './mage-wardrobe-colours.json' with { type: 'json' };

const WARDROBE = {
  source: 'public/models/wear/mage/default.glb',
  model: 'models/wear/mage/wardrobe.glb',
  definitions: 'data/wearables.json',
  headJoint: 'DEF-spine.006',
  headPin: [0.032, 1.437, 0.079],
  clasp: [-0.073, 1.224, 0.105],
  accentDepth: 0.003,
  atlasLimit: 768,
  shade: 0.42,
  shadeFloor: 145,
  trim: 0.76,
  stockingSeam: 0.465,
  stockingShade: '#34323c',
  seamInner: 0.045,
  seamOuter: 0.103,
  sideSpread: 0.065,
  depthCenter: 0.007,
  depthSpread: 0.09,
  normalSample: 0.0001,
} as const;

const PANELS = ['Top', 'Sleeves', 'Gloves', 'Leggings', 'Boots'] as const;
type Panel = (typeof PANELS)[number];
const CUT_NAMES = ['Woven', 'Leather', 'Mail', 'Plate'] as const;
type CutName = (typeof CUT_NAMES)[number];

interface Cut {
  readonly id: CutName;
  readonly relief: number;
  readonly clothMetal: number;
  readonly clothRough: number;
  readonly jewelSides: number;
  readonly pinWidth: number;
  readonly pinHeight: number;
}

const CUTS: readonly Cut[] = [
  { id: 'Woven', relief: 0.002, clothMetal: 0, clothRough: 0.90, jewelSides: 12, pinWidth: 0.007, pinHeight: 0.009 },
  { id: 'Leather', relief: 0.004, clothMetal: 0, clothRough: 0.68, jewelSides: 8, pinWidth: 0.009, pinHeight: 0.009 },
  { id: 'Mail', relief: 0.006, clothMetal: 0.17, clothRough: 0.57, jewelSides: 6, pinWidth: 0.011, pinHeight: 0.009 },
  { id: 'Plate', relief: 0.008, clothMetal: 0.24, clothRough: 0.48, jewelSides: 4, pinWidth: 0.010, pinHeight: 0.012 },
];

const SHAPING = {
  top: { relief: [0.968, 1.044, 1.169], piping: [0.942, 0.976, 1.006] },
  sleeves: { relief: [0.30, 0.40, 0.452], piping: [0.35, 0.42, 0.452] },
  gloves: { piping: [0.458, 0.484, 0.515] },
  leggings: { relief: [0.52, 0.685, 0.895], piping: [0.105, 0.126, 0.15], halfWidth: 0.078 },
  boots: { relief: [0.045, 0.25, 0.420], piping: [0.315, 0.384, 0.432], sole: [0.015, 0.048], halfWidth: 0.070 },
} as const;

const JEWELLERY = {
  settingDepth: 0.006,
  settingTilt: Math.PI / 2,
  jewelTurn: Math.PI / 4,
  gemRings: 4,
  gemScale: 0.73,
  gemDepth: 0.003,
  gemLift: 0.003,
  claspScale: 0.80,
} as const;

interface GarmentDesign {
  readonly item: string;
  readonly cut: CutName;
  readonly tint: string;
  readonly panels: readonly Panel[];
}

function readGarments(value: unknown): GarmentDesign[] {
  return Object.entries(fields(value, 'Mage wardrobe colours')).map(([item, raw]): GarmentDesign => {
    const where: string = `Mage wardrobe colours.${item}`;
    const design = fields(raw, where);
    const panels: readonly Panel[] = choiceList(design, 'panels', PANELS, where);
    if (panels.length === 0 || new Set(panels).size !== panels.length) throw new Error(`${where} needs one or more distinct clothing panels`);
    return { item, cut: choice(design, 'cut', CUT_NAMES, where), tint: colour(design, 'tint', where), panels };
  });
}

interface Vertex {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

interface PanelDetail {
  readonly lift: number;
  readonly piping: number;
  readonly axis: number;
}

function required<T>(value: T | null | undefined, label: string): T {
  if (value === null || value === undefined) throw new Error(`Missing ${label}`);
  return value;
}

function band(value: number, start: number, crest: number, end: number): number {
  return MathUtils.smoothstep(value, start, crest) * (1 - MathUtils.smoothstep(value, crest, end));
}

function detail(panel: Panel, { x, y, z }: Vertex): PanelDetail {
  switch (panel) {
    case 'Top':
      return { lift: band(y, ...SHAPING.top.relief), piping: band(y, ...SHAPING.top.piping), axis: x };
    case 'Sleeves':
      return { lift: band(Math.abs(x), ...SHAPING.sleeves.relief), piping: band(Math.abs(x), ...SHAPING.sleeves.piping), axis: z };
    case 'Gloves':
      return { lift: 0, piping: band(Math.abs(x), ...SHAPING.gloves.piping), axis: z };
    case 'Leggings':
      return { lift: band(y, ...SHAPING.leggings.relief), piping: band(Math.abs(x), ...SHAPING.leggings.piping), axis: x - Math.sign(x) * SHAPING.leggings.halfWidth };
    case 'Boots':
      return { lift: band(y, ...SHAPING.boots.relief), piping: Math.max(band(y, ...SHAPING.boots.piping), 1 - MathUtils.smoothstep(y, ...SHAPING.boots.sole)), axis: x - Math.sign(x) * SHAPING.boots.halfWidth };
  }
  throw new Error('Unknown Mage clothing panel');
}

function atlas(document: Document, source: Primitive): ReturnType<Document['createTexture']> {
  const original = required(source.getMaterial()?.getBaseColorTexture()?.getImage(), 'outfit texture');
  const filter = `scale=${WARDROBE.atlasLimit}:${WARDROBE.atlasLimit},format=gray,lut=y='${WARDROBE.shade}*val+${WARDROBE.shadeFloor}'`;
  const pixels: Buffer = execFileSync('ffmpeg', [
    '-v', 'error', '-threads', '1', '-i', 'pipe:0', '-vf', filter,
    '-threads', '1', '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', 'pipe:1',
  ], { input: Buffer.from(original) });
  return document.createTexture('Mage fabric detail').setImage(new Uint8Array(pixels)).setMimeType('image/png');
}

function shaped(panel: Panel, cut: Cut, x: number, y: number, z: number): Vector3 {
  const guide: PanelDetail = detail(panel, { x, y, z });
  const lift: number = cut.relief * guide.lift;
  const spread: number = MathUtils.clamp(guide.axis / WARDROBE.sideSpread, -1, 1);
  const xLift: number = panel === 'Sleeves' ? 0 : spread * lift;
  const zLift: number = MathUtils.clamp((z - WARDROBE.depthCenter) / WARDROBE.depthSpread, -1, 1) * lift;
  return new Vector3(x + xLift, y, z + zLift);
}

function panelNormal(panel: Panel, cut: Cut, x: number, y: number, z: number): Matrix3 {
  const d: number = WARDROBE.normalSample;
  const amount: number = 1 / (2 * d);
  const alongX: Vector3 = shaped(panel, cut, x + d, y, z).sub(shaped(panel, cut, x - d, y, z)).multiplyScalar(amount);
  const alongY: Vector3 = shaped(panel, cut, x, y + d, z).sub(shaped(panel, cut, x, y - d, z)).multiplyScalar(amount);
  const alongZ: Vector3 = shaped(panel, cut, x, y, z + d).sub(shaped(panel, cut, x, y, z - d)).multiplyScalar(amount);
  return new Matrix3().set(
    alongX.x, alongY.x, alongZ.x,
    alongX.y, alongY.y, alongZ.y,
    alongX.z, alongY.z, alongZ.z,
  ).invert().transpose();
}

function panelVariant(document: Document, source: Primitive, panel: Panel, cut: Cut, fabric: Material): Primitive {
  const piece: Primitive = source.clone();
  const position = required(source.getAttribute('POSITION'), panel);
  const normal = required(source.getAttribute('NORMAL'), `${panel} normals`);
  const points: Float32Array = new Float32Array(position.getCount() * 3);
  const normals: Float32Array = new Float32Array(points.length);
  const point: number[] = [];
  const direction: number[] = [];
  for (let i: number = 0; i < position.getCount(); i += 1) {
    position.getElement(i, point);
    const [x = 0, y = 0, z = 0] = point;
    shaped(panel, cut, x, y, z).toArray(points, i * 3);
    normal.getElement(i, direction);
    new Vector3().fromArray(direction).applyNormalMatrix(panelNormal(panel, cut, x, y, z)).toArray(normals, i * 3);
  }
  return piece
    .setAttribute('POSITION', document.createAccessor().setType('VEC3').setArray(points))
    .setAttribute('NORMAL', document.createAccessor().setType('VEC3').setArray(normals))
    .setMaterial(fabric);
}

function dyedPanel(document: Document, cutMesh: Primitive, restPosition: Accessor, panel: Panel, tint: string): Primitive {
  const colors: Float32Array = new Float32Array(restPosition.getCount() * 3);
  const main: Color = new Color(tint);
  const stocking: Color = new Color(WARDROBE.stockingShade);
  const mixed: Color = new Color();
  const point: number[] = [];
  for (let i: number = 0; i < restPosition.getCount(); i += 1) {
    restPosition.getElement(i, point);
    const [x = 0, y = 0, z = 0] = point;
    const shade: number = 1 - detail(panel, { x, y, z }).piping * (1 - WARDROBE.trim);
    const hem: number = panel === 'Boots' || panel === 'Leggings'
      ? 1 - MathUtils.smoothstep(Math.abs(y - WARDROBE.stockingSeam), WARDROBE.seamInner, WARDROBE.seamOuter)
      : 0;
    mixed.copy(main).multiplyScalar(shade).lerp(stocking, hem);
    colors.set([mixed.r, mixed.g, mixed.b], i * 3);
  }
  return cutMesh.clone().setAttribute('COLOR_0', document.createAccessor().setType('VEC3').setArray(colors));
}

interface Anchor {
  readonly point: Vector3;
  readonly joints: readonly number[];
  readonly weights: readonly number[];
}

function claspAnchor(source: Primitive): Anchor {
  const positions = required(source.getAttribute('POSITION'), 'top positions');
  const joints = required(source.getAttribute('JOINTS_0'), 'top joints');
  const weights = required(source.getAttribute('WEIGHTS_0'), 'top weights');
  const target: Vector3 = new Vector3(...WARDROBE.clasp);
  const here: Vector3 = new Vector3();
  let best: number = 0;
  let bestDistance: number = Infinity;
  for (let i: number = 0; i < positions.getCount(); i += 1) {
    here.fromArray(positions.getElement(i, []));
    const distance: number = target.distanceToSquared(here);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  }
  const point: Vector3 = new Vector3().fromArray(positions.getElement(best, []));
  point.z += WARDROBE.accentDepth;
  return { point, joints: joints.getElement(best, []), weights: weights.getElement(best, []) };
}

function floats(geometry: BufferGeometry, key: string): Float32Array {
  return Float32Array.from(geometry.getAttribute(key).array);
}

function repeated<T extends Uint16Array | Float32Array>(target: T, values: readonly number[]): T {
  for (let i: number = 0; i < target.length; i += values.length) target.set(values, i);
  return target;
}

function accessory(document: Document, geometry: BufferGeometry, anchor: Anchor, material: Material): Primitive {
  geometry.translate(anchor.point.x, anchor.point.y, anchor.point.z);
  const count: number = geometry.getAttribute('position').count;
  const positions: Accessor = document.createAccessor().setType('VEC3').setArray(floats(geometry, 'position'));
  const normals: Accessor = document.createAccessor().setType('VEC3').setArray(floats(geometry, 'normal'));
  const joints: Accessor = document.createAccessor().setType('VEC4').setArray(repeated(new Uint16Array(count * 4), anchor.joints));
  const weights: Accessor = document.createAccessor().setType('VEC4').setArray(repeated(new Float32Array(count * 4), anchor.weights));
  const piece: Primitive = document.createPrimitive().setAttribute('POSITION', positions).setAttribute('NORMAL', normals)
    .setAttribute('JOINTS_0', joints).setAttribute('WEIGHTS_0', weights).setMaterial(material);
  const indices = geometry.getIndex();
  if (indices !== null) piece.setIndices(document.createAccessor().setType('SCALAR').setArray(Uint16Array.from(indices.array)));
  geometry.dispose();
  return piece;
}

function addPiece(document: Document, skin: Skin, name: string, primitive: Primitive): void {
  const scene = required(document.getRoot().listScenes()[0], 'wardrobe scene');
  scene.addChild(document.createNode(name).setMesh(document.createMesh(name).addPrimitive(primitive)).setSkin(skin));
}

function jewellery(document: Document, skin: Skin, label: string, cut: Cut, anchor: Anchor, width: number, height: number): void {
  const metal: Material = document.createMaterial('Mage jewellery setting').setRoughnessFactor(0.41).setMetallicFactor(0.57);
  const stone: Material = document.createMaterial('Mage jewellery stone').setRoughnessFactor(0.31).setMetallicFactor(0.25);
  const setting: BufferGeometry = new CylinderGeometry(1, 1, 1, cut.jewelSides).rotateX(JEWELLERY.settingTilt).rotateZ(JEWELLERY.jewelTurn).scale(width, height, JEWELLERY.settingDepth);
  const jewel: BufferGeometry = new SphereGeometry(1, cut.jewelSides, JEWELLERY.gemRings).rotateZ(JEWELLERY.jewelTurn)
    .scale(width * JEWELLERY.gemScale, height * JEWELLERY.gemScale, JEWELLERY.gemDepth).translate(0, 0, JEWELLERY.gemLift);
  addPiece(document, skin, `Mage_${label}_${cut.id}_Setting`, accessory(document, setting, anchor, metal));
  addPiece(document, skin, `Mage_${label}_${cut.id}_Stone`, accessory(document, jewel, anchor, stone));
}

function checkPieces(document: Document): void {
  const meshes: ReadonlySet<string> = new Set(document.getRoot().listNodes().filter((node): boolean => node.getMesh() !== null).map((node): string => node.getName()));
  const raw: unknown = JSON.parse(readFileSync(WARDROBE.definitions, 'utf8'));
  for (const def of each(raw, WARDROBE.definitions, fields)) {
    const id: string = text(def, 'id', WARDROBE.definitions);
    if (text(def, 'model', id) !== WARDROBE.model) continue;
    const pieces: readonly string[] = textList(def, 'pieces', id);
    const absent: readonly string[] = pieces.filter((piece: string): boolean => !meshes.has(piece));
    if (pieces.length === 0) throw new Error(`${id} does not name any Mage wardrobe pieces`);
    if (absent.length > 0) throw new Error(`${id} refers to missing Mage wardrobe pieces: ${absent.join(', ')}`);
  }
}

async function build(): Promise<void> {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const io: NodeIO = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const document: Document = await io.read(WARDROBE.source);
  const original = document.getRoot().listNodes().filter((node): boolean => node.getMesh() !== null);
  const top = required(original.find((node): boolean => node.getName() === 'Mage_Top'), 'reference top');
  const topMesh = required(top.getMesh()?.listPrimitives()[0], 'reference top geometry');
  const skin: Skin = required(top.getSkin(), 'reference skin');
  const head: number = skin.listJoints().findIndex((joint): boolean => joint.getName() === WARDROBE.headJoint);
  if (head < 0) throw new Error('The reference outfit is missing the head joint');
  const pin: Anchor = { point: new Vector3(...WARDROBE.headPin), joints: [head, 0, 0, 0], weights: [1, 0, 0, 0] };
  const clasp: Anchor = claspAnchor(topMesh);
  const texture = atlas(document, topMesh);
  const garments: readonly GarmentDesign[] = readGarments(colours);
  for (const cut of CUTS) {
    const fabric: Material = document.createMaterial(`Mage ${cut.id} fabric`).setRoughnessFactor(cut.clothRough).setMetallicFactor(cut.clothMetal).setBaseColorTexture(texture);
    for (const panel of PANELS) {
      const source = required(original.find((node): boolean => node.getName() === `Mage_${panel}`)?.getMesh()?.listPrimitives()[0], panel);
      const restPosition = required(source.getAttribute('POSITION'), panel);
      const cutMesh: Primitive = panelVariant(document, source, panel, cut, fabric);
      for (const design of garments) {
        if (design.cut !== cut.id || !design.panels.includes(panel)) continue;
        addPiece(document, skin, `Mage_${panel}_${design.item}`, dyedPanel(document, cutMesh, restPosition, panel, design.tint));
      }
    }
    jewellery(document, skin, 'Head', cut, pin, cut.pinWidth, cut.pinHeight);
    jewellery(document, skin, 'Clasp', cut, clasp, cut.pinWidth * JEWELLERY.claspScale, cut.pinHeight * JEWELLERY.claspScale);
  }
  for (const node of original) node.dispose();
  checkPieces(document);
  await document.transform(prune({ keepLeaves: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }));
  const buffer = required(document.getRoot().listBuffers()[0], 'wardrobe buffer');
  for (const accessor of document.getRoot().listAccessors()) accessor.setBuffer(buffer);
  document.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(`public/${WARDROBE.model}`, document);
}

await build();
