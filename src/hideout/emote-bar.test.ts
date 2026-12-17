import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gestureOf } from '../../sim/content/gestures.ts';
import { EMOTE_BAR, HIDEOUT_EMOTES, NO_EMOTE, pickEmote, stepEmote } from './emote-bar.ts';

void test('every curated Hideout emote maps to a valid gesture definition', (): void => {
  assert.ok(HIDEOUT_EMOTES.length > 0);
  for (const emote of HIDEOUT_EMOTES) {
    assert.ok(gestureOf(emote.id) !== null, `expected gesture ${emote.id} to exist`);
  }
});

void test('pickEmote triggers once gestures, toggles hold and posture gestures, and ignores unknown ids', (): void => {
  const nodded = pickEmote(NO_EMOTE, 'nod', 1000);
  assert.deepEqual(nodded.active, { id: 'nod', at: 1000 });
  const noddedAgain = pickEmote(nodded, 'nod', 1500);
  assert.deepEqual(noddedAgain.active, { id: 'nod', at: 1500 });

  const seated = pickEmote(NO_EMOTE, 'sit', 2000);
  assert.deepEqual(seated.active, { id: 'sit', at: 2000 });
  assert.deepEqual(pickEmote(seated, 'sit', 2500), NO_EMOTE);

  const folded = pickEmote(seated, 'arms_folded', 3000);
  assert.deepEqual(folded.active, { id: 'arms_folded', at: 3000 });
  assert.equal(pickEmote(folded, 'not_a_real_gesture', 3500), folded);
});

void test('stepEmote clears gestures on movement or action and expires once gestures after onceMs', (): void => {
  const nodded = pickEmote(NO_EMOTE, 'nod', 1000);
  assert.equal(stepEmote(nodded, 1000 + EMOTE_BAR.onceMs - 1, false, false), nodded);
  assert.deepEqual(stepEmote(nodded, 1000 + EMOTE_BAR.onceMs, false, false), NO_EMOTE);

  const seated = pickEmote(NO_EMOTE, 'sit', 1000);
  assert.equal(stepEmote(seated, 100_000, false, false), seated);
  assert.deepEqual(stepEmote(seated, 100_000, true, false), NO_EMOTE);
  assert.deepEqual(stepEmote(seated, 100_000, false, true), NO_EMOTE);
});
