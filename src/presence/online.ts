import type { FetchFn } from '../backend/api.ts';

export const ONLINE = {
  refreshMs: 30_000,
  beatMs: 20_000,
  timeoutMs: 4_000,
  sessionKey: 'the-lost-storm.presence',
  maxSessionChars: 64,
  maxKeyChars: 4096,
  rpc: { count: 'online_now', touch: 'touch_presence', leave: 'leave_presence' },
} as const;

export interface OnlineConfig {
  readonly url: string;
  readonly key: string;
}

export interface OnlineApi {
  count(signal: AbortSignal): Promise<number | null>;
  touch(session: string, signal: AbortSignal): Promise<boolean>;
  leave(session: string): Promise<boolean>;
}

export interface Presence {
  stop(): void;
}

interface RpcAnswer {
  readonly ok: boolean;
  readonly value: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function jwtRole(key: string): string | null {
  const parts: string[] = key.split('.');
  if (parts.length !== 3) return null;
  const middle: string | undefined = parts[1];
  if (middle === undefined || middle === '') return null;
  try {
    const base64: string = middle.replace(/-/g, '+').replace(/_/g, '/');
    const padded: string = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const payload: unknown = JSON.parse(atob(padded));
    return isRecord(payload) && typeof payload['role'] === 'string' ? payload['role'] : null;
  } catch {
    return null;
  }
}

function secretKey(key: string): boolean {
  const lower: string = key.toLowerCase();
  return lower.startsWith('sb_secret_') || lower.includes('service_role') || jwtRole(key) === 'service_role';
}

export function readOnlineConfig(rawUrl: string | undefined, rawKey: string | undefined): OnlineConfig | null {
  const key: string = rawKey?.trim() ?? '';
  if (key === '' || key.length > ONLINE.maxKeyChars || secretKey(key)) return null;
  const text: string = rawUrl?.trim() ?? '';
  if (text === '') return null;
  try {
    const url: URL = new URL(text);
    if (url.protocol !== 'https:') return null;
    if (url.username !== '' || url.password !== '') return null;
    if (url.search !== '' || url.hash !== '') return null;
    return { url: `${url.origin}${url.pathname.replace(/\/+$/, '')}`, key };
  } catch {
    return null;
  }
}

function readCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

async function rpc(
  fetchFn: FetchFn,
  config: OnlineConfig,
  name: string,
  body: Record<string, unknown>,
  signal: AbortSignal | null,
  keepalive: boolean,
): Promise<RpcAnswer> {
  const headers: Record<string, string> = {
    apikey: config.key,
    Authorization: `Bearer ${config.key}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const init: RequestInit = { method: 'POST', headers, body: JSON.stringify(body), keepalive };
  if (signal !== null) init.signal = signal;
  try {
    const response: Response = await fetchFn(`${config.url}/rest/v1/rpc/${name}`, init);
    if (!response.ok) return { ok: false, value: null };
    const text: string = await response.text();
    if (text.trim() === '') return { ok: true, value: null };
    const value: unknown = JSON.parse(text);
    return { ok: true, value };
  } catch {
    return { ok: false, value: null };
  }
}

export function createOnlineApi(config: OnlineConfig, fetchFn: FetchFn): OnlineApi {
  return {
    async count(signal: AbortSignal): Promise<number | null> {
      const answer: RpcAnswer = await rpc(fetchFn, config, ONLINE.rpc.count, {}, signal, false);
      return answer.ok ? readCount(answer.value) : null;
    },
    async touch(session: string, signal: AbortSignal): Promise<boolean> {
      const answer: RpcAnswer = await rpc(fetchFn, config, ONLINE.rpc.touch, { p_session: session }, signal, false);
      return answer.ok;
    },
    async leave(session: string): Promise<boolean> {
      const answer: RpcAnswer = await rpc(fetchFn, config, ONLINE.rpc.leave, { p_session: session }, null, true);
      return answer.ok;
    },
  };
}

export function newSessionId(): string {
  const source: Crypto = globalThis.crypto;
  if (typeof source.randomUUID === 'function') return source.randomUUID();
  const bytes: Uint8Array<ArrayBuffer> = new Uint8Array(16);
  if (typeof source.getRandomValues === 'function') source.getRandomValues(bytes);
  else for (let index: number = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (byte: number): string => byte.toString(16).padStart(2, '0')).join('');
}

export function presenceId(store: Storage | null): string {
  const fresh: string = newSessionId();
  if (store === null) return fresh;
  try {
    const kept: string | null = store.getItem(ONLINE.sessionKey);
    if (kept !== null && kept !== '' && kept.length <= ONLINE.maxSessionChars) return kept;
    store.setItem(ONLINE.sessionKey, fresh);
  } catch {
    return fresh;
  }
  return fresh;
}

export function browserPresenceStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function startPresence(api: OnlineApi, session: string): Presence {
  let stopped: boolean = false;
  const beat = (): void => {
    if (stopped) return;
    void api.touch(session, AbortSignal.timeout(ONLINE.timeoutMs));
  };
  const leave = (): void => {
    void api.leave(session);
  };
  const resume = (): void => {
    if (document.visibilityState === 'visible') beat();
  };
  beat();
  const timer: number = window.setInterval(beat, ONLINE.beatMs);
  window.addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', resume);
  return {
    stop(): void {
      if (stopped) return;
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', resume);
      leave();
    },
  };
}
