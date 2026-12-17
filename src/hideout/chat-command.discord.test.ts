import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseChat } from './chat-command.ts';
import { isInviteCall } from './chat-invite.ts';

void test('/discord and !discord both say the invite call on the current channel', (): void => {
  assert.deepEqual(parseChat('/discord', []), { kind: 'say', text: '!discord' });
  assert.deepEqual(parseChat('/Discord ignored', []), { kind: 'say', text: '!discord' });
  assert.deepEqual(parseChat('!discord', []), { kind: 'say', text: '!discord' });
  const said = parseChat('/discord', []);
  assert.equal(said.kind === 'say' && isInviteCall(said.text), true);
});
