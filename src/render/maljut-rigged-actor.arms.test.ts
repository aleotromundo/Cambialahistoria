import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Accessor, Document, Node, Skin } from '@gltf-transform/core';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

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

async function armWeights(io: NodeIO, path: string, side: Side, _hasWings: boolean): Promise<ArmWeights> {
  const document: Document = await io.read(path);
  const joints: Node[] = document.getRoot().listSkins()[0]?.listJoints() ?? [];
  const armJointNames: ReadonlySet<string> = new Set<string>(['clavicle', 'upperarm', 'lowerarm', 'hand'].map((name: string): string => `${name}_${side}`));
  const jointNames: readonly string[] = joints.map((joint: Node): string => joint.getName());
  let count: number = 0;
  let arm: number = 0;
  let wing: number = 0;

  for (const node of document.getRoot().listNodes()) {
    const skin: Skin | null = node.getSkin();
    const mesh = node.getMesh();
    if (skin === null || mesh === null) continue;
    for (const primitive of mesh.listPrimitives()) {
      const jointIndices: number[] = elementsOf(primitive.getAttribute('JOINTS_0'), 4);
      const weights: number[] = elementsOf(primitive.getAttribute('WEIGHTS_0'), 4);
      for (let vertex: number = 0; vertex * 4 < jointIndices.length; vertex += 1) {
        let best: number = -1;
        let bestWeight: number = 0;
        for (let slot: number = 0; slot < 4; slot += 1) {
          const weight: number = weights[vertex * 4 + slot] ?? 0;
          if (weight > bestWeight) { bestWeight = weight; best = jointIndices[vertex * 4 + slot] ?? -1; }
        }
        if (!armJointNames.has(jointNames[best] ?? '')) continue;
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
    assert.ok(result.arm > 0.8, `${side}: arm weight average is ${String(result.arm)}`);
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
