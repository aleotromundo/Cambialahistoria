import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Accessor, Document, Node, Primitive, Property, Skin } from '@gltf-transform/core';
import { Mesh, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { copyToDocument, dedup, join, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { Matrix3, Matrix4, Vector3 } from 'three';
import { simplifyDocument } from './simplify-model.ts';

const RIG = {
  target: 'public/models/characters/woman.glb',
  head: 'Head',
  pelvis: 'pelvis',
  weightSigma: 0.16,
  influences: 4,
  simplify: { targetTriangles: 100000, error: 0.008, minTriangles: 100 },
} as const;

export interface SkinSegment {
  readonly jointIndex: number;
  readonly from: readonly [number, number, number];
  readonly to: readonly [number, number, number];
}

export interface SkinWeights {
  readonly joints: readonly [number, number, number, number];
  readonly weights: readonly [number, number, number, number];
}

interface ModelBounds {
  readonly min: Vector3;
  readonly max: Vector3;
}

interface TargetRig {
  readonly head: Node;
  readonly skin: Skin;
  readonly segments: readonly SkinSegment[];
  readonly pelvis: Vector3;
  readonly lowY: number;
  readonly height: number;
}

function usage(): never {
  console.error('usage: node tools/rig-priestess.ts <source.glb> <output.glb>');
  process.exit(2);
}

export function autoSkinWeights(point: readonly [number, number, number], segments: readonly SkinSegment[]): SkinWeights {
  const joints: [number, number, number, number] = [-1, -1, -1, -1];
  const distances: [number, number, number, number] = [Infinity, Infinity, Infinity, Infinity];
  const [x, y, z] = point;
  for (const segment of segments) {
    const [fromX, fromY, fromZ] = segment.from;
    const [toX, toY, toZ] = segment.to;
    const axisX: number = toX - fromX;
    const axisY: number = toY - fromY;
    const axisZ: number = toZ - fromZ;
    const length: number = axisX * axisX + axisY * axisY + axisZ * axisZ;
    const share: number = length === 0 ? 0 : Math.min(1, Math.max(0, ((x - fromX) * axisX + (y - fromY) * axisY + (z - fromZ) * axisZ) / length));
    const dx: number = x - (fromX + axisX * share);
    const dy: number = y - (fromY + axisY * share);
    const dz: number = z - (fromZ + axisZ * share);
    const distance: number = dx * dx + dy * dy + dz * dz;
    for (let slot: number = 0; slot < RIG.influences; slot += 1) {
      const current: number = distances.at(slot) ?? Infinity;
      const currentJoint: number = joints.at(slot) ?? -1;
      if (distance > current || (distance === current && segment.jointIndex >= currentJoint)) continue;
      for (let move: number = RIG.influences - 1; move > slot; move -= 1) {
        distances[move] = distances.at(move - 1) ?? Infinity;
        joints[move] = joints.at(move - 1) ?? -1;
      }
      distances[slot] = distance;
      joints[slot] = segment.jointIndex;
      break;
    }
  }
  if ((joints.at(0) ?? -1) < 0) throw new Error('Cannot skin a vertex without a usable skeleton joint');
  const sigmaSquared: number = RIG.weightSigma * RIG.weightSigma;
  const weights: [number, number, number, number] = [0, 0, 0, 0];
  let total: number = 0;
  for (let slot: number = 0; slot < RIG.influences; slot += 1) {
    if ((joints.at(slot) ?? -1) < 0) continue;
    const distance: number = distances.at(slot) ?? Infinity;
    const weight: number = Math.exp(-distance / (2 * sigmaSquared));
    weights[slot] = weight;
    total += weight;
  }
  if (total <= 0) throw new Error('Cannot normalize automatic skin weights');
  for (let slot: number = 0; slot < RIG.influences; slot += 1) weights[slot] = (weights.at(slot) ?? 0) / total;
  const safeJoints: [number, number, number, number] = [
    Math.max(0, joints[0]),
    Math.max(0, joints[1]),
    Math.max(0, joints[2]),
    Math.max(0, joints[3]),
  ];
  return {
    joints: safeJoints,
    weights,
  };
}

function matrixOf(node: Node): Matrix4 {
  return new Matrix4().fromArray(node.getWorldMatrix());
}

function pointOf(node: Node, relativeTo: Matrix4): Vector3 {
  return new Vector3().setFromMatrixPosition(matrixOf(node)).applyMatrix4(relativeTo);
}

function targetRig(document: Document): TargetRig {
  const skin: Skin | undefined = document.getRoot().listSkins()[0];
  if (skin === undefined) throw new Error(`${RIG.target} has no skin`);
  const head: Node | undefined = document.getRoot().listNodes().find((node: Node): boolean => node.getName() === RIG.head && node.getMesh() !== null);
  if (head === undefined) throw new Error(`${RIG.target} has no skinned ${RIG.head} mesh`);
  const headWorld: Matrix4 = matrixOf(head);
  const headInverse: Matrix4 = headWorld.clone().invert();
  const joints: Node[] = skin.listJoints();
  const jointIndices: Map<Node, number> = new Map<Node, number>(joints.map((joint: Node, index: number): [Node, number] => [joint, index]));
  const segments: SkinSegment[] = joints.flatMap((joint: Node, jointIndex: number): SkinSegment[] => {
    if (joint.getName() === 'root') return [];
    const from: Vector3 = pointOf(joint, headInverse);
    const children: Node[] = joint.listChildren().filter((child: Node): boolean => jointIndices.has(child));
    const to: Vector3 = children
      .map((child: Node): Vector3 => pointOf(child, headInverse))
      .toSorted((a: Vector3, b: Vector3): number => b.distanceToSquared(from) - a.distanceToSquared(from))[0] ?? from;
    return [{ jointIndex, from: [from.x, from.y, from.z], to: [to.x, to.y, to.z] }];
  });
  if (segments.length === 0) throw new Error(`${RIG.target} has no deforming joints`);
  const pelvisJoint: Node | undefined = joints.find((joint: Node): boolean => joint.getName() === RIG.pelvis);
  if (pelvisJoint === undefined) throw new Error(`${RIG.target} has no ${RIG.pelvis} joint`);
  const pelvis: Vector3 = pointOf(pelvisJoint, headInverse);
  const yValues: number[] = joints.map((joint: Node): number => pointOf(joint, headInverse).y);
  const low: number = Math.min(...yValues);
  const high: number = Math.max(...yValues);
  const height: number = high - low;
  if (height <= 0) throw new Error(`${RIG.target} has an invalid skeleton height`);
  return { head, skin, segments, pelvis, lowY: low, height };
}

function sourceBounds(node: Node, mesh: Mesh): ModelBounds {
  const world: Matrix4 = matrixOf(node);
  const point: Vector3 = new Vector3();
  const min: Vector3 = new Vector3(Infinity, Infinity, Infinity);
  const max: Vector3 = new Vector3(-Infinity, -Infinity, -Infinity);
  let count: number = 0;
  for (const primitive of mesh.listPrimitives()) {
    const position: Accessor | null = primitive.getAttribute('POSITION');
    if (position === null) continue;
    for (let index: number = 0; index < position.getCount(); index += 1) {
      point.fromArray(position.getElement(index, [0, 0, 0])).applyMatrix4(world);
      min.min(point);
      max.max(point);
      count += 1;
    }
  }
  if (count === 0 || !Number.isFinite(min.y) || !Number.isFinite(max.y) || max.y <= min.y) throw new Error(`${node.getName()} has no usable mesh positions`);
  return { min, max };
}

function copyAccessor(accessor: Accessor, document: Document, buffer: ReturnType<Document['createBuffer']>): Accessor {
  const array: unknown = accessor.getArray();
  if (array === null) throw new Error(`Cannot copy empty accessor "${accessor.getName()}"`);
  if (!(array instanceof Float64Array || array instanceof Float32Array || array instanceof Uint32Array || array instanceof Uint16Array || array instanceof Uint8Array || array instanceof Int16Array || array instanceof Int8Array)) {
    throw new Error(`Cannot copy unsupported accessor array "${accessor.getName()}"`);
  }
  return document
    .createAccessor(accessor.getName())
    .setType(accessor.getType())
    .setNormalized(accessor.getNormalized())
    .setArray(array.slice())
    .setBuffer(buffer);
}

function weightedPrimitive(primitive: Primitive, sourceWorld: Matrix4, bounds: ModelBounds, target: TargetRig, document: Document, buffer: ReturnType<Document['createBuffer']>): void {
  const position: Accessor | null = primitive.getAttribute('POSITION');
  if (position === null) throw new Error('Copied priestess primitive has no positions');
  const ratio: number = target.height / (bounds.max.y - bounds.min.y);
  const sourceCenterX: number = (bounds.min.x + bounds.max.x) / 2;
  const sourceCenterZ: number = (bounds.min.z + bounds.max.z) / 2;
  const point: Vector3 = new Vector3();
  const normalMatrix: Matrix3 = new Matrix3().getNormalMatrix(sourceWorld);
  const sourcePosition: number[] = [0, 0, 0];
  const sourceNormal: number[] = [0, 0, 0];
  const positions: number[] = [];
  const normals: number[] = [];
  const joints: number[] = [];
  const weights: number[] = [];
  const normal: Vector3 = new Vector3();
  const normalAccessor: Accessor | null = primitive.getAttribute('NORMAL');
  for (let index: number = 0; index < position.getCount(); index += 1) {
    point.fromArray(position.getElement(index, sourcePosition)).applyMatrix4(sourceWorld);
    const x: number = target.pelvis.x + (point.x - sourceCenterX) * ratio;
    const y: number = target.lowY + (point.y - bounds.min.y) * ratio;
    const z: number = target.pelvis.z + (point.z - sourceCenterZ) * ratio;
    positions.push(x, y, z);
    const influence: SkinWeights = autoSkinWeights([x, y, z], target.segments);
    joints.push(...influence.joints);
    weights.push(...influence.weights);
    if (normalAccessor !== null) {
      normal.fromArray(normalAccessor.getElement(index, sourceNormal)).applyMatrix3(normalMatrix).normalize();
      normals.push(normal.x, normal.y, normal.z);
    }
  }
  for (const semantic of primitive.listSemantics()) {
    const accessor: Accessor | null = primitive.getAttribute(semantic);
    if (accessor !== null) primitive.setAttribute(semantic, copyAccessor(accessor, document, buffer));
  }
  const indices: Accessor | null = primitive.getIndices();
  if (indices !== null) primitive.setIndices(copyAccessor(indices, document, buffer));
  primitive.setAttribute('POSITION', document.createAccessor().setType('VEC3').setArray(new Float32Array(positions)).setBuffer(buffer));
  if (normals.length > 0) primitive.setAttribute('NORMAL', document.createAccessor().setType('VEC3').setArray(new Float32Array(normals)).setBuffer(buffer));
  primitive.setAttribute('JOINTS_0', document.createAccessor().setType('VEC4').setArray(new Uint16Array(joints)).setBuffer(buffer));
  primitive.setAttribute('WEIGHTS_0', document.createAccessor().setType('VEC4').setArray(new Float32Array(weights)).setBuffer(buffer));
}

function triangleCount(document: Document): number {
  return document
    .getRoot()
    .listMeshes()
    .flatMap((mesh: Mesh): Primitive[] => mesh.listPrimitives())
    .reduce((total: number, primitive: Primitive): number => total + (primitive.getIndices()?.getCount() ?? 0) / 3, 0);
}

async function build(io: NodeIO, sourcePath: string, outputPath: string): Promise<void> {
  const source: Document = await io.read(sourcePath);
  const target: Document = await io.read(RIG.target);
  const sourceNodes: Node[] = source.getRoot().listNodes().filter((node: Node): boolean => node.getMesh() !== null);
  const sourceNode: Node | undefined = sourceNodes[0];
  const sourceMesh: Mesh | null = sourceNode?.getMesh() ?? null;
  const head: Node | undefined = target.getRoot().listNodes().find((node: Node): boolean => node.getName() === RIG.head && node.getMesh() !== null);
  if (sourceNode === undefined || sourceMesh === null || sourceNodes.length !== 1) throw new Error(`${sourcePath} must have one mesh node`);
  if (head === undefined) throw new Error(`${RIG.target} has no ${RIG.head} node`);
  const rig: TargetRig = targetRig(target);
  const triangles: number = triangleCount(source);
  const ratio: number = Math.min(1, RIG.simplify.targetTriangles / Math.max(1, triangles));
  await simplifyDocument(source, { ratio, error: RIG.simplify.error, minTriangles: RIG.simplify.minTriangles });
  const bounds: ModelBounds = sourceBounds(sourceNode, sourceMesh);
  const copied: Property | undefined = copyToDocument(target, source, [sourceMesh]).get(sourceMesh);
  if (!(copied instanceof Mesh)) throw new Error(`Could not copy the priestess mesh from ${sourcePath}`);
  const buffer = target.getRoot().listBuffers()[0] ?? target.createBuffer();
  const sourceWorld: Matrix4 = matrixOf(sourceNode);
  for (const primitive of copied.listPrimitives()) weightedPrimitive(primitive, sourceWorld, bounds, rig, target, buffer);
  head.setName('Priestess').setMesh(copied).setSkin(rig.skin);
  for (const node of target.getRoot().listNodes()) {
    if (node.getMesh() !== null && node !== head) node.dispose();
  }
  await target.transform(join({ keepNamed: false }), dedup(), prune({ keepLeaves: true }));
  mkdirSync(dirname(outputPath), { recursive: true });
  await io.write(outputPath, target);
  console.log(`${outputPath}: ${copied.listPrimitives().length} skinned primitives`);
}

async function main(): Promise<void> {
  const [sourcePath, outputPath] = process.argv.slice(2);
  if (sourcePath === undefined || outputPath === undefined) usage();
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const io: NodeIO = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  await build(io, sourcePath, outputPath);
}

const invokedPath: string | undefined = process.argv[1];
if (invokedPath !== undefined && pathToFileURL(invokedPath).href === import.meta.url) await main();
