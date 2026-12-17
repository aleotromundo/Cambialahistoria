import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { KeyValueStore } from '../backend/backend.ts';
import { serializeSyncRecord, SYNC_KEY } from '../backend/sync-record.ts';
import { GUEST_AVATAR_SEED } from './pixel-avatar.ts';
import { createSiteAuth } from './site-auth.ts';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const data: Map<string, string> = new Map<string, string>(Object.entries(initial));
  return {
    read: (key: string): string | null => data.get(key) ?? null,
    write: (key: string, value: string): boolean => {
      data.set(key, value);
      return true;
    },
    remove: (key: string): void => {
      data.delete(key);
    },
  };
}

function jsonRes(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

void test('site auth remembers signed-in SYNC_KEY sessions, loads roster, and clears cleanly on sign out', async (): Promise<void> => {
  const serverUrl: string = 'https://theloststorm.com';
  const token: string = 'a'.repeat(43);
  const store: KeyValueStore = memoryStore({
    [SYNC_KEY]: serializeSyncRecord({
      serverUrl,
      accountId: 'acc-1',
      token,
      revision: 3,
      updatedAt: null,
      savedAt: null,
      pending: false,
      overwriteCloud: false,
    }),
  });
  const auth = createSiteAuth(serverUrl, store, (url: string): Promise<Response> => {
    if (url.endsWith('/v1/auth/providers')) return Promise.resolve(jsonRes(200, { google: { clientId: 'cid.apps.googleusercontent.com' }, email: null }));
    if (url.endsWith('/v1/me')) return Promise.resolve(jsonRes(200, { accountId: 'acc-1', kind: 'google', name: 'Ash', username: 'StormAsh' }));
    if (url.endsWith('/v1/characters')) {
      return Promise.resolve(
        jsonRes(200, {
          characters: [{ id: 'acc-1', name: 'StormAsh', hero: 'woman', level: 42, furthest: 'Storm Rim' }],
          max: 6,
          default: 'acc-1',
          username: 'StormAsh',
        }),
      );
    }
    if (url.endsWith('/v1/signout')) return Promise.resolve(jsonRes(200, { signedOut: true }));
    return Promise.resolve(jsonRes(404, {}));
  });

  const loaded = await auth.refresh();
  assert.equal(loaded.signedIn, true);
  assert.equal(loaded.probing, false);
  assert.equal(loaded.displayName, 'StormAsh');
  assert.equal(loaded.pixelSeed, 'acc-1');
  assert.equal(loaded.characters.length, 1);

  const reloaded = createSiteAuth(serverUrl, store, (): Promise<Response> => Promise.resolve(jsonRes(500, {})));
  const beforeFetch = reloaded.snapshot();
  assert.equal(beforeFetch.signedIn, true);
  assert.equal(beforeFetch.probing, true);
  assert.equal(beforeFetch.displayName, 'StormAsh');
  assert.equal(beforeFetch.pixelSeed, 'acc-1');
  assert.equal(beforeFetch.characters.length, 1);

  const outcome = await auth.signOut();
  assert.equal(outcome, 'ok');
  const after = auth.snapshot();
  assert.equal(after.signedIn, false);
  assert.equal(after.probing, false);
  assert.equal(after.pixelSeed, GUEST_AVATAR_SEED);
  assert.equal(store.read(SYNC_KEY), null);
});

void test('site auth refuses sign out while local save progress is still pending cloud sync', async (): Promise<void> => {
  const serverUrl: string = 'https://theloststorm.com';
  const token: string = 'b'.repeat(43);
  const rawRecord: string = serializeSyncRecord({
    serverUrl,
    accountId: 'acc-2',
    token,
    revision: 4,
    updatedAt: null,
    savedAt: null,
    pending: true,
    overwriteCloud: false,
  });
  const store: KeyValueStore = memoryStore({ [SYNC_KEY]: rawRecord });
  let signOutCalled: boolean = false;
  const auth = createSiteAuth(serverUrl, store, (url: string): Promise<Response> => {
    if (url.endsWith('/v1/auth/providers')) return Promise.resolve(jsonRes(200, { google: null, email: null }));
    if (url.endsWith('/v1/me')) return Promise.resolve(jsonRes(200, { accountId: 'acc-2', kind: 'google', name: 'Ash', username: 'PendingAsh' }));
    if (url.endsWith('/v1/characters')) return Promise.resolve(jsonRes(200, { characters: [], max: 6, default: 'acc-2', username: 'PendingAsh' }));
    if (url.endsWith('/v1/signout')) {
      signOutCalled = true;
      return Promise.resolve(jsonRes(200, { signedOut: true }));
    }
    return Promise.resolve(jsonRes(404, {}));
  });

  await auth.refresh();
  const outcome = await auth.signOut();
  assert.equal(outcome, 'unsynced');
  assert.equal(signOutCalled, false);
  assert.equal(store.read(SYNC_KEY), rawRecord);
  assert.equal(auth.snapshot().signedIn, true);
});

void test('site auth preserves cached roster and username if /v1/characters fails while /v1/me succeeds', async (): Promise<void> => {
  const serverUrl: string = 'https://theloststorm.com';
  const token: string = 'c'.repeat(43);
  const store: KeyValueStore = memoryStore({
    [SYNC_KEY]: serializeSyncRecord({
      serverUrl,
      accountId: 'acc-3',
      token,
      revision: 5,
      updatedAt: null,
      savedAt: null,
      pending: false,
      overwriteCloud: false,
    }),
  });
  let failChars: boolean = false;
  const fetchFn = (url: string): Promise<Response> => {
    if (url.endsWith('/v1/auth/providers')) return Promise.resolve(jsonRes(200, { google: null, email: null }));
    if (url.endsWith('/v1/me')) return Promise.resolve(jsonRes(200, { accountId: 'acc-3', kind: 'google', name: 'Fallback Profile' }));
    if (url.endsWith('/v1/characters')) {
      if (failChars) return Promise.resolve(jsonRes(503, { error: 'busy' }));
      return Promise.resolve(
        jsonRes(200, {
          characters: [{ id: 'acc-3', name: 'EmberAsh', hero: 'man', level: 55, furthest: 'The Storm Rim' }],
          max: 6,
          default: 'acc-3',
          username: 'EmberAsh',
        }),
      );
    }
    return Promise.resolve(jsonRes(404, {}));
  };

  const first = createSiteAuth(serverUrl, store, fetchFn);
  await first.refresh();
  failChars = true;
  const reloaded = createSiteAuth(serverUrl, store, fetchFn);
  const refreshed = await reloaded.refresh();
  assert.equal(refreshed.signedIn, true);
  assert.equal(refreshed.username, 'EmberAsh');
  assert.equal(refreshed.displayName, 'EmberAsh');
  assert.equal(refreshed.characters.length, 1);
  assert.equal(refreshed.characters[0]?.name, 'EmberAsh');
});
