import assert from 'node:assert/strict';
import { test } from 'node:test';
import { content, createHarness, makeSave } from '../../test/backend-support.ts';
import type { Harness, RecordedRequest } from '../../test/backend-support.ts';
import { isFields } from '../../sim/content/read.ts';
import type { SaveData } from '../../sim/save.ts';
import type { FetchFn } from './api.ts';
import type { Backend } from './backend.ts';
import { createBackend } from './create.ts';

const URL_A: string = 'http://localhost:8787';
const QUIET = { info: (): void => undefined, warn: (): void => undefined };

interface Losing {
  next: boolean;
  dropped: number;
  dropAfter: number;
  readonly fetch: FetchFn;
}

function losing(harness: Harness): Losing {
  const state: Losing = {
    next: false,
    dropped: 0,
    dropAfter: 0,
    fetch: async (url: string, init: RequestInit): Promise<Response> => {
      const saving: boolean = new URL(url).pathname === '/v1/save' && (init.method ?? 'GET') === 'PUT';
      if (saving && state.dropped > 0) {
        state.dropped -= 1;
        throw new TypeError('the save never reached the server');
      }
      const reply: Response = await harness.server.fetch(url, init);
      if (state.next && saving && reply.status === 200) {
        state.next = false;
        state.dropped = state.dropAfter;
        throw new TypeError('the answer was lost on the way back');
      }
      return reply;
    },
  };
  return state;
}

async function wait(harness: Harness, seconds: number): Promise<void> {
  if (seconds <= 0) return;
  await harness.timers.advance(1000);
  await wait(harness, seconds - 1);
}

function lastSent(harness: Harness): Readonly<Record<string, unknown>> | null {
  const request: RecordedRequest | undefined = harness.server.requests.findLast((entry: RecordedRequest): boolean => entry.method === 'PUT');
  const save: unknown = request !== undefined && isFields(request.body) ? request.body['save'] : null;
  return isFields(save) ? save : null;
}

function played(level: number, xp: number, kills: number): SaveData {
  return { ...makeSave(level, xp), kills };
}

void test('a death after a save whose answer was lost does not hand the character back to that older copy and stop saving', async (): Promise<void> => {
  const harness: Harness = createHarness();
  const link: Losing = losing(harness);
  const backend: Backend = createBackend(content, URL_A, { fetch: link.fetch, store: harness.store, clock: harness.clock.read, timers: harness.timers.timers, log: QUIET, characterKeys: [] });
  await backend.load();
  backend.save(played(5, 400, 10));
  await wait(harness, 30);
  link.next = true;
  backend.save(played(5, 900, 20));
  await wait(harness, 1);
  backend.save(played(5, 600, 21));
  await wait(harness, 120);
  assert.equal(backend.state(), 'cloud');
  backend.save(played(5, 650, 30));
  await wait(harness, 120);
  assert.equal(lastSent(harness)?.['kills'], 30);
  assert.equal(lastSent(harness)?.['xp'], 650);
});

void test('a death after a lost answer and a retry that never reached the server still keeps saving the character', async (): Promise<void> => {
  const harness: Harness = createHarness();
  const link: Losing = losing(harness);
  const backend: Backend = createBackend(content, URL_A, { fetch: link.fetch, store: harness.store, clock: harness.clock.read, timers: harness.timers.timers, log: QUIET, characterKeys: [] });
  await backend.load();
  backend.save(played(5, 400, 10));
  await wait(harness, 30);
  link.next = true;
  link.dropAfter = 1;
  backend.save(played(5, 900, 20));
  await wait(harness, 1);
  backend.save(played(5, 600, 21));
  await wait(harness, 120);
  assert.equal(backend.state(), 'cloud');
  backend.save(played(5, 650, 30));
  await wait(harness, 120);
  assert.equal(lastSent(harness)?.['kills'], 30);
  assert.equal(lastSent(harness)?.['xp'], 650);
});
