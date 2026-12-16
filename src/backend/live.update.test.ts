import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFakeClock, createFakeTimers } from '../../test/backend-support.ts';
import { must } from '../../test/support.ts';
import { createLive } from './live.ts';
import type { Live, LiveEvent, SocketHandlers } from './live.ts';

function connectLive(): { readonly events: LiveEvent[]; readonly handlers: SocketHandlers } {
  const clock = createFakeClock();
  const sockets: SocketHandlers[] = [];
  const events: LiveEvent[] = [];
  const live: Live = createLive({
    serverUrl: 'http://localhost:8787',
    open: (_url: string, given: SocketHandlers) => {
      sockets.push(given);
      return { send: (): boolean => true, close: (): void => undefined };
    },
    token: (): string | null => 'secret-token',
    clock: clock.read,
    timers: createFakeTimers(clock).timers,
    random: (): number => 1,
  });
  live.subscribe((event: LiveEvent): void => {
    events.push(event);
  });
  live.update({ zone: 'hideout', x: 0, z: 0, facing: 0 });
  const handlers: SocketHandlers = must(sockets[0], 'a socket was opened');
  handlers.open();
  return { events, handlers };
}

void test('live emits release from welcome even without roaming and forwards update_notice frames', (): void => {
  const { events, handlers } = connectLive();
  handlers.message(JSON.stringify({ type: 'welcome', clientBuild: '9ce1353', updateNote: 'Open Beta' }));
  assert.deepEqual(events, [{ type: 'release', clientBuild: '9ce1353', updateNote: 'Open Beta' }]);

  handlers.message(JSON.stringify({ type: 'update_notice', inSeconds: 60, note: 'Open Beta' }));
  assert.deepEqual(events.at(-1), { type: 'update_notice', inSeconds: 60, note: 'Open Beta' });

  handlers.closed(1006);
  assert.equal(events.some((event: LiveEvent): boolean => event.type === 'gone'), false);
});
