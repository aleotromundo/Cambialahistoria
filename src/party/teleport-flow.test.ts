import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LiveEvent, LiveListener } from '../backend/live.ts';
import type { TeleportAsk, TeleportNotice } from './teleport-flow.ts';
import { createTeleportFlow } from './teleport-flow.ts';
import type { TeleportGoFrame } from './teleport-protocol.ts';

void test('teleport flow routes asks, notes, refusals, and teleport_go instructions', (): void => {
  const listeners: Set<LiveListener> = new Set();
  const sent: string[] = [];
  let capable: boolean = true;
  const flow = createTeleportFlow({
    live: {
      canTeleport: (): boolean => capable,
      teleport: (frame: string): boolean => {
        sent.push(frame);
        return true;
      },
      subscribe: (listener: LiveListener): (() => void) => {
        listeners.add(listener);
        return (): void => {
          listeners.delete(listener);
        };
      },
    },
  });
  const asked: TeleportAsk[] = [];
  const notes: TeleportNotice[] = [];
  const goes: TeleportGoFrame[] = [];
  flow.onAsked((entry: TeleportAsk): void => {
    asked.push(entry);
  });
  flow.onNote((entry: TeleportNotice): void => {
    notes.push(entry);
  });
  flow.onGo((entry: TeleportGoFrame): void => {
    goes.push(entry);
  });

  const emit = (event: LiveEvent): void => {
    for (const listener of listeners) listener(event);
  };

  assert.equal(flow.ask('Bo Reed'), true);
  assert.deepEqual(JSON.parse(sent[0] ?? '{}'), { type: 'teleport_ask', to: 'Bo Reed' });

  emit({ type: 'teleport', frame: { type: 'teleport_asked', id: 4, from: 'Ada', level: 5, zone: 'hideout', expiresAt: 1000 } });
  assert.equal(asked.length, 1);
  assert.equal(flow.answer(4, true), true);
  assert.deepEqual(JSON.parse(sent[1] ?? '{}'), { type: 'teleport_answer', id: 4, accept: true });

  emit({ type: 'teleport', frame: { type: 'teleport_note', kind: 'accepted', name: 'Bo Reed' } });
  emit({ type: 'teleport', frame: { type: 'teleport_refused', reason: 'not_friends', name: 'Cy' } });
  assert.equal(notes.length, 2);
  assert.equal(notes[0]?.tone, 'teleport');
  assert.equal(notes[1]?.tone, 'warn');

  emit({ type: 'teleport', frame: { type: 'teleport_go', mode: 'hideout', zone: 'hideout', x: 10, z: 12, name: 'Bo Reed' } });
  assert.equal(goes.length, 1);

  capable = false;
  assert.equal(flow.ask('Bo Reed'), false);
  assert.equal(notes.at(-1)?.tone, 'warn');
});
