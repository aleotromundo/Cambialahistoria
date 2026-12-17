import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryStore } from '../../test/backend-support.ts';
import type { ChangelogEntry } from '../changelog/entry.ts';
import { PLAYED_KEY } from '../launch/played.ts';
import { setUiText } from '../../sim/text/translate.ts';
import { decideWhatsNew, markSeen, readLatestUpdate, settleWhatsNew, stageLabel, tagLabel, updatedHeading, WHATS_NEW } from './whats-new.ts';

const BETA: ChangelogEntry = { date: '2026-12-16', version: '1.0', stage: 'beta', title: 'The beta begins', summary: null, highlights: [], tech: [], sections: [{ heading: null, lines: ['Every update is numbered.'] }] };

void test('a returning player who has not seen the newest version sees it once', (): void => {
  assert.deepEqual(decideWhatsNew(BETA, null, 120), { kind: 'show', entry: BETA });
  assert.deepEqual(decideWhatsNew(BETA, '0.6', 120), { kind: 'show', entry: BETA });
  assert.deepEqual(decideWhatsNew(BETA, '1.0', 120), { kind: 'none' });
});

void test('a version seen after a newer one is never shown again', (): void => {
  assert.deepEqual(decideWhatsNew(BETA, '1.1', 120), { kind: 'none' });
  assert.deepEqual(decideWhatsNew(BETA, 'junk', 120), { kind: 'show', entry: BETA });
});

void test('a brand-new player is only marked as having seen the newest version', (): void => {
  assert.deepEqual(decideWhatsNew(BETA, null, 0), { kind: 'mark', version: '1.0' });
  assert.deepEqual(decideWhatsNew(BETA, '1.0', 0), { kind: 'none' });
});

void test('no readable latest entry means no notice', (): void => {
  assert.deepEqual(decideWhatsNew(null, null, 120), { kind: 'none' });
  assert.equal(readLatestUpdate(null), null);
  assert.equal(readLatestUpdate(''), null);
  assert.equal(readLatestUpdate('{not json'), null);
  assert.equal(readLatestUpdate('[]'), null);
  assert.equal(readLatestUpdate(JSON.stringify({ ...BETA, version: 'one' })), null);
  assert.equal(readLatestUpdate(JSON.stringify({ ...BETA, summary: null, highlights: [], tech: [], sections: [{ heading: null, lines: ['<img>'] }] })), null);
  assert.deepEqual(readLatestUpdate(JSON.stringify(BETA)), BETA);
});

void test('settling writes the version for a new player, and the notice writes it when closed', (): void => {
  const fresh = createMemoryStore();
  assert.equal(settleWhatsNew(fresh, BETA), null);
  assert.equal(fresh.read(WHATS_NEW.seenKey), '1.0');

  const returning = createMemoryStore();
  returning.write(PLAYED_KEY, '340');
  assert.deepEqual(settleWhatsNew(returning, BETA), BETA);
  assert.equal(returning.read(WHATS_NEW.seenKey), null);
  markSeen(returning, BETA.version);
  assert.equal(settleWhatsNew(returning, BETA), null);
  assert.equal(settleWhatsNew(returning, { ...BETA, date: '2026-12-20', version: '1.1' })?.version, '1.1');
});

void test('the version tag and heading read in the chosen language', (): void => {
  setUiText(new Map([['Beta {version}', 'Bêta {version}'], ['Updated to {version}', 'Mis à jour en {version}']]), 'fr');
  try {
    assert.equal(stageLabel('beta', '1.0'), 'Bêta 1.0');
    assert.equal(stageLabel('alpha', '0.6'), 'Alpha 0.6');
    assert.equal(updatedHeading(BETA), 'Mis à jour en Bêta 1.0');
    assert.equal(tagLabel('beta', '1.0'), 'Bêta 1.0');
  } finally {
    setUiText(new Map());
  }
  assert.equal(tagLabel('gamma', '1.0'), null);
  assert.equal(tagLabel('beta', undefined), null);
  assert.equal(tagLabel(undefined, '1.0'), null);
  assert.equal(tagLabel('beta', '1.0.0'), null);
});
