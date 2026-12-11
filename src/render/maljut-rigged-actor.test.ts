import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { Quaternion } from 'three';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, ZoneDef } from '../../sim/content/types.ts';
import type { RigDef } from '../../sim/content/types.ts';
import { zoneCharacterNeeds } from '../../sim/wear.ts';
import { additiveSwing } from './maljut-rigged-actor.ts';

interface GltfAttributeMap { readonly [key: string]: number; }

interface GltfPrimitive { readonly attributes?: GltfAttributeMap; }

interface GltfMesh { readonly primitives?: readonly GltfPrimitive[]; }

interface GltfNode { readonly name?: string; readonly mesh?: number; readonly skin?: number; }

interface GltfSkin { readonly joints?: readonly number[]; }

interface GltfDoc {
  readonly nodes?: readonly GltfNode[];
  readonly meshes?: readonly GltfMesh[];
  readonly skins?: readonly GltfSkin[];
}

function readGlbJson(path: string): GltfDoc {
  const buf = readFileSync(path);
  const jsonLength = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + jsonLength).toString('utf8')) as GltfDoc;
}

function content(): Content {
  return loadContent();
}

function rigNamed(source: Content, id: string): RigDef {
  const rig: RigDef | undefined = source.rigs.get(id);
  if (rig === undefined) throw new Error(`rig ${id} missing`);
  return rig;
}

function modelPath(url: string): string {
  return `public/${url}`;
}

void test('Loco y Satán tienen rigs registrados para Maljut con clips reales', (): void => {
  const source: Content = content();
  const loco: RigDef = rigNamed(source, 'loco');
  const satan: RigDef = rigNamed(source, 'satan');
  assert.equal(loco.url, 'models/creatures/loco-rigged.glb');
  assert.equal(satan.url, 'models/creatures/satan-full-rigged.glb');
  for (const rig of [loco, satan]) {
    assert.ok(existsSync(modelPath(rig.url)), `${rig.url} exists`);
    assert.equal(rig.clipFolder, 'models/animations/universal');
    assert.ok(rig.clips.idle.length > 0);
    assert.ok(rig.clips.run.length > 0);
    assert.ok(rig.gaits.length > 0);
  }
});

void test('los GLB riggeados traen esqueleto, pesos y todos los huesos extra pedidos', (): void => {
  const locoDoc = readGlbJson(modelPath(rigNamed(content(), 'loco').url));
  const satanDoc = readGlbJson(modelPath(rigNamed(content(), 'satan').url));
  const humanoid = ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'];

  const check = (doc: GltfDoc, extra: readonly string[], label: string): void => {
    const nodes: readonly GltfNode[] = doc.nodes ?? [];
    const skins: readonly GltfSkin[] = doc.skins ?? [];
    const meshes: readonly GltfMesh[] = doc.meshes ?? [];
    assert.ok(skins.length >= 1, `${label} has a skin`);
    const jointNames = new Set<string>((skins[0]?.joints ?? []).map((joint: number): string => nodes[joint]?.name ?? ''));
    for (const bone of [...humanoid, ...extra]) assert.ok(jointNames.has(bone), `${label} joint ${bone}`);
    const attrs: GltfAttributeMap[] = meshes.flatMap((mesh: GltfMesh): GltfAttributeMap[] => (mesh.primitives ?? []).map((primitive: GltfPrimitive): GltfAttributeMap => primitive.attributes ?? {}));
    assert.ok(attrs.some((attributes: GltfAttributeMap): boolean => attributes['JOINTS_0'] !== undefined && attributes['WEIGHTS_0'] !== undefined), `${label} has skin weights`);
  };

  check(locoDoc, ['feather_01', 'feather_02'], 'loco-rigged');
  check(satanDoc, ['wing_01_l', 'wing_01_r', 'wing_02_l', 'wing_02_r', 'wing_03_l', 'wing_03_r', 'tail_01', 'tail_02', 'tail_03'], 'satan-full-rigged');
});

void test('Maljut (portal_world) pide cargar los rigs Loco y Satán además del Heraldo', (): void => {
  const source: Content = content();
  const zone: ZoneDef | undefined = source.zones.get('portal_world');
  if (zone === undefined) throw new Error('portal_world missing');
  const needs = zoneCharacterNeeds(source, zone, null, null);
  assert.ok(needs.rigs.has('loco'));
  assert.ok(needs.rigs.has('satan'));
});

void test('la animación procedural parte del rest pose y no acumula basura numérica', (): void => {
  const identity = new Quaternion();
  const unchanged = additiveSwing(identity, [0, 0, 0]);
  assert.ok(unchanged.equals(identity));
  const swung = additiveSwing(identity, [0.2, -0.1, 0.3]);
  assert.ok(Number.isFinite(swung.x) && Number.isFinite(swung.y) && Number.isFinite(swung.z) && Number.isFinite(swung.w));
  assert.ok(Math.abs(swung.length() - 1) < 1e-9);
  assert.ok(!swung.equals(identity));
});
