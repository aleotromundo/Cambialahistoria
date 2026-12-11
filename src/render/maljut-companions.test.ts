import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import type { Object3D, Scene } from 'three';
import { AnimationClip, Bone, Scene as ThreeScene } from 'three';
import type { Quaternion } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { PropertyBinding } from 'three';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, RigDef } from '../../sim/content/types.ts';
import type { World } from '../../sim/world/types.ts';
import type { CharacterLibrary, LoadedRig } from './character-loader.ts';
import { createMaljutCompanions } from './maljut-companions.ts';

function stripTextures(buf: Buffer): Buffer {
  const jsonLength = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLength).toString('utf8')) as {
    images?: unknown[];
    textures?: unknown[];
    samplers?: unknown[];
    materials?: { pbrMetallicRoughness?: Record<string, unknown>; extensions?: unknown; baseColorTexture?: unknown; normalTexture?: unknown; occlusionTexture?: unknown; emissiveTexture?: unknown }[];
    [key: string]: unknown;
  };
  const binOffset = 20 + jsonLength + 8;
  const bin = buf.subarray(binOffset);
  json.images = [];
  json.textures = [];
  json.samplers = [];
  for (const material of json.materials ?? []) {
    delete material.baseColorTexture;
    delete material.normalTexture;
    delete material.occlusionTexture;
    delete material.emissiveTexture;
    delete material.extensions;
    if (material.pbrMetallicRoughness !== undefined) {
      delete material.pbrMetallicRoughness['baseColorTexture'];
      delete material.pbrMetallicRoughness['metallicRoughnessTexture'];
    }
  }
  const jsonStr = JSON.stringify(json);
  const padded = jsonStr + ' '.repeat((4 - (jsonStr.length % 4)) % 4);
  const jsonBuf = Buffer.from(padded, 'utf8');
  const binPadded = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const out = Buffer.alloc(12 + 8 + jsonBuf.length + 8 + binPadded.length);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(jsonBuf.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  jsonBuf.copy(out, 20);
  const off = 20 + jsonBuf.length;
  out.writeUInt32LE(binPadded.length, off);
  out.writeUInt32LE(0x004e4942, off + 4);
  binPadded.copy(out, off + 8);
  return out;
}

async function loadTemplate(url: string): Promise<Object3D> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const stripped = stripTextures(readFileSync(`public/${url}`));
  const copy = new Uint8Array(stripped.byteLength);
  copy.set(stripped);
  const gltf = await new Promise<Awaited<ReturnType<GLTFLoader['loadAsync']>>>((resolve, reject) => {
    loader.parse(copy.buffer, '', resolve, reject);
  });
  return gltf.scene;
}

function emptyClip(name: string): AnimationClip {
  const clip = new AnimationClip(name, 1, []);
  return clip;
}

function loadedRig(def: RigDef, template: Object3D): LoadedRig {
  const idle = emptyClip(def.clips.idle);
  const run = emptyClip(def.clips.run);
  return {
    def,
    template,
    clips: {
      idle,
      run,
      gaits: [],
      hit: [],
      death: [],
      rise: null,
      actions: new Map(),
      unarmed: null,
      stances: new Map(),
    },
    bodyParts: [],
    bodyMasks: new Map(),
    fitted: new Map(),
  };
}

function findBone(root: Object3D, name: string): Bone {
  const found = root.getObjectByName(PropertyBinding.sanitizeNodeName(name)) ?? root.getObjectByName(name);
  if (found === undefined || !(found instanceof Bone)) throw new Error(`bone ${name} missing`);
  return found;
}

function finiteScene(root: Object3D): boolean {
  let ok = true;
  root.traverse((object: Object3D): void => {
    const values = object.quaternion.toArray().concat(object.position.toArray(), object.scale.toArray());
    for (const value of values) if (!Number.isFinite(value)) ok = false;
  });
  return ok;
}

void test('Maljut (portal_world): sus acompañantes atraviesan la antigua órbita sin trabarse', async (): Promise<void> => {
  const source: Content = loadContent();
  const locoDef = source.rigs.get('loco');
  const satanDef = source.rigs.get('satan');
  if (locoDef === undefined || satanDef === undefined) throw new Error('loco/satan rigs missing');

  const [locoTemplate, satanTemplate] = await Promise.all([loadTemplate(locoDef.url), loadTemplate(satanDef.url)]);

  const library: CharacterLibrary = { rigs: new Map<string, LoadedRig>(), attachments: new Map(), wearables: new Map() };
  library.rigs.set('loco', loadedRig(locoDef, locoTemplate));
  library.rigs.set('satan', loadedRig(satanDef, satanTemplate));

  const scene: Scene = new ThreeScene();
  const maljut = createMaljutCompanions(scene, library, source, false);

  const hero = { x: 0, z: 0 };
  const current = { zone: { id: 'portal_world' }, player: { pos: hero } } as unknown as World;

  const sample = (): Record<string, Quaternion> => {
    const out: Record<string, Quaternion> = {};
    for (const name of ['feather_01', 'feather_02', 'wing_01_l', 'wing_01_r', 'wing_02_l', 'wing_02_r', 'wing_03_l', 'wing_03_r', 'tail_01', 'tail_02', 'tail_03', 'thigh_l', 'calf_l', 'upperarm_r']) {
      const bone = scene.getObjectByName(name);
      if (bone === undefined) continue;
      out[name] = bone.quaternion.clone();
    }
    return out;
  };

  let firstList: readonly { readonly at: { readonly x: number; readonly z: number }; readonly dir: { readonly x: number; readonly z: number } }[] = [];
  let midSample: Record<string, Quaternion> = {};

  for (let frame = 0; frame < 180; frame += 1) {
    maljut.sync(current, 1 / 60);
    if (frame === 30) {
      firstList = maljut.list().map((companion) => ({ at: { ...companion.at }, dir: { ...companion.dir } }));
      midSample = sample();
    }
  }

  hero.x = 9;
  hero.z = -7;
  let closest: number = Number.POSITIVE_INFINITY;
  for (let frame = 0; frame < 180; frame += 1) {
    maljut.sync(current, 1 / 60);
    for (const companion of maljut.list()) closest = Math.min(closest, Math.hypot(companion.at.x, companion.at.z));
  }

  assert.ok(finiteScene(scene));

  const companions = maljut.list();
  assert.ok(companions.length >= 2, 'loco + satan companions in Maljut');
  assert.ok(closest < 2.4, `closest companion remained outside the old orbit: ${closest.toFixed(3)}`);
  for (const companion of companions) {
    for (const value of [companion.at.x, companion.at.z, companion.dir.x, companion.dir.z, companion.momentum ?? 1]) assert.ok(Number.isFinite(value));
  }

  for (const name of ['feather_01', 'wing_01_l', 'wing_01_r', 'wing_02_l', 'wing_02_r', 'wing_03_l', 'wing_03_r', 'tail_01', 'tail_02', 'tail_03']) {
    const bone = findBone(scene, name);
    const before = midSample[name];
    if (before === undefined) throw new Error(`mid sample for ${name}`);
    assert.ok(bone.quaternion.angleTo(before) > 1e-4, `${name} swayed`);
  }

  const listNow = maljut.list();
  const moved: boolean[] = [false, false];
  for (let i = 0; i < moved.length; i += 1) {
    const a = firstList[i];
    const b = listNow[i];
    if (a === undefined || b === undefined) continue;
    const atDistance = Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z);
    const dirDistance = Math.hypot(a.dir.x - b.dir.x, a.dir.z - b.dir.z);
    moved[i] = atDistance > 0.01 || dirDistance > 0.01;
  }
  assert.deepEqual(moved, [true, true], 'each rigged actor moves on its own patch');
});
