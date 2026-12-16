import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { KeyValueStore } from '../backend/backend.ts';
import { clearSiteAuthCache, readSiteAuthCache, SITE_AUTH_CACHE_KEY, writeSiteAuthCache } from './site-auth-cache.ts';

function memoryStore(): KeyValueStore {
  const map: Map<string, string> = new Map<string, string>();
  return {
    read: (key: string): string | null => map.get(key) ?? null,
    write: (key: string, value: string): boolean => {
      map.set(key, value);
      return true;
    },
    remove: (key: string): void => {
      map.delete(key);
    },
  };
}

void test('site auth cache round-trips signed-in user identity, tier, and characters for matching server and account', (): void => {
  const store: KeyValueStore = memoryStore();
  writeSiteAuthCache(store, {
    serverUrl: 'https://theloststorm.com',
    accountId: 'acc-1',
    kind: 'google',
    displayName: 'marginsystems',
    username: 'marginsystems',
    supporterTier: 'warden',
    pixelSeed: 'acc-1',
    characters: [{ id: 'c1', name: 'Osk Miller', hero: 'woman', level: 48, furthest: 'The Storm Rim' }],
  });

  const hit = readSiteAuthCache(store, 'https://theloststorm.com', 'acc-1');
  if (hit === null) assert.fail('expected cached auth record');
  assert.equal(hit.displayName, 'marginsystems');
  assert.equal(hit.supporterTier, 'warden');
  assert.equal(hit.characters.length, 1);
  assert.equal(hit.characters[0]?.name, 'Osk Miller');

  assert.equal(readSiteAuthCache(store, 'https://other.example', 'acc-1'), null);
  assert.equal(readSiteAuthCache(store, 'https://theloststorm.com', 'acc-2'), null);

  clearSiteAuthCache(store);
  assert.equal(store.read(SITE_AUTH_CACHE_KEY), null);
});

void test('site auth cache rejects malformed JSON and guest records', (): void => {
  const store: KeyValueStore = memoryStore();
  store.write(SITE_AUTH_CACHE_KEY, '{broken');
  assert.equal(readSiteAuthCache(store, 'https://theloststorm.com', 'acc-1'), null);

  store.write(
    SITE_AUTH_CACHE_KEY,
    JSON.stringify({
      version: 1,
      serverUrl: 'https://theloststorm.com',
      accountId: 'acc-1',
      kind: 'guest',
      displayName: 'Guest',
      username: null,
      supporterTier: null,
      pixelSeed: 'acc-1',
      characters: [],
    }),
  );
  assert.equal(readSiteAuthCache(store, 'https://theloststorm.com', 'acc-1'), null);
});
