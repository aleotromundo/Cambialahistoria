import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FetchFn } from '../backend/api.ts';
import { createOnlineApi, newSessionId, ONLINE, presenceId, readOnlineConfig } from './online.ts';

interface Seen {
  readonly url: string;
  readonly init: RequestInit;
}

function recordingFetch(status: number, body: string, seen: Seen[]): FetchFn {
  return (url: string, init: RequestInit): Promise<Response> => {
    seen.push({ url, init });
    return Promise.resolve(new Response(body, { status, headers: { 'Content-Type': 'application/json' } }));
  };
}

function bodyText(init: RequestInit): string {
  return typeof init.body === 'string' ? init.body : '';
}

function memoryStore(initial: Readonly<Record<string, string>> = {}): Storage {
  const data: Map<string, string> = new Map<string, string>(Object.entries(initial));
  return {
    get length(): number {
      return data.size;
    },
    clear(): void {
      data.clear();
    },
    getItem(key: string): string | null {
      return data.get(key) ?? null;
    },
    key(index: number): string | null {
      return Array.from(data.keys())[index] ?? null;
    },
    removeItem(key: string): void {
      data.delete(key);
    },
    setItem(key: string, value: string): void {
      data.set(key, value);
    },
  };
}

function serviceRoleKey(): string {
  const payload: string = btoa(JSON.stringify({ role: 'service_role' })).replace(/=+$/, '');
  return `e30.${payload}.signature`;
}

void test('a public Supabase URL and a publishable key are accepted, a secret is not', (): void => {
  assert.deepEqual(readOnlineConfig(' https://demo.supabase.co/ ', ' sb_publishable_demo '), { url: 'https://demo.supabase.co', key: 'sb_publishable_demo' });
  assert.deepEqual(readOnlineConfig('https://demo.supabase.co/base/', 'sb_publishable_demo'), { url: 'https://demo.supabase.co/base', key: 'sb_publishable_demo' });
  assert.equal(readOnlineConfig('http://demo.supabase.co', 'sb_publishable_demo'), null);
  assert.equal(readOnlineConfig('https://user:pass@demo.supabase.co', 'sb_publishable_demo'), null);
  assert.equal(readOnlineConfig('https://demo.supabase.co?x=1', 'sb_publishable_demo'), null);
  assert.equal(readOnlineConfig('https://demo.supabase.co', 'sb_secret_demo'), null);
  assert.equal(readOnlineConfig('https://demo.supabase.co', serviceRoleKey()), null);
  assert.equal(readOnlineConfig('https://demo.supabase.co', ''), null);
  assert.equal(readOnlineConfig(undefined, 'sb_publishable_demo'), null);
});

void test('a session keeps its identifier and a stale or absent one is replaced', (): void => {
  const store: Storage = memoryStore();
  const first: string = presenceId(store);
  assert.equal(first.length, newSessionId().length);
  assert.equal(presenceId(store), first);
  assert.equal(presenceId(null).length, first.length);
  const stale: Storage = memoryStore({ [ONLINE.sessionKey]: 'x'.repeat(ONLINE.maxSessionChars + 1) });
  assert.notEqual(presenceId(stale), 'x'.repeat(ONLINE.maxSessionChars + 1));
});

void test('the count comes back as a whole number and anything else is ignored', async (): Promise<void> => {
  const seen: Seen[] = [];
  const config = { url: 'https://demo.supabase.co', key: 'sb_publishable_demo' };
  const api = createOnlineApi(config, recordingFetch(200, '3', seen));
  assert.equal(await api.count(AbortSignal.timeout(1000)), 3);
  const [first] = seen;
  assert.ok(first !== undefined);
  assert.equal(first.url, 'https://demo.supabase.co/rest/v1/rpc/online_now');
  assert.equal(new Headers(first.init.headers).get('apikey'), 'sb_publishable_demo');
  assert.equal(new Headers(first.init.headers).get('Authorization'), 'Bearer sb_publishable_demo');
  const refused: (number | null)[] = await Promise.all(['-1', '1.5', 'true', 'null', 'not json'].map((body: string): Promise<number | null> => createOnlineApi(config, recordingFetch(200, body, [])).count(AbortSignal.timeout(1000))));
  assert.deepEqual(refused, [null, null, null, null, null]);
  const failed = createOnlineApi(config, recordingFetch(500, '3', []));
  assert.equal(await failed.count(AbortSignal.timeout(1000)), null);
});

void test('touch and leave name the session, and leave survives the page hiding', async (): Promise<void> => {
  const seen: Seen[] = [];
  const api = createOnlineApi({ url: 'https://demo.supabase.co', key: 'sb_publishable_demo' }, recordingFetch(200, '', seen));
  assert.equal(await api.touch('session-1', AbortSignal.timeout(1000)), true);
  assert.equal(await api.leave('session-1'), true);
  const [touch, leave] = seen;
  assert.ok(touch !== undefined && leave !== undefined);
  assert.equal(touch.url, 'https://demo.supabase.co/rest/v1/rpc/touch_presence');
  assert.equal(bodyText(touch.init), JSON.stringify({ p_session: 'session-1' }));
  assert.equal(leave.url, 'https://demo.supabase.co/rest/v1/rpc/leave_presence');
  assert.equal(bodyText(leave.init), JSON.stringify({ p_session: 'session-1' }));
  assert.equal(leave.init.keepalive, true);
});
