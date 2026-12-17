import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AmbienceLoop } from '../../sim/content/audio.ts';
import { ambienceStartOffset } from './ambience.ts';

void test('an ambience loop configured to start at the beginning ignores the random offset', (): void => {
  const loop: AmbienceLoop = { sound: 'music_maljut', volume: 0.55, startAtBeginning: true };
  let randomized: boolean = false;
  const offset: number = ambienceStartOffset(loop, 600, (): number => {
    randomized = true;
    return 0.75;
  });
  assert.equal(offset, 0);
  assert.equal(randomized, false);
});

void test('other ambience loops keep their randomized starting offset', (): void => {
  const loop: AmbienceLoop = { sound: 'ambience_wind_fort', volume: 0.8, startAtBeginning: false };
  assert.equal(ambienceStartOffset(loop, 600, (): number => 0.75), 450);
});
