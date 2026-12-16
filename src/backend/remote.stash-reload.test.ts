import assert from 'node:assert/strict';
import { test } from 'node:test';
import { content, createHarness, makeSave } from '../../test/backend-support.ts';
import type { Harness, RecordedRequest } from '../../test/backend-support.ts';
import { isFields } from '../../sim/content/read.ts';
import { generateItem } from '../../sim/items.ts';
import { createRng } from '../../sim/rng.ts';
import type { SaveData } from '../../sim/save.ts';
import type { ItemInstance } from '../../sim/world/types.ts';
import { must } from '../../test/support.ts';
import type { FetchFn } from './api.ts';
import type { Backend } from './backend.ts';
import { createBackend } from './create.ts';
import { readStashRecord, serializeStashRecord, STASH_KEY } from './shared-stash.ts';
import type { StashRecord } from './shared-stash.ts';

const URL_A: string = 'http://localhost:8787';
const QUIET = { info: (): void => undefined, warn: (): void => undefined };

interface SharedLogin {
  items: unknown;
  revision: number;
  refused: number;
  readonly fetch: FetchFn;
}

function gear(seed: number): ItemInstance {
  const bases: readonly string[] = [...content.itemBases.values()].filter((candidate): boolean => candidate.slot !== null).map((candidate): string => candidate.id);
  const base: string | undefined = bases[seed % 3];
  const rarity: string | undefined = content.rarities[0]?.id;
  assert.ok(base !== undefined && rarity !== undefined);
  const item: ItemInstance | null = generateItem(content, createRng(seed), seed, 1, base, rarity);
  assert.ok(item !== null);
  return item;
}

function stashing(items: readonly (ItemInstance | null)[], gold: number): SaveData {
  const save: SaveData = makeSave(2, 0);
  return { ...save, gold, stash: save.stash.map((entry: ItemInstance | null, index: number): ItemInstance | null => items[index] ?? entry) };
}

function answer(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function sharing(harness: Harness, items: readonly (ItemInstance | null)[], revision: number): SharedLogin {
  const login: SharedLogin = {
    items,
    revision,
    refused: 0,
    fetch: async (url: string, init: RequestInit): Promise<Response> => {
      const method: string = init.method ?? 'GET';
      const sent: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : null;
      const putting: boolean = new URL(url).pathname === '/v1/save' && method === 'PUT' && isFields(sent) && 'stashRevision' in sent;
      if (putting && isFields(sent) && sent['stashRevision'] !== login.revision) {
        login.refused += 1;
        return answer({ error: { code: 'stash_conflict', message: 'moved on' }, stash: { items: login.items, revision: login.revision } }, 409);
      }
      const reply: Response = await harness.server.fetch(url, init);
      if (new URL(url).pathname !== '/v1/save' || reply.status !== 200) return reply;
      const body: unknown = await reply.json();
      assert.ok(isFields(body));
      const extra: Record<string, unknown> = {};
      if (method === 'GET') extra['stash'] = { items: login.items, revision: login.revision };
      if (putting && isFields(sent) && isFields(sent['save'])) {
        login.items = sent['save']['stash'];
        login.revision += 1;
        extra['stashRevision'] = login.revision;
      }
      return answer({ ...body, ...extra }, 200);
    },
  };
  return login;
}

function open(harness: Harness, fetch: FetchFn): Backend {
  return createBackend(content, URL_A, { fetch, store: harness.store, clock: harness.clock.read, timers: harness.timers.timers, log: QUIET, characterKeys: [] });
}

function looks(items: unknown): readonly string[] {
  if (!Array.isArray(items)) return [];
  const list: readonly unknown[] = items;
  return list.flatMap((item: unknown): string[] => (isFields(item) ? [JSON.stringify([item['base'], item['rarity'], item['level'], item['affixes']])] : []));
}

function uidsIn(value: unknown): number[] {
  const list: readonly unknown[] = Array.isArray(value) ? value : isFields(value) ? Object.values(value) : [];
  return list.flatMap((item: unknown): number[] => (isFields(item) && typeof item['uid'] === 'number' ? [item['uid']] : []));
}

function lastSave(harness: Harness): Readonly<Record<string, unknown>> {
  const request: RecordedRequest = must(harness.server.requests.findLast((entry: RecordedRequest): boolean => entry.method === 'PUT'), 'a PUT');
  assert.ok(isFields(request.body) && isFields(request.body['save']));
  return request.body['save'];
}

function deviceRecord(harness: Harness): StashRecord {
  return must(readStashRecord(content, harness.store.read(STASH_KEY)), 'the device stash');
}

void test('after a stash conflict stopped saving, the reload keeps saving and leaves the login stash as it was', async (): Promise<void> => {
  const harness: Harness = createHarness();
  const login: SharedLogin = sharing(harness, [gear(5)], 3);
  const first: Backend = open(harness, login.fetch);
  await first.load();
  login.items = [gear(10)];
  login.revision += 1;
  first.save(stashing([gear(6)], 321));
  await harness.timers.advance(60_000);
  assert.equal(first.state(), 'stopped');
  assert.equal(login.refused, 1);
  first.close();
  const next: Backend = open(harness, login.fetch);
  assert.equal((await next.load())?.gold, 321);
  await harness.timers.advance(1000);
  assert.deepEqual(looks(login.items), looks([gear(10)]));
  assert.equal(deviceRecord(harness).revision, login.revision);
  next.save(stashing([gear(10)], 400));
  await harness.timers.advance(60_000);
  assert.equal(login.refused, 1);
  assert.equal(next.state(), 'cloud');
  assert.equal(lastSave(harness)['gold'], 400);
  next.close();
  const third: Backend = open(harness, login.fetch);
  assert.equal((await third.load())?.gold, 400);
  third.save(stashing([gear(10)], 401));
  await harness.timers.advance(60_000);
  assert.equal(login.refused, 1);
  assert.equal(lastSave(harness)['gold'], 401);
});

void test('a character whose own save holds an older stash than the device is loaded and saved on from the device stash', async (): Promise<void> => {
  const harness: Harness = createHarness();
  const login: SharedLogin = sharing(harness, [gear(5)], 3);
  const first: Backend = open(harness, login.fetch);
  await first.load();
  first.save(stashing([gear(6)], 100));
  await harness.timers.advance(1000);
  harness.server.goDown();
  first.save(stashing([gear(6)], 150));
  first.close();
  harness.server.comeUp();
  login.items = [gear(10)];
  login.revision += 1;
  harness.store.write(STASH_KEY, serializeStashRecord({ ...deviceRecord(harness), items: [gear(10)], revision: login.revision }));
  const next: Backend = open(harness, login.fetch);
  assert.equal((await next.load())?.gold, 150);
  assert.deepEqual(looks(next.stash()), looks([gear(10)]));
  await harness.timers.advance(1000);
  assert.equal(lastSave(harness)['gold'], 150);
  assert.deepEqual(looks(login.items), looks([gear(10)]));
  assert.equal(deviceRecord(harness).revision, login.revision);
  next.save(stashing([gear(10)], 175));
  await harness.timers.advance(60_000);
  assert.equal(login.refused, 0);
  assert.equal(next.state(), 'cloud');
  assert.equal(lastSave(harness)['gold'], 175);
});

void test('the stash sent at load is numbered past every item the character already holds', async (): Promise<void> => {
  const harness: Harness = createHarness();
  const login: SharedLogin = sharing(harness, [gear(5)], 3);
  const first: Backend = open(harness, login.fetch);
  await first.load();
  harness.server.goDown();
  first.save(stashing([gear(6)], 150));
  first.close();
  harness.server.comeUp();
  harness.store.write(STASH_KEY, serializeStashRecord({ ...deviceRecord(harness), items: [gear(10)], revision: login.revision }));
  const next: Backend = open(harness, login.fetch);
  await next.load();
  await harness.timers.advance(1000);
  const sent: Readonly<Record<string, unknown>> = lastSave(harness);
  const stash: unknown = sent['stash'];
  assert.ok(Array.isArray(stash));
  const list: readonly unknown[] = stash;
  const placed: readonly number[] = list.flatMap((item: unknown): number[] => (isFields(item) && typeof item['uid'] === 'number' ? [item['uid']] : []));
  assert.equal(placed.length, 1);
  const nextUid: unknown = sent['nextItemUid'];
  assert.ok(typeof nextUid === 'number');
  const held: readonly number[] = ['inventory', 'satchel', 'spilled', 'equipped'].flatMap((field: string): number[] => uidsIn(sent[field]));
  assert.ok(held.length > 0);
  assert.ok(placed.every((uid: number): boolean => uid < nextUid && !held.includes(uid)));
});

void test('a character loaded away from the cloud with an older stash than the device sends the device stash once the cloud is back, and keeps saving', async (): Promise<void> => {
  const harness: Harness = createHarness();
  const login: SharedLogin = sharing(harness, [gear(5)], 3);
  const first: Backend = open(harness, login.fetch);
  await first.load();
  first.save(stashing([gear(6)], 100));
  await harness.timers.advance(1000);
  harness.server.goDown();
  first.save(stashing([gear(6)], 150));
  first.close();
  login.items = [gear(10)];
  login.revision += 1;
  harness.store.write(STASH_KEY, serializeStashRecord({ ...deviceRecord(harness), items: [gear(10)], revision: login.revision }));
  const next: Backend = open(harness, login.fetch);
  assert.equal((await next.load())?.gold, 150);
  assert.deepEqual(looks(next.stash()), looks([gear(10)]));
  harness.server.comeUp();
  await harness.timers.advance(10_000);
  assert.equal(lastSave(harness)['gold'], 150);
  assert.deepEqual(looks(login.items), looks([gear(10)]));
  assert.equal(deviceRecord(harness).revision, login.revision);
  next.save(stashing([gear(10)], 175));
  await harness.timers.advance(60_000);
  assert.equal(login.refused, 0);
  assert.equal(lastSave(harness)['gold'], 175);
});
