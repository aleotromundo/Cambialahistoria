import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AnimationClip, Bone, BufferAttribute, BufferGeometry, Group, MeshStandardMaterial, Skeleton, SkinnedMesh } from 'three';
import { loadContent } from '../../sim/content/content.ts';
import { wearKey } from '../../sim/wear.ts';
import { must } from '../../test/support.ts';
import { instantiateRig } from './character-loader.ts';
import type { CharacterLibrary, LoadedRig, LoadedWearable, RigClipSet } from './character-loader.ts';
import { skinnedMeshes } from './wearables.ts';

const CONTENT = loadContent();
const HEADLESS_LOOK = { tint: '#ffffff', glow: '#ffffff', ghost: null, feather: false } as const;
const PIECE: string = 'undertunic';

function skin(parent: Group, name: string, joint: string): SkinnedMesh {
  const bone: Bone = new Bone();
  bone.name = joint;
  const geometry: BufferGeometry = new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3))
    .setAttribute('skinIndex', new BufferAttribute(new Uint16Array(12), 4))
    .setAttribute('skinWeight', new BufferAttribute(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), 4))
    .setIndex([0, 1, 2]);
  geometry.addGroup(0, 3, 0);
  const mesh: SkinnedMesh = new SkinnedMesh(geometry, new MeshStandardMaterial());
  mesh.name = name;
  parent.add(bone, mesh);
  mesh.bind(new Skeleton([bone]));
  return mesh;
}

function rigWith(privateBody: boolean): { readonly loaded: LoadedRig; readonly library: CharacterLibrary } {
  const def = must(CONTENT.rigs.get('unfinished_taker'), 'unfinished_taker');
  const template: Group = new Group();
  skin(template, 'body', 'pelvis');
  const idle: AnimationClip = new AnimationClip('idle', 1, []);
  const clips: RigClipSet = { idle, run: idle, gaits: [], hit: [], death: [], rise: null, actions: new Map(), unarmed: null, stances: new Map() };
  const loaded: LoadedRig = { def, template, clips, bodyParts: [], bodyMasks: new Map(), fitted: new Map(), privateBody };
  const source: SkinnedMesh = skin(new Group(), PIECE, 'index_04_leaf_l');
  const piece: LoadedWearable = { def: must(CONTENT.wearables.get(PIECE), PIECE), frame: def.frame, model: PIECE, drawn: [source], pieces: [source], iconWith: [] };
  const library: CharacterLibrary = { rigs: new Map([[def.id, loaded]]), wearables: new Map([[wearKey(def.frame, PIECE), piece]]), attachments: new Map() };
  return { loaded, library };
}

void test('a rig on a private body ignores wear and hidden parts, so a piece skinned to joints it lacks never reaches it', (): void => {
  const { loaded, library } = rigWith(true);
  const actor = instantiateRig(loaded, library, HEADLESS_LOOK);
  actor.setWear([PIECE], ['body']);
  assert.deepEqual(skinnedMeshes(actor.root).map((mesh: SkinnedMesh): string => mesh.name), ['body']);
});

void test('the same piece on the public body is still fitted, and refused for the joint the body lacks', (): void => {
  const { loaded, library } = rigWith(false);
  const actor = instantiateRig(loaded, library, HEADLESS_LOOK);
  assert.throws((): void => actor.setWear([PIECE], []), /index_04_leaf_l/);
});
