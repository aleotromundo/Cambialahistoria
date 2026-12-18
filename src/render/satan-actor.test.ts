import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import { keepRootMotionInPlace, keepSatanIdleInPlace } from './satan-actor.ts';

void test('Satan loop keeps body motion while removing accumulated root travel', (): void => {
  const root = new VectorKeyframeTrack('mixamorig_Hips.position', [0, 0.5, 1], [0, 0, 0, 0.2, 0.3, 0.5, 0.4, 0.2, 1]);
  const foot = new VectorKeyframeTrack('mixamorig_LeftFoot.position', [0, 0.5, 1], [0, 0, 0, 0, 0.1, 0.1, 0, 0, 0]);
  const originalRootValues: number[] = Array.from(root.values);
  const clip = new AnimationClip('walk', 1, [root, foot]);

  const inPlace = keepRootMotionInPlace(clip, new Set(['mixamorig_Hips']));
  const rootTrack = inPlace.tracks[0];
  const footTrack = inPlace.tracks[1];
  if (!(rootTrack instanceof VectorKeyframeTrack) || !(footTrack instanceof VectorKeyframeTrack)) throw new Error('Expected vector tracks');

  assert.deepEqual(Array.from(rootTrack.values.slice(0, 4)), [0, 0, 0, 0]);
  assert.ok(Math.abs((rootTrack.values[4] ?? 0) - 0.2) < 1e-6);
  assert.deepEqual(Array.from(rootTrack.values.slice(5)), [0, 0, 0, 0]);
  assert.deepEqual(Array.from(footTrack.values), Array.from(foot.values));
  assert.deepEqual(Array.from(root.values), originalRootValues);
});

void test('Satan idle keeps upper-body motion but leaves hips and feet planted', (): void => {
  const spine = new QuaternionKeyframeTrack('mixamorig_Spine.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]);
  const arm = new QuaternionKeyframeTrack('mixamorig_LeftArm.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]);
  const hips = new VectorKeyframeTrack('mixamorig_Hips.position', [0, 1], [0, 0, 0, 1, 0, 0]);
  const foot = new QuaternionKeyframeTrack('mixamorig_LeftFoot.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]);

  const idle = keepSatanIdleInPlace(new AnimationClip('walk', 1, [spine, arm, hips, foot]));

  assert.deepEqual(idle.tracks.map((track): string => track.name), [spine.name, arm.name]);
});
