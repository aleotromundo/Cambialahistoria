import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rig } from './parse-rigs.ts';
import { ContentError } from './read.ts';
import type { RigDef, RigPrivateBody } from './types.ts';
import { must } from '../../test/support.ts';

function withBody(body: unknown): Record<string, unknown> {
  return {
    id: 'brute',
    url: 'man.glb',
    clipFolder: 'clips',
    scale: 1.2,
    yawOffsetDegrees: 0,
    height: 1.85,
    rootMotionBone: null,
    gaits: [{ clip: 'Walk', groundSpeed: 1 }],
    clips: { idle: 'Idle', run: 'Run', hit: ['Hit'], death: ['Death'], actions: { slam: { clip: 'Slam', impactFraction: 0.3 } } },
    sockets: { hand_r: { bone: 'hand_r', position: [0, 0, 0], rotationDegrees: [0, 90, 0], scale: 1 } },
    hiddenNodes: [],
    bodyParts: {},
    ...(body === undefined ? {} : { private: body }),
  };
}

void test('a rig with no private block has no private body', (): void => {
  assert.equal(rig(withBody(undefined), 'rig').private, undefined);
});

void test('a private body names its model and only the fields it changes', (): void => {
  const parsed: RigDef = rig(withBody({ model: 'brute', height: 2.1, clips: { idle: 'mixamo_monster_brute_idle', death: ['mixamo_monster_brute_death'], actions: { slam: { clip: 'mixamo_monster_brute_slam', impactFraction: 0.42 } } } }), 'rig');
  const body: RigPrivateBody = must(parsed.private, 'private');
  assert.equal(body.model, 'brute');
  assert.equal(body.height, 2.1);
  assert.equal(body.scale, undefined);
  assert.equal(body.gaits, undefined);
  assert.equal(body.clips.idle, 'mixamo_monster_brute_idle');
  assert.equal(body.clips.run, undefined);
  assert.deepEqual(body.clips.death, ['mixamo_monster_brute_death']);
  assert.deepEqual(body.clips.actions['slam'], { clip: 'mixamo_monster_brute_slam', impactFraction: 0.42 });
  assert.equal(parsed.height, 1.85);
});

void test('a private body with only a model keeps every public clip', (): void => {
  const body: RigPrivateBody = must(rig(withBody({ model: 'brute' }), 'rig').private, 'private');
  assert.deepEqual(body.clips, { actions: {} });
});

void test('a private body may bring its own gaits, checked like the public ones', (): void => {
  const body: RigPrivateBody = must(rig(withBody({ model: 'brute', gaits: [{ clip: 'mixamo_monster_brute_walk', groundSpeed: 1.1 }, { clip: 'mixamo_monster_brute_run', groundSpeed: 4 }] }), 'rig').private, 'private');
  assert.deepEqual(body.gaits?.map((gait): string => gait.clip), ['mixamo_monster_brute_walk', 'mixamo_monster_brute_run']);
  assert.throws((): unknown => rig(withBody({ model: 'brute', gaits: [{ clip: 'a', groundSpeed: 4 }, { clip: 'b', groundSpeed: 1 }] }), 'rig'), ContentError);
});

void test('a private body without a model, with a bad size or with an action its rig lacks is refused', (): void => {
  assert.throws((): unknown => rig(withBody({ height: 2 }), 'rig'), ContentError);
  assert.throws((): unknown => rig(withBody({ model: 'brute', scale: 0 }), 'rig'), ContentError);
  assert.throws((): unknown => rig(withBody({ model: 'brute', lift: -1 }), 'rig'), ContentError);
  assert.throws((): unknown => rig(withBody({ model: 'brute', clips: { actions: { slam: { clip: 'x', impactFraction: 1 } } } }), 'rig'), ContentError);
  assert.throws((): unknown => rig(withBody({ model: 'brute', clips: { actions: { bite: { clip: 'x', impactFraction: 0.3 } } } }), 'rig'), /only replace an action its public rig has/);
});
