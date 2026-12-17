import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readServerFrame, sayFrame, whisperFrame } from './live-protocol.ts';
import { partySayFrame } from '../party/party-protocol.ts';

const SAMPLE_ITEM = {
  id: 'itm_123',
  base: 'rusted_blade',
  rarity: 'stormtouched',
  level: 24,
  affixes: [{ affix: 'sharp', value: 12 }],
};

void test('readServerFrame parses auction_sold frames and rejects malformed ones', (): void => {
  const valid = readServerFrame(JSON.stringify({ type: 'auction_sold', item: SAMPLE_ITEM, price: 500, proceeds: 450 }));
  assert.deepEqual(valid, { type: 'auction_sold', item: SAMPLE_ITEM, price: 500, proceeds: 450 });
  assert.equal(readServerFrame(JSON.stringify({ type: 'auction_sold', item: SAMPLE_ITEM, price: -1, proceeds: 0 })), null);
  assert.equal(readServerFrame(JSON.stringify({ type: 'auction_sold', item: { id: '' }, price: 100, proceeds: 90 })), null);
});

void test('readServerFrame parses optional linked items on said, whisper, and party_said lines', (): void => {
  const said = readServerFrame(JSON.stringify({ type: 'said', line: { id: 7, from: 'p1', name: 'Ash', text: 'Look [Rusted Blade]', at: null, item: SAMPLE_ITEM } }));
  assert.equal(said?.type, 'said');
  assert.deepEqual(said.line.item, SAMPLE_ITEM);

  const unidentified = { ...SAMPLE_ITEM, affixes: [], unidentified: true as const };
  const whispered = readServerFrame(JSON.stringify({ type: 'whisper', dir: 'from', with: 'Ash', line: { id: 8, from: 'p1', name: 'Ash', text: '[Rusted Blade]', at: null, item: unidentified } }));
  assert.equal(whispered?.type, 'whisper');
  assert.deepEqual(whispered.line.item, unidentified);

  const partySaid = readServerFrame(JSON.stringify({ type: 'party_said', line: { id: 9, from: 'p1', name: 'Ash', text: '[Rusted Blade]', at: null, item: SAMPLE_ITEM } }));
  assert.equal(partySaid?.type, 'party');
  assert.equal(partySaid.frame.type, 'party_said');
  assert.deepEqual(partySaid.frame.line.item, SAMPLE_ITEM);

  const bad = readServerFrame(JSON.stringify({ type: 'said', line: { id: 10, from: 'p1', name: 'Ash', text: 'bad', at: null, item: { id: 42 } } }));
  assert.equal(bad?.type, 'said');
  assert.equal(bad.line.item, undefined);
});

void test('sayFrame, whisperFrame, and partySayFrame encode optional item refs cleanly', (): void => {
  assert.deepEqual(JSON.parse(sayFrame('hi')), { type: 'say', text: 'hi' });
  assert.deepEqual(JSON.parse(sayFrame('check [Blade]', null, { id: 'itm_1' })), { type: 'say', text: 'check [Blade]', item: { id: 'itm_1' } });
  assert.deepEqual(JSON.parse(whisperFrame('Ash', '[Blade]', { id: 'itm_2', unidentified: true })), { type: 'whisper', to: 'Ash', text: '[Blade]', item: { id: 'itm_2', unidentified: true } });
  assert.deepEqual(JSON.parse(partySayFrame('[Blade]', { id: 'itm_3' })), { type: 'party_say', text: '[Blade]', item: { id: 'itm_3' } });
});
