import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readServerFrame } from './live-protocol.ts';
import type { ServerFrame } from './live-protocol.ts';

void test('welcome parses optional clientBuild and updateNote and ignores invalid values', (): void => {
  const withBoth: ServerFrame | null = readServerFrame(JSON.stringify({ type: 'welcome', you: 'c1', chat: [], clientBuild: '9ce1353', updateNote: 'Open Beta' }));
  assert.ok(withBoth !== null && withBoth.type === 'welcome');
  assert.equal(withBoth.clientBuild, '9ce1353');
  assert.equal(withBoth.updateNote, 'Open Beta');

  const fullHash: ServerFrame | null = readServerFrame(JSON.stringify({ type: 'welcome', clientBuild: 'a'.repeat(40) }));
  assert.ok(fullHash !== null && fullHash.type === 'welcome');
  assert.equal(fullHash.roaming, null);
  assert.equal(fullHash.clientBuild, 'a'.repeat(40));
  assert.equal(fullHash.updateNote, undefined);

  const invalid: ServerFrame | null = readServerFrame(JSON.stringify({ type: 'welcome', clientBuild: 'NOTHEX_', updateNote: 'x'.repeat(201) }));
  assert.ok(invalid !== null && invalid.type === 'welcome');
  assert.equal(invalid.clientBuild, undefined);
  assert.equal(invalid.updateNote, undefined);
});

void test('update_notice parses valid countdown frames and drops malformed ones', (): void => {
  assert.deepEqual(readServerFrame(JSON.stringify({ type: 'update_notice', inSeconds: 300, note: 'Open Beta' })), {
    type: 'update_notice',
    inSeconds: 300,
    note: 'Open Beta',
  });
  assert.deepEqual(readServerFrame(JSON.stringify({ type: 'update_notice', inSeconds: 0, note: null })), {
    type: 'update_notice',
    inSeconds: 0,
    note: null,
  });
  assert.deepEqual(readServerFrame(JSON.stringify({ type: 'update_notice', inSeconds: 60 })), {
    type: 'update_notice',
    inSeconds: 60,
    note: null,
  });
  for (const bad of [
    { type: 'update_notice', inSeconds: -1 },
    { type: 'update_notice', inSeconds: 86_401 },
    { type: 'update_notice', inSeconds: 1.5 },
    { type: 'update_notice', inSeconds: '60' },
    { type: 'update_notice', inSeconds: 60, note: '' },
    { type: 'update_notice', inSeconds: 60, note: 'x'.repeat(201) },
    { type: 'update_notice', inSeconds: 60, note: 123 },
  ]) {
    assert.equal(readServerFrame(JSON.stringify(bad)), null, JSON.stringify(bad));
  }
});
