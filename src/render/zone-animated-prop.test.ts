import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import { upperBodyInPlace } from './zone-animated-prop.ts';

void test('upper body loop keeps gesture tracks while planting hips and legs', (): void => {
  const spine = new QuaternionKeyframeTrack('mixamorig_Spine.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]);
  const arm = new QuaternionKeyframeTrack('mixamorig_LeftArm.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]);
  const handPosition = new VectorKeyframeTrack('mixamorig_LeftHand.position', [0, 1], [0, 0, 0, 0.1, 0, 0]);
  const hips = new VectorKeyframeTrack('mixamorig_Hips.position', [0, 1], [0, 0, 0, 1, 0, 0]);
  const leg = new QuaternionKeyframeTrack('mixamorig_LeftLeg.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]);
  const foot = new QuaternionKeyframeTrack('mixamorig_LeftFoot.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]);
  const source = new AnimationClip('dance', 1, [spine, arm, handPosition, hips, leg, foot]);

  const planted: AnimationClip = upperBodyInPlace(source);

  assert.deepEqual(planted.tracks.map((track): string => track.name), [spine.name, arm.name]);
  assert.equal(planted.duration, source.duration);
  assert.deepEqual(source.tracks.map((track): string => track.name), [spine.name, arm.name, handPosition.name, hips.name, leg.name, foot.name]);
});
