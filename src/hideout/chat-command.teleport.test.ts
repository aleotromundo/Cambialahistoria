import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseChat } from './chat-command.ts';
import { command, EMPTY_CHAT } from './chat.ts';

void test('/tp and /teleport parse a player name and dispatch a teleport chat action', (): void => {
  assert.deepEqual(parseChat('/tp Bo Reed', ['Bo Reed']), { kind: 'teleport', name: 'Bo Reed' });
  assert.deepEqual(parseChat('/teleport "Bo Reed"', []), { kind: 'teleport', name: 'Bo Reed' });
  assert.deepEqual(parseChat('/tp', []), { kind: 'no_name', command: '/tp' });
  const step = command(EMPTY_CHAT, { kind: 'teleport', name: 'Bo Reed' });
  assert.deepEqual(step.action, { kind: 'teleport', name: 'Bo Reed' });
});
