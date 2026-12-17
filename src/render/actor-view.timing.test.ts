import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AnimationClip, Group } from 'three';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, RigDef } from '../../sim/content/types.ts';
import { dummy, offset, shapeArena } from '../../test/shape-support.ts';
import { must } from '../../test/support.ts';
import { poseOf } from './actor-pose.ts';
import type { ActorView, SyncOptions } from './actor-view.ts';
import { ACTOR, actorPaceTarget, createActorView } from './actor-view.ts';
import type { CharacterLibrary, LoadedRig, RigClipSet } from './character-loader.ts';
import { instantiateRig } from './character-loader.ts';

const content: Content = loadContent();
const SYNC: SyncOptions = { rise: 1, floor: 0, turnRate: 10, seen: true };

function rigView(def: RigDef): { readonly view: ActorView; readonly idle: AnimationClip } {
  const idle: AnimationClip = new AnimationClip('idle', 1, []);
  const clips: RigClipSet = { idle, run: new AnimationClip('run', 1, []), gaits: [], hit: [], death: [], rise: null, actions: new Map(), unarmed: null, stances: new Map() };
  const loaded: LoadedRig = { def, template: new Group(), clips, bodyParts: [], bodyMasks: new Map(), fitted: new Map() };
  const library: CharacterLibrary = { rigs: new Map([[def.id, loaded]]), attachments: new Map(), wearables: new Map() };
  const view: ActorView = createActorView(instantiateRig(loaded, library, { tint: '#ffffff', glow: '#ffffff', ghost: null, feather: false }), 1, 0);
  return { view, idle };
}

void test('actorPaceTarget scales animation pace for slowed actors, clamps held actors, and leaves dead actors at 1', (): void => {
  assert.equal(actorPaceTarget(false, false, 1), 1);
  assert.equal(actorPaceTarget(false, false, 0.45), 0.45);
  assert.equal(actorPaceTarget(false, false, 0), ACTOR.heldPace);
  assert.equal(actorPaceTarget(false, true, 0.8), ACTOR.heldPace);
  assert.equal(actorPaceTarget(true, true, 0), 1);
});

void test('poseOf carries actor tempo alongside held state', (): void => {
  const world = shapeArena([]);
  const monster = dummy(world, offset(2, 0));
  monster.tempo = 0.5;
  monster.tempoTime = 1.2;
  const slowed = poseOf(monster, null);
  assert.equal(slowed.tempo, 0.5);
  assert.equal(slowed.held, false);
  monster.tempo = 0;
  const held = poseOf(monster, null);
  assert.equal(held.tempo, 0);
  assert.equal(held.held, true);
});

void test('Still rigs with idleRate 0 stay frozen on frame 0 while idle and after standDown', (): void => {
  const stillDef: RigDef = must(
    [...content.rigs.values()].find((rig: RigDef): boolean => rig.idleRate === 0),
    'still rig with idleRate 0',
  );
  const { view, idle } = rigView(stillDef);
  const action = view.rig.mixer.existingAction(idle);
  assert.ok(action !== null);
  assert.equal(action.timeScale, 0);
  view.sync(0.5, { pos: { x: 0, z: 0 }, facing: 0, motion: 'still', gait: 0, knockTime: 0, busy: false, held: false, tempo: 1, beat: 0.4, deadTime: 0 }, SYNC);
  assert.equal(action.time, 0);
  assert.equal(action.timeScale, 0);
  view.standDown();
  assert.equal(action.timeScale, 0);
});
