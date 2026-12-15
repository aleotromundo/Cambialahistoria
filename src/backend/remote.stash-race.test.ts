import assert from 'node:assert/strict';
import { test } from 'node:test';
import { content, createHarness, makeSave } from '../../test/backend-support.ts';
import type { Harness, RecordedRequest } from '../../test/backend-support.ts';
import { isFields } from '../../sim/content/read.ts';
import { generateItem } from '../../sim/items.ts';
import { createRng } from '../../sim/rng.ts';
import type { SaveData } from '../../sim/save.ts';
import type { ItemInstance } from '../../sim/world/types.ts';
import type { FetchFn } from './api.ts';
import type { Backend } from './backend.ts';
import { createBackend } from './create.ts';

const URL_A: string = 'http://localhost:8787';
const QUIET = { info: (): void => undefined, warn: (): void => undefined };

interface Login {
  items: unknown;
  gold: unknown;
  revision: number;
  refused: number;
  holding: boolean;
  losing: boolean;
  release: () => void;
  readonly fetch: FetchFn;
}

function gear(uid: number): ItemInstance {
  const base: string | undefined = [...content.itemBases.values()].find((candidate): boolean => candidate.slot !== null)?.id;
  const rarity: string | undefined = content.rarities[0]?.id;
  assert.ok(base !== undefined && rarity !== undefined);
  const item: ItemInstance | null = generateItem(content, createRng(uid), uid, 1, base, rarity);
  assert.ok(item !== null);
  return item;
}

function stashing(items: readonly (ItemInstance | null)[], gold: number, kills: number = 0): SaveData {
  const save: SaveData = makeSave(2, 0);
  return { ...save, gold, kills, stash: save.stash.map((entry: ItemInstance | null, index: number): ItemInstance | null => items[index] ?? entry) };
}

function answer(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function login(harness: Harness, items: readonly (ItemInstance | null)[], revision: number, sharedGold: boolean): Login {
  const shared: Login = {
    items,
    gold: 0,
    revision,
    refused: 0,
    holding: false,
    losing: false,
    release: (): void => undefined,
    fetch: async (url: string, init: RequestInit): Promise<Response> => {
      const method: string = init.method ?? 'GET';
      const sent: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : null;
      const putting: boolean = new URL(url).pathname === '/v1/save' && method === 'PUT' && isFields(sent) && 'stashRevision' in sent;
      if (putting && isFields(sent) && sent['stashRevision'] !== shared.revision) {
        shared.refused += 1;
        return answer({ error: { code: 'stash_conflict', message: 'moved on' }, stash: { items: shared.items, revision: shared.revision, ...(sharedGold ? { gold: shared.gold } : {}) } }, 409);
      }
      const reply: Response = await harness.server.fetch(url, init);
      if (new URL(url).pathname !== '/v1/save' || reply.status !== 200) return reply;
      const body: unknown = await reply.json();
      assert.ok(isFields(body));
      const extra: Record<string, unknown> = {};
      if (method === 'GET') extra['stash'] = { items: shared.items, revision: shared.revision, ...(sharedGold ? { gold: shared.gold } : {}) };
      if (putting && isFields(sent) && isFields(sent['save'])) {
        shared.items = sent['save']['stash'];
        if (sharedGold && sent['sharedGold'] === true) shared.gold = sent['save']['gold'];
        shared.revision += 1;
        extra['stashRevision'] = shared.revision;
      }
      if (putting && shared.holding) {
        shared.holding = false;
        await new Promise<void>((resolve: () => void): void => {
          shared.release = resolve;
        });
      }
      if (putting && shared.losing) {
        shared.losing = false;
        throw new TypeError('the answer was lost on the way back');
      }
      return answer({ ...body, ...extra }, 200);
    },
  };
  return shared;
}

function open(harness: Harness, fetch: FetchFn): Backend {
  return createBackend(content, URL_A, { fetch, store: harness.store, clock: harness.clock.read, timers: harness.timers.timers, log: QUIET, characterKeys: [] });
}

async function wait(harness: Harness, seconds: number): Promise<void> {
  if (seconds <= 0) return;
  await harness.timers.advance(1000);
  await wait(harness, seconds - 1);
}

function killsSent(harness: Harness): unknown {
  const request: RecordedRequest | undefined = harness.server.requests.findLast((entry: RecordedRequest): boolean => entry.method === 'PUT');
  const save: unknown = request !== undefined && isFields(request.body) ? request.body['save'] : null;
  return isFields(save) ? save['kills'] : null;
}

function uids(items: unknown): readonly unknown[] {
  if (!Array.isArray(items)) return [];
  const list: readonly unknown[] = items;
  return list.flatMap((item: unknown): unknown[] => (isFields(item) ? [item['uid']] : []));
}

for (const sharedGold of [false, true]) {
  void test(`an item stashed while a save waits for its answer does not stop saving (${sharedGold ? 'shared gold' : 'own gold'})`, async (): Promise<void> => {
    const harness: Harness = createHarness();
    const shared: Login = login(harness, [gear(5)], 3, sharedGold);
    const backend: Backend = open(harness, shared.fetch);
    await backend.load();
    shared.holding = true;
    backend.save(stashing([gear(6)], 100, 1));
    await harness.timers.advance(1000);
    assert.equal(shared.revision, 4);
    backend.save(stashing([gear(6), gear(7)], 90, 2));
    shared.release();
    await wait(harness, 30);
    backend.save(stashing([gear(6), gear(7)], 500, 3));
    await wait(harness, 120);
    assert.equal(shared.refused, 0);
    assert.deepEqual(uids(shared.items), [6, 7]);
    assert.equal(killsSent(harness), 3);
  });
}

void test('a save whose answer was lost, followed by gold spent, does not stop saving with shared gold', async (): Promise<void> => {
  const harness: Harness = createHarness();
  const shared: Login = login(harness, [gear(5)], 3, true);
  const backend: Backend = open(harness, shared.fetch);
  await backend.load();
  shared.losing = true;
  backend.save(stashing([gear(6)], 100, 1));
  await harness.timers.advance(1000);
  assert.equal(shared.revision, 4);
  backend.save(stashing([gear(6)], 40, 2));
  await wait(harness, 120);
  assert.equal(backend.state(), 'cloud');
  backend.save(stashing([gear(6)], 40, 3));
  await wait(harness, 120);
  assert.equal(killsSent(harness), 3);
  assert.deepEqual(uids(shared.items), [6]);
});
