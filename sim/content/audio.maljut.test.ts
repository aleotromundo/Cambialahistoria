import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ZoneAmbience } from './audio.ts';
import { loadAudio } from './audio.ts';
import { loadContent } from './content.ts';

void test('Maljut has its own background music loop', (): void => {
  const ambience: ZoneAmbience | undefined = loadAudio(loadContent()).ambience.get('portal_world');
  assert.ok(ambience !== undefined);
  assert.deepEqual(ambience.loops, [{ sound: 'music_maljut', volume: 0.55, startAtBeginning: true }]);
  assert.deepEqual(ambience.stingers, []);
  assert.equal(ambience.score, null);
});
