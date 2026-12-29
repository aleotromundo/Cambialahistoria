import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MALJUT_VOICE, MALJUT_VOICE_IDS, maljutSpeakerId, maljutVoiceId, type MaljutSpeaker } from './maljut-voices.ts';

void test('every Maljut speaker owns twenty numbered voice clips', (): void => {
  assert.deepEqual(MALJUT_VOICE.speakers, ['loco', 'mago', 'priestess', 'satan']);
  assert.equal(MALJUT_VOICE_IDS.length, 80);
  assert.equal(new Set(MALJUT_VOICE_IDS).size, 80);
  for (const who of MALJUT_VOICE.speakers) {
    const ids: string[] = Array.from({ length: MALJUT_VOICE.lines }, (_: unknown, index: number): string => maljutVoiceId(who, index));
    assert.equal(ids[0], `maljut_${who}_01`);
    assert.equal(ids[19], `maljut_${who}_20`);
    assert.equal(maljutVoiceId(who, 20), `maljut_${who}_01`);
    assert.equal(maljutVoiceId(who, 39), `maljut_${who}_20`);
    for (const id of ids) assert.ok(MALJUT_VOICE_IDS.includes(id));
  }
});

void test('each Maljut speaker speaks under its own voice id', (): void => {
  const speakers: MaljutSpeaker[] = [...MALJUT_VOICE.speakers];
  const ids: string[] = speakers.map((who: MaljutSpeaker): string => maljutSpeakerId(who));
  assert.deepEqual(ids, ['maljut_loco', 'maljut_mago', 'maljut_priestess', 'maljut_satan']);
  assert.equal(new Set(ids).size, speakers.length);
  assert.ok(!ids.includes(maljutVoiceId('loco', 0)));
});
