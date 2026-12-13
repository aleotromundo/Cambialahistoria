import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Accessor, Document, Node, Skin } from '@gltf-transform/core';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { Matrix4, Vector3 } from 'three';

interface ArmWeights {
  readonly count: number;
  readonly arm: number;
  readonly wing: number;
}

type Side = 'l' | 'r';

function elementsOf(accessor: Accessor | null, width: number): number[] {
  const values: number[] = [];
  if (accessor === null) return values;
  const element: number[] = [];
  for (let index: number = 0; index < accessor.getCount(); index += 1) {
    accessor.getElement(index, element);
    for (let slot: number = 0; slot < width; slot += 1) values.push(element[slot] ?? 0);
  }
  return values;
}

function jointNamed(joints: readonly Node[], name: string): Node {
  const joint: Node | undefined = joints.find((candidate: Node): boolean => candidate.getName() === name);
  if (joint === undefined) throw new Error(`joint ${name} missing`);
  return joint;
}

function worldPosition(node: Node): Vector3 {
  return new Vector3().setFromMatrixPosition(new Matrix4().fromArray(node.getWorldMatrix()));
}

function segmentDistance(point: Vector3, start: Vector3, end: Vector3): number {
  const segment: Vector3 = end.clone().sub(start);
  const length: number = segment.lengthSq();
  if (length < Number.EPSILON) return point.distanceTo(start);
  const amount: number = Math.max(0, Math.min(1, point.clone().sub(start).dot(segment) / length));
  return point.distanceTo(start.clone().add(segment.multiplyScalar(amount)));
}

async function armWeights(io: NodeIO, path: string, side: Side, hasWings: boolean): Promise<ArmWeights> {
  const document: Document = await io.read(path);
  const joints: Node[] = document.getRoot().listSkins()[0]?.listJoints() ?? [];
  const armJointNames: ReadonlySet<string> = new Set<string>(['clavicle', 'upperarm', 'lowerarm', 'hand'].map((name: string): string => `${name}_${side}`));
  const armSegments: readonly (readonly [Vector3, Vector3])[] = [
    [worldPosition(jointNamed(joints, `upperarm_${side}`)), worldPosition(jointNamed(joints, `lowerarm_${side}`))],
    [worldPosition(jointNamed(joints, `lowerarm_${side}`)), worldPosition(jointNamed(joints, `hand_${side}`))],
  ];
  const jointNames: readonly string[] = joints.map((joint: Node): string => joint.getName());
  const jointPoints: readonly Vector3[] = joints.map(worldPosition);
  const loY: number = Math.min(...jointPoints.map((jointPoint: Vector3): number => jointPoint.y));
  const spanY: number = Math.max(...jointPoints.map((jointPoint: Vector3): number => jointPoint.y)) - loY;
  const unit: number = spanY / 0.98;
  const point: Vector3 = new Vector3();
  const sign: number = side === 'l' ? 1 : -1;
  let count: number = 0;
  let arm: number = 0;
  let wing: number = 0;

  for (const node of document.getRoot().listNodes()) {
    const skin: Skin | null = node.getSkin();
    const mesh = node.getMesh();
    if (skin === null || mesh === null) continue;
    const inverseBind: number[] = elementsOf(skin.getInverseBindMatrices(), 16);
    const skinMatrices: readonly Matrix4[] = joints.map((joint: Node, index: number): Matrix4 => new Matrix4().fromArray(joint.getWorldMatrix()).multiply(new Matrix4().fromArray(inverseBind.slice(index * 16, index * 16 + 16))));
    for (const primitive of mesh.listPrimitives()) {
      const positions: number[] = elementsOf(primitive.getAttribute('POSITION'), 3);
      const jointIndices: number[] = elementsOf(primitive.getAttribute('JOINTS_0'), 4);
      const weights: number[] = elementsOf(primitive.getAttribute('WEIGHTS_0'), 4);
      for (let vertex: number = 0; vertex * 3 < positions.length; vertex += 1) {
        point.fromArray(positions, vertex * 3);
        const skinned: Vector3 = new Vector3();
        for (let slot: number = 0; slot < 4; slot += 1) {
          const at: number = vertex * 4 + slot;
          const weight: number = weights[at] ?? 0;
          const matrix: Matrix4 | undefined = skinMatrices[jointIndices[at] ?? -1];
          if (weight === 0 || matrix === undefined) continue;
          skinned.add(point.clone().applyMatrix4(matrix).multiplyScalar(weight));
        }
        point.copy(skinned);
        if (point.x * sign < 0.05 * unit || point.y < loY + 0.3 * spanY || point.y > loY + 0.82 * spanY) continue;
        if (Math.min(...armSegments.map((segment: readonly [Vector3, Vector3]): number => segmentDistance(point, segment[0], segment[1]))) > 0.05 * unit) continue;
        if (hasWings && point.z < -0.055 * unit) continue;
        count += 1;
        for (let slot: number = 0; slot < 4; slot += 1) {
          const index: number = vertex * 4 + slot;
          const jointName: string = jointNames[jointIndices[index] ?? -1] ?? '';
          const weight: number = weights[index] ?? 0;
          if (armJointNames.has(jointName)) arm += weight;
          if (jointName.startsWith('wing_')) wing += weight;
        }
      }
    }
  }

  return { count, arm: arm / Math.max(1, count), wing: wing / Math.max(1, count) };
}

async function reader(): Promise<NodeIO> {
  await MeshoptDecoder.ready;
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
}

void test('los brazos del Loco conservan sus pesos en la cadena del brazo', async (): Promise<void> => {
  const io: NodeIO = await reader();
  const sides: readonly Side[] = ['l', 'r'];
  const results: readonly (readonly [Side, ArmWeights])[] = await Promise.all(sides.map(async (side: Side): Promise<readonly [Side, ArmWeights]> => (
    [side, await armWeights(io, 'public/models/creatures/loco-rigged.glb', side, false)]
  )));
  for (const [side, result] of results) {
    assert.ok(result.count > 500, `${side}: arm sample has ${String(result.count)} vertices`);
    assert.ok(result.arm > 0.9, `${side}: arm weight average is ${String(result.arm)}`);
  }
});

void test('los brazos de Satán no heredan pesos dominantes de sus alas', async (): Promise<void> => {
  const io: NodeIO = await reader();
  const sides: readonly Side[] = ['l', 'r'];
  const results: readonly (readonly [Side, ArmWeights])[] = await Promise.all(sides.map(async (side: Side): Promise<readonly [Side, ArmWeights]> => (
    [side, await armWeights(io, 'public/models/creatures/satan-full-rigged.glb', side, true)]
  )));
  for (const [side, result] of results) {
    assert.ok(result.count > 300, `${side}: arm sample has ${String(result.count)} vertices`);
    assert.ok(result.arm > 0.55, `${side}: arm weight average is ${String(result.arm)}`);
    assert.ok(result.wing < 0.1, `${side}: wing weight average is ${String(result.wing)}`);
  }
});
