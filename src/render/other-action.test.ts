import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content } from '../../sim/content/types.ts';
import { actionCueOf, createOtherActionState, OTHER_ACTION, queueOtherFx, resetOtherAction, stepOtherAction } from './other-action.ts';
import type { TrackPose } from './other-track.ts';

const CONTENT: Content = loadContent();
const STILL: TrackPose = { x: 10, z: 10, facing: 0, speed: 0, moving: false };
const WALKING: TrackPose = { x: 11, z: 10, facing: 1.57, speed: 5, moving: true };

void test('other-action plays queued skills in lockstep while moving and immediately while still', (): void => {
  const state = createOtherActionState();
  queueOtherFx(state, 1000, 900, { kind: 'skill_start', skill: 'cleave', anim: 'attack_b', x: 10, z: 10, dirX: 1, dirZ: 0, windup: 0.2, recovery: 0.3 });

  const held = stepOtherAction(state, CONTENT, 0.016, 950, false, 920, WALKING);
  assert.deepEqual(held.due, []);
  assert.deepEqual(held.cues, []);

  const fired = stepOtherAction(state, CONTENT, 0.016, 1000, false, 960, WALKING);
  assert.equal(fired.due.length, 1);
  assert.deepEqual(fired.cues, [{ kind: 'start', animation: 'attack_b', windup: 0.2, recovery: 0.3 }]);
  assert.equal(fired.busy, true);

  const immediate = createOtherActionState();
  queueOtherFx(immediate, 5000, 1000, { kind: 'flask', resource: 'life', x: 10, z: 10 });
  const played = stepOtherAction(immediate, CONTENT, 0.016, 100, true, 1016, STILL);
  assert.equal(played.due.length, 1);

  const lagged = createOtherActionState();
  queueOtherFx(lagged, 2000, 1000, { kind: 'blink', skill: 'mist_step', fromX: 10, fromZ: 10, toX: 15, toZ: 10, facing: 0 });
  const stillWaiting = stepOtherAction(lagged, CONTENT, 0.016, 1900, false, 1900, WALKING);
  assert.deepEqual(stillWaiting.due, []);
  const syncedBlink = stepOtherAction(lagged, CONTENT, 0.016, 2000, false, 2000, STILL);
  assert.equal(syncedBlink.due.length, 1);

  const replayed = createOtherActionState();
  queueOtherFx(replayed, 100, 100, { kind: 'skill_start', skill: 'cleave', anim: 'attack_c', x: 10, z: 10, dirX: 1, dirZ: 0, windup: 0.3, recovery: 0.4 });
  stepOtherAction(replayed, CONTENT, 0.016, 100, true, 100, STILL);
  assert.equal(replayed.serial, 1);
  stepOtherAction(replayed, CONTENT, 0.1, 200, true, 200, STILL);
  const midCue = actionCueOf(replayed);
  assert.ok(midCue !== null && midCue.kind === 'start');
  assert.equal(midCue.animation, 'attack_c');
  assert.ok(Math.abs(midCue.windup - 0.2) < 1e-6);
  assert.ok(Math.abs(midCue.recovery - 0.4) < 1e-6);
  resetOtherAction(replayed);
  assert.equal(actionCueOf(replayed), null);
});

void test('other-action tracks dash, firebird flight, spin, charge, blink shadow and safety timeouts', (): void => {
  const state = createOtherActionState();

  queueOtherFx(state, 100, 100, { kind: 'skill_start', skill: 'dodge_roll', x: 10, z: 10, dirX: 1, dirZ: 0, windup: 0, recovery: 0.36 });
  const dash = stepOtherAction(state, CONTENT, 0.016, 100, true, 100, WALKING);
  assert.equal(dash.motion, 'dash');
  assert.ok(dash.action !== null && dash.action.travelLeft > 0);
  const afterDash = stepOtherAction(state, CONTENT, 0.5, 600, true, 600, STILL);
  assert.equal(afterDash.action, null);

  queueOtherFx(state, 700, 700, { kind: 'skill_start', skill: 'ember_swift', x: 10, z: 10, dirX: 0, dirZ: 1, windup: 0, recovery: 0 });
  const takeoff = stepOtherAction(state, CONTENT, 0.016, 700, true, 700, WALKING);
  assert.deepEqual(takeoff.cues, [{ kind: 'stand_down' }]);
  assert.equal(takeoff.flightTime, 0);
  const midFlight = stepOtherAction(state, CONTENT, 0.4, 1100, true, 1100, WALKING);
  assert.ok(midFlight.flightTime !== undefined && midFlight.flightTime > 0.3);
  queueOtherFx(state, 1200, 1200, { kind: 'action_end', reason: 'travel', skill: 'ember_swift' });
  const landed = stepOtherAction(state, CONTENT, 0.016, 1200, true, 1200, STILL);
  assert.equal(landed.flightTime, undefined);
  assert.equal(landed.action, null);

  queueOtherFx(state, 1300, 1300, { kind: 'skill_start', skill: 'cleave_millwheel', x: 10, z: 10, dirX: 1, dirZ: 0, windup: 0, recovery: 0 });
  const spinning = stepOtherAction(state, CONTENT, 0.1, 1300, true, 1300, WALKING);
  assert.equal(spinning.spinning, true);
  const spunMore = stepOtherAction(state, CONTENT, 0.1, 1400, true, 1400, WALKING);
  assert.ok(spunMore.action !== null && spunMore.action.turned > 0);
  queueOtherFx(state, 1500, 1500, { kind: 'action_end', reason: 'channel', skill: 'cleave_millwheel' });
  const stoppedSpin = stepOtherAction(state, CONTENT, 0.016, 1500, true, 1500, STILL);
  assert.equal(stoppedSpin.spinning, false);

  queueOtherFx(state, 1600, 1600, { kind: 'skill_start', skill: 'thunderhead', x: 10, z: 10, dirX: 1, dirZ: 0, windup: 0.2, recovery: 0.3 });
  stepOtherAction(state, CONTENT, 0.016, 1600, true, 1600, STILL);
  const charging = stepOtherAction(state, CONTENT, 0.25, 1850, true, 1850, STILL);
  assert.ok(charging.charging !== null && charging.charging.charge > 0);

  queueOtherFx(state, 2000, 2000, { kind: 'blink', skill: 'mist_step', fromX: 10, fromZ: 10, toX: 16, toZ: 10, facing: 1 });
  const blinked = stepOtherAction(state, CONTENT, 0.016, 2000, true, 2000, STILL);
  assert.ok(blinked.shadow !== null);
  const shadeGone = stepOtherAction(state, CONTENT, OTHER_ACTION.blinkShadeSec + 0.05, 2300, true, 2300, STILL);
  assert.equal(shadeGone.shadow, null);

  resetOtherAction(state);
  assert.equal(state.action, null);
  assert.equal(state.queue.length, 0);
});
