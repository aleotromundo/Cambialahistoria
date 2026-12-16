import type { IUniform } from 'three';
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, NormalBlending, ShaderMaterial } from 'three';

type Point = readonly [number, number, number];
type Flow = readonly [number, number];

export const PLUMAGE = {
  beakTip: [0, 0.04, 0.84] as Point,
  beakHook: [0, -0.02, 0.77] as Point,
  beakTop: [0, 0.14, 0.62] as Point,
  crown: [0, 0.22, 0.42] as Point,
  nape: [0, 0.19, 0.22] as Point,
  throat: [0, -0.02, 0.46] as Point,
  crestTop: [0, 0.30, 0.16] as Point,
  crestTail: [0, 0.27, -0.08] as Point,
  backFront: [0, 0.17, 0.14] as Point,
  backMid: [0, 0.15, -0.16] as Point,
  rump: [0, 0.09, -0.50] as Point,
  breastFront: [0, -0.14, 0.22] as Point,
  breastMid: [0, -0.16, -0.06] as Point,
  belly: [0, -0.09, -0.34] as Point,
  tailCentreTip: [0, 0.05, -1.36] as Point,
  hinge: 0.14,
  downstroke: 0.70,
  camber: 0.26,
  tuck: 0.15,
  sweep: 0.09,
  wingbeat: 20,
} as const;

interface FeatherSpec {
  readonly rootA: Point;
  readonly rootB: Point;
  readonly midA: Point;
  readonly midB: Point;
  readonly tip: Point;
  readonly rootHeat: number;
  readonly midHeat: number;
  readonly tipHeat: number;
  readonly band: number;
}

export const FIREBIRD_VERTEX: string = `
attribute vec3 aFolded;
attribute vec3 aFoldedNormal;
attribute float aHeat;
attribute vec2 aFlow;
uniform float uTime;
uniform float uBeat;
varying vec3 vNormal;
varying vec3 vViewDir;
varying float vHeat;
varying vec2 vFlow;
void main() {
  vec3 pos = mix(position, aFolded, uBeat);
  float outer = smoothstep(0.35, 1.0, aHeat);
  float flutter = sin(uTime * 11.0 - aFlow.x * 6.5 + abs(pos.x) * 3.4) * 0.032 * outer * step(0.001, abs(pos.x));
  pos.y += flutter;
  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  vec3 morphedNormal = normalize(mix(normal, aFoldedNormal, uBeat));
  vNormal = normalize(normalMatrix * morphedNormal);
  vViewDir = normalize(-mvPosition.xyz);
  vHeat = aHeat;
  vFlow = aFlow;
  gl_Position = projectionMatrix * mvPosition;
}
`;

export const FIREBIRD_FRAGMENT: string = `
uniform float uTime;
varying vec3 vNormal;
varying vec3 vViewDir;
varying float vHeat;
varying vec2 vFlow;
float birdHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float birdNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(birdHash(i), birdHash(i + vec2(1.0, 0.0)), u.x),
    mix(birdHash(i + vec2(0.0, 1.0)), birdHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float birdFbm(vec2 p) {
  return birdNoise(p) * 0.62 + birdNoise(p * 2.17 + vec2(4.1, 2.3)) * 0.38;
}
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(vViewDir);
  float ndv = clamp(abs(dot(n, v)), 0.0, 1.0);
  float edge = clamp(1.0 - ndv, 0.0, 1.0);
  float rim = pow(edge, 2.1);
  float key = 0.66 + 0.34 * clamp(dot(n, normalize(vec3(0.25, 0.85, 0.45))), -1.0, 1.0);
  float stream = birdFbm(vec2(vFlow.x * 2.8 - uTime * 4.4, vFlow.y * 3.6));
  float vein = smoothstep(0.45, 0.92, 1.0 - abs(vFlow.y * 2.0 - 1.0));
  float cool = clamp(vHeat + (0.50 - stream) * 0.30 - vein * 0.14 - rim * 0.16, 0.0, 1.0);
  vec3 heart = vec3(1.42, 1.02, 0.40);
  vec3 amber = vec3(1.12, 0.44, 0.05);
  vec3 molten = vec3(0.88, 0.19, 0.015);
  vec3 crimson = vec3(0.46, 0.035, 0.008);
  vec3 tone = mix(heart, amber, smoothstep(0.0, 0.28, cool));
  tone = mix(tone, molten, smoothstep(0.24, 0.64, cool));
  tone = mix(tone, crimson, smoothstep(0.60, 1.0, cool));
  tone *= key;
  tone += vec3(0.56, 0.24, 0.04) * rim * (1.0 - vHeat * 0.30);
  float tipFade = smoothstep(0.58, 1.0, vHeat);
  float lick = smoothstep(0.16, 0.76, stream + (1.0 - tipFade) * 0.58);
  float alpha = clamp(mix(0.96, 0.30, tipFade) * (0.56 + 0.44 * lick) + rim * 0.16, 0.0, 1.0);
  if (alpha < 0.04) discard;
  gl_FragColor = vec4(tone, alpha);
}
`;

function foldPoint(point: Point): Point {
  const [x, y, z] = point;
  if (x === 0) return point;
  const span: number = Math.abs(x);
  const arm: number = Math.max(0, span - PLUMAGE.hinge);
  if (arm <= 0) return point;
  const drop: number = arm * PLUMAGE.downstroke + arm * arm * PLUMAGE.camber;
  const tuck: number = arm * arm * PLUMAGE.tuck;
  const sweep: number = Math.max(0, arm - 0.32) * PLUMAGE.sweep;
  return [x - Math.sign(x) * tuck, y - drop, z + sweep];
}

function mirror(side: number, x: number, y: number, z: number): Point {
  return [side * x, y, z];
}

function primaryFeathers(side: number): readonly FeatherSpec[] {
  return [
    { rootA: mirror(side, 0.76, 0.42, 0.20), rootB: mirror(side, 0.90, 0.46, 0.02), midA: mirror(side, 1.14, 0.55, 0.00), midB: mirror(side, 1.17, 0.53, -0.16), tip: mirror(side, 1.48, 0.62, -0.28), rootHeat: 0.38, midHeat: 0.68, tipHeat: 1.0, band: 0.10 },
    { rootA: mirror(side, 0.70, 0.38, 0.08), rootB: mirror(side, 0.83, 0.40, -0.09), midA: mirror(side, 1.04, 0.48, -0.15), midB: mirror(side, 1.05, 0.46, -0.30), tip: mirror(side, 1.34, 0.53, -0.45), rootHeat: 0.42, midHeat: 0.72, tipHeat: 1.0, band: 0.28 },
    { rootA: mirror(side, 0.62, 0.34, -0.03), rootB: mirror(side, 0.75, 0.34, -0.18), midA: mirror(side, 0.93, 0.40, -0.28), midB: mirror(side, 0.91, 0.38, -0.42), tip: mirror(side, 1.17, 0.43, -0.58), rootHeat: 0.46, midHeat: 0.75, tipHeat: 1.0, band: 0.46 },
    { rootA: mirror(side, 0.54, 0.28, -0.12), rootB: mirror(side, 0.66, 0.28, -0.26), midA: mirror(side, 0.80, 0.32, -0.38), midB: mirror(side, 0.77, 0.30, -0.51), tip: mirror(side, 0.98, 0.33, -0.68), rootHeat: 0.50, midHeat: 0.78, tipHeat: 1.0, band: 0.64 },
    { rootA: mirror(side, 0.44, 0.22, -0.18), rootB: mirror(side, 0.56, 0.22, -0.31), midA: mirror(side, 0.66, 0.24, -0.46), midB: mirror(side, 0.62, 0.22, -0.57), tip: mirror(side, 0.79, 0.23, -0.73), rootHeat: 0.52, midHeat: 0.80, tipHeat: 1.0, band: 0.82 },
  ];
}

function secondaryFeathers(side: number): readonly FeatherSpec[] {
  return [
    { rootA: mirror(side, 0.36, 0.17, -0.24), rootB: mirror(side, 0.45, 0.17, -0.32), midA: mirror(side, 0.52, 0.16, -0.50), midB: mirror(side, 0.47, 0.14, -0.58), tip: mirror(side, 0.59, 0.14, -0.74), rootHeat: 0.46, midHeat: 0.76, tipHeat: 0.98, band: 0.20 },
    { rootA: mirror(side, 0.25, 0.12, -0.28), rootB: mirror(side, 0.35, 0.12, -0.35), midA: mirror(side, 0.38, 0.11, -0.52), midB: mirror(side, 0.32, 0.09, -0.59), tip: mirror(side, 0.40, 0.08, -0.73), rootHeat: 0.48, midHeat: 0.78, tipHeat: 0.98, band: 0.50 },
    { rootA: mirror(side, 0.15, 0.07, -0.31), rootB: mirror(side, 0.25, 0.08, -0.37), midA: mirror(side, 0.24, 0.07, -0.54), midB: mirror(side, 0.19, 0.06, -0.60), tip: mirror(side, 0.24, 0.05, -0.72), rootHeat: 0.50, midHeat: 0.80, tipHeat: 0.98, band: 0.80 },
  ];
}

function buildGeometry(): BufferGeometry {
  const positions: number[] = [];
  const folded: number[] = [];
  const heats: number[] = [];
  const flows: number[] = [];

  const pushVertex = (point: Point, heat: number, flow: Flow): void => {
    const down: Point = foldPoint(point);
    positions.push(point[0], point[1], point[2]);
    folded.push(down[0], down[1], down[2]);
    heats.push(heat);
    flows.push(flow[0], flow[1]);
  };

  const tri = (a: Point, b: Point, c: Point, ha: number, hb: number, hc: number, fa: Flow, fb: Flow, fc: Flow): void => {
    pushVertex(a, ha, fa);
    pushVertex(b, hb, fb);
    pushVertex(c, hc, fc);
  };

  const quad = (a: Point, b: Point, c: Point, d: Point, ha: number, hb: number, hc: number, hd: number, fa: Flow, fb: Flow, fc: Flow, fd: Flow): void => {
    tri(a, b, c, ha, hb, hc, fa, fb, fc);
    tri(a, c, d, ha, hc, hd, fa, fc, fd);
  };

  const addFeather = (feather: FeatherSpec): void => {
    const v0: number = feather.band;
    const v1: number = Math.min(1, feather.band + 0.16);
    quad(feather.rootA, feather.midA, feather.midB, feather.rootB, feather.rootHeat, feather.midHeat, feather.midHeat, feather.rootHeat, [0.1, v0], [0.58, v0], [0.58, v1], [0.1, v1]);
    tri(feather.midA, feather.tip, feather.midB, feather.midHeat, feather.tipHeat, feather.midHeat, [0.58, v0], [1.0, (v0 + v1) * 0.5], [0.58, v1]);
  };

  for (const side of [-1, 1]) {
    const cheek: Point = mirror(side, 0.08, 0.07, 0.50);
    const neckSide: Point = mirror(side, 0.11, 0.08, 0.34);
    const crestMid: Point = mirror(side, 0.05, 0.28, 0.20);
    const crestTip: Point = mirror(side, 0.13, 0.30, -0.10);
    const shoulder: Point = mirror(side, 0.17, 0.08, 0.22);
    const chestSide: Point = mirror(side, 0.15, -0.06, 0.14);
    const rib: Point = mirror(side, 0.16, -0.04, -0.10);
    const backSide: Point = mirror(side, 0.14, 0.11, -0.14);
    const hip: Point = mirror(side, 0.13, 0.02, -0.40);

    tri(PLUMAGE.beakTip, PLUMAGE.beakTop, cheek, 0.06, 0.12, 0.22, [0, 0.5], [0.1, 0.2], [0.14, 0.7]);
    tri(PLUMAGE.beakTip, cheek, PLUMAGE.beakHook, 0.06, 0.22, 0.14, [0, 0.5], [0.14, 0.7], [0.06, 0.9]);
    tri(PLUMAGE.beakHook, cheek, PLUMAGE.throat, 0.14, 0.22, 0.18, [0.06, 0.9], [0.14, 0.7], [0.18, 0.5]);
    tri(PLUMAGE.beakTop, PLUMAGE.crown, cheek, 0.12, 0.14, 0.22, [0.1, 0.2], [0.2, 0.5], [0.14, 0.7]);
    tri(PLUMAGE.crown, PLUMAGE.nape, neckSide, 0.14, 0.24, 0.30, [0.2, 0.5], [0.3, 0.5], [0.24, 0.8]);
    tri(PLUMAGE.crown, neckSide, cheek, 0.14, 0.30, 0.22, [0.2, 0.5], [0.24, 0.8], [0.14, 0.7]);
    tri(cheek, neckSide, PLUMAGE.throat, 0.22, 0.30, 0.18, [0.14, 0.7], [0.24, 0.8], [0.18, 0.5]);

    tri(PLUMAGE.crown, PLUMAGE.crestTop, crestMid, 0.16, 0.34, 0.46, [0.2, 0.5], [0.45, 0.5], [0.5, 0.8]);
    tri(PLUMAGE.crestTop, PLUMAGE.crestTail, crestMid, 0.34, 0.92, 0.46, [0.45, 0.5], [1.0, 0.5], [0.5, 0.8]);
    tri(PLUMAGE.crown, crestMid, PLUMAGE.nape, 0.16, 0.46, 0.26, [0.2, 0.5], [0.5, 0.8], [0.3, 0.5]);
    tri(crestMid, crestTip, PLUMAGE.nape, 0.46, 0.98, 0.28, [0.5, 0.8], [1.0, 0.9], [0.3, 0.5]);

    quad(PLUMAGE.nape, PLUMAGE.backFront, shoulder, neckSide, 0.24, 0.28, 0.26, 0.30, [0.3, 0.5], [0.42, 0.5], [0.42, 0.85], [0.28, 0.85]);
    quad(neckSide, shoulder, chestSide, PLUMAGE.throat, 0.30, 0.26, 0.22, 0.18, [0.28, 0.85], [0.42, 0.85], [0.44, 0.55], [0.2, 0.5]);
    tri(PLUMAGE.throat, chestSide, PLUMAGE.breastFront, 0.18, 0.22, 0.08, [0.2, 0.5], [0.44, 0.55], [0.38, 0.5]);
    quad(PLUMAGE.backFront, PLUMAGE.backMid, backSide, shoulder, 0.28, 0.36, 0.40, 0.26, [0.42, 0.5], [0.62, 0.5], [0.62, 0.85], [0.42, 0.85]);
    quad(PLUMAGE.backMid, PLUMAGE.rump, hip, backSide, 0.36, 0.44, 0.50, 0.40, [0.62, 0.5], [0.82, 0.5], [0.82, 0.85], [0.62, 0.85]);
    quad(shoulder, backSide, rib, chestSide, 0.26, 0.40, 0.36, 0.22, [0.42, 0.85], [0.62, 0.85], [0.62, 0.6], [0.44, 0.55]);
    quad(chestSide, rib, PLUMAGE.breastMid, PLUMAGE.breastFront, 0.22, 0.36, 0.16, 0.08, [0.44, 0.55], [0.62, 0.6], [0.62, 0.5], [0.38, 0.5]);
    quad(backSide, hip, PLUMAGE.belly, rib, 0.40, 0.50, 0.38, 0.36, [0.62, 0.85], [0.82, 0.85], [0.78, 0.5], [0.62, 0.6]);
    tri(rib, PLUMAGE.belly, PLUMAGE.breastMid, 0.36, 0.38, 0.16, [0.62, 0.6], [0.78, 0.5], [0.62, 0.5]);
    tri(hip, PLUMAGE.rump, PLUMAGE.belly, 0.50, 0.44, 0.38, [0.82, 0.85], [0.82, 0.5], [0.78, 0.5]);

    const midLead: Point = mirror(side, 0.48, 0.27, 0.27);
    const wrist: Point = mirror(side, 0.78, 0.42, 0.18);
    const handLead: Point = mirror(side, 1.06, 0.52, 0.04);
    const elbow: Point = mirror(side, 0.46, 0.21, -0.18);
    const outerElbow: Point = mirror(side, 0.74, 0.35, -0.16);
    const midUnder: Point = mirror(side, 0.46, 0.19, 0.13);
    const wristUnder: Point = mirror(side, 0.75, 0.34, 0.05);

    quad(shoulder, midLead, elbow, backSide, 0.28, 0.26, 0.52, 0.46, [0.22, 0.2], [0.46, 0.15], [0.54, 0.65], [0.32, 0.7]);
    quad(midLead, wrist, outerElbow, elbow, 0.26, 0.30, 0.54, 0.52, [0.46, 0.15], [0.74, 0.15], [0.76, 0.65], [0.54, 0.65]);
    tri(wrist, handLead, outerElbow, 0.30, 0.42, 0.54, [0.74, 0.15], [0.92, 0.20], [0.76, 0.65]);
    tri(backSide, elbow, hip, 0.46, 0.52, 0.56, [0.32, 0.7], [0.54, 0.65], [0.38, 0.9]);
    tri(shoulder, midUnder, midLead, 0.28, 0.38, 0.26, [0.22, 0.2], [0.44, 0.4], [0.46, 0.15]);
    quad(midLead, wrist, wristUnder, midUnder, 0.26, 0.30, 0.44, 0.38, [0.46, 0.15], [0.74, 0.15], [0.72, 0.45], [0.44, 0.4]);
    quad(chestSide, rib, elbow, midUnder, 0.28, 0.42, 0.52, 0.38, [0.22, 0.5], [0.42, 0.7], [0.54, 0.65], [0.44, 0.4]);
    quad(midUnder, wristUnder, outerElbow, elbow, 0.38, 0.44, 0.54, 0.52, [0.44, 0.4], [0.72, 0.45], [0.76, 0.65], [0.54, 0.65]);

    for (const feather of primaryFeathers(side)) addFeather(feather);
    for (const feather of secondaryFeathers(side)) addFeather(feather);

    const tailRoot: Point = mirror(side, 0.09, 0.06, -0.52);
    const tailMidC: Point = mirror(side, 0.07, 0.07, -0.88);
    const tailInnerMidA: Point = mirror(side, 0.11, 0.06, -0.82);
    const tailInnerMidB: Point = mirror(side, 0.22, 0.05, -0.85);
    const tailInnerTip: Point = mirror(side, 0.25, 0.03, -1.22);
    const tailOuterMidA: Point = mirror(side, 0.20, 0.05, -0.74);
    const tailOuterMidB: Point = mirror(side, 0.32, 0.04, -0.78);
    const tailOuterTip: Point = mirror(side, 0.45, 0.02, -1.08);

    tri(PLUMAGE.rump, tailRoot, tailMidC, 0.40, 0.46, 0.66, [0.2, 0.5], [0.25, 0.7], [0.62, 0.65]);
    tri(PLUMAGE.rump, tailMidC, PLUMAGE.tailCentreTip, 0.40, 0.66, 1.0, [0.2, 0.5], [0.62, 0.65], [1.0, 0.5]);
    quad(tailRoot, hip, tailInnerMidB, tailInnerMidA, 0.46, 0.50, 0.70, 0.66, [0.2, 0.3], [0.2, 0.6], [0.62, 0.6], [0.62, 0.3]);
    tri(tailInnerMidA, tailInnerMidB, tailInnerTip, 0.66, 0.70, 1.0, [0.62, 0.3], [0.62, 0.6], [1.0, 0.45]);
    quad(hip, mirror(side, 0.15, 0.03, -0.44), tailOuterMidB, tailOuterMidA, 0.50, 0.54, 0.74, 0.70, [0.2, 0.65], [0.2, 0.9], [0.62, 0.9], [0.62, 0.65]);
    tri(tailOuterMidA, tailOuterMidB, tailOuterTip, 0.70, 0.74, 1.0, [0.62, 0.65], [0.62, 0.9], [1.0, 0.78]);
  }

  const geometry: BufferGeometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aFolded', new Float32BufferAttribute(folded, 3));
  geometry.setAttribute('aHeat', new Float32BufferAttribute(heats, 1));
  geometry.setAttribute('aFlow', new Float32BufferAttribute(flows, 2));
  geometry.morphAttributes.position = [new Float32BufferAttribute(folded, 3)];
  geometry.computeVertexNormals();
  smoothNormals(geometry);

  const foldedTemp: BufferGeometry = new BufferGeometry();
  foldedTemp.setAttribute('position', new Float32BufferAttribute(folded, 3));
  foldedTemp.computeVertexNormals();
  smoothNormals(foldedTemp);
  const foldedNormal = foldedTemp.getAttribute('normal');
  geometry.setAttribute('aFoldedNormal', new Float32BufferAttribute(new Float32Array(foldedNormal.array), 3));
  foldedTemp.dispose();
  return geometry;
}

function smoothNormals(geometry: BufferGeometry): void {
  const pos = geometry.getAttribute('position');
  const norm = geometry.getAttribute('normal');
  const sums: Map<string, [number, number, number]> = new Map<string, [number, number, number]>();
  const keyAt = (index: number): string => `${Math.round(pos.getX(index) * 1000)},${Math.round(pos.getY(index) * 1000)},${Math.round(pos.getZ(index) * 1000)}`;
  for (let index: number = 0; index < pos.count; index += 1) {
    const key: string = keyAt(index);
    const held: [number, number, number] = sums.get(key) ?? [0, 0, 0];
    held[0] += norm.getX(index);
    held[1] += norm.getY(index);
    held[2] += norm.getZ(index);
    sums.set(key, held);
  }
  for (let index: number = 0; index < pos.count; index += 1) {
    const held: [number, number, number] | undefined = sums.get(keyAt(index));
    if (held === undefined) continue;
    const len: number = Math.hypot(held[0], held[1], held[2]);
    if (len > 1e-6) norm.setXYZ(index, held[0] / len, held[1] / len, held[2] / len);
  }
  norm.needsUpdate = true;
}

const SHARED_GEOMETRY: BufferGeometry = buildGeometry();

interface FirebirdUniforms {
  readonly [name: string]: IUniform<number>;
  readonly uTime: IUniform<number>;
  readonly uBeat: IUniform<number>;
}

export function firebirdMesh(): Mesh<BufferGeometry, ShaderMaterial> {
  const uniforms: FirebirdUniforms = {
    uTime: { value: 0 },
    uBeat: { value: 0 },
  };
  const material: ShaderMaterial = new ShaderMaterial({
    vertexShader: FIREBIRD_VERTEX,
    fragmentShader: FIREBIRD_FRAGMENT,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
    side: DoubleSide,
  });
  const mesh: Mesh<BufferGeometry, ShaderMaterial> = new Mesh(SHARED_GEOMETRY.clone(), material);
  mesh.renderOrder = 8;
  return mesh;
}

export function beatWings(mesh: Mesh, elapsed: number, phase: number): void {
  const beat: number = (1 + Math.sin(elapsed * PLUMAGE.wingbeat + phase)) / 2;
  if (mesh.morphTargetInfluences !== undefined) mesh.morphTargetInfluences[0] = beat;
  if (mesh.material instanceof ShaderMaterial) {
    const timeUniform = mesh.material.uniforms['uTime'];
    const beatUniform = mesh.material.uniforms['uBeat'];
    if (timeUniform !== undefined) timeUniform.value = elapsed + phase;
    if (beatUniform !== undefined) beatUniform.value = beat;
  }
}
