import { isFields } from '../../sim/content/read.ts';
import type { Fields } from '../../sim/content/read.ts';
import { parseSupporterTier } from '../backend/api.ts';
import type { AccountKind, SupporterTier } from '../backend/api.ts';
import type { KeyValueStore } from '../backend/backend.ts';
import type { SiteCharacter } from './site-auth.ts';

export const SITE_AUTH_CACHE_KEY: string = 'tls_site_auth_cache_v1';
const CACHE_VERSION: number = 1;
const MAX_CACHED_CHARACTERS: number = 12;

export interface CachedSiteAuth {
  readonly version: 1;
  readonly serverUrl: string;
  readonly accountId: string;
  readonly kind: AccountKind;
  readonly displayName: string;
  readonly username: string | null;
  readonly supporterTier: SupporterTier | null;
  readonly pixelSeed: string;
  readonly characters: readonly SiteCharacter[];
}

function str(source: Fields, key: string): string | null {
  const value: unknown = source[key];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function readKind(value: unknown): AccountKind | null {
  if (value === 'google' || value === 'email') return value;
  return null;
}

function readCachedCharacters(raw: unknown): readonly SiteCharacter[] {
  if (!Array.isArray(raw)) return [];
  const list: SiteCharacter[] = [];
  for (const item of raw) {
    if (list.length >= MAX_CACHED_CHARACTERS || !isFields(item)) continue;
    const id: string | null = str(item, 'id');
    const name: string | null = str(item, 'name');
    const level: unknown = item['level'];
    if (id === null || name === null || typeof level !== 'number' || !Number.isSafeInteger(level) || level < 1) continue;
    list.push({
      id,
      name,
      hero: str(item, 'hero'),
      level,
      furthest: str(item, 'furthest') ?? '',
    });
  }
  return list;
}

export function parseSiteAuthCache(raw: string | null, expectedServerUrl: string, expectedAccountId: string): CachedSiteAuth | null {
  if (raw === null || raw === '') return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isFields(parsed) || parsed['version'] !== CACHE_VERSION) return null;
  const serverUrl: string | null = str(parsed, 'serverUrl');
  const accountId: string | null = str(parsed, 'accountId');
  const kind: AccountKind | null = readKind(parsed['kind']);
  const displayName: string | null = str(parsed, 'displayName');
  const pixelSeed: string | null = str(parsed, 'pixelSeed');
  if (serverUrl !== expectedServerUrl || accountId !== expectedAccountId || kind === null || displayName === null || pixelSeed === null) {
    return null;
  }
  return {
    version: 1,
    serverUrl,
    accountId,
    kind,
    displayName,
    username: str(parsed, 'username'),
    supporterTier: parseSupporterTier(parsed['supporterTier']),
    pixelSeed,
    characters: readCachedCharacters(parsed['characters']),
  };
}

export function readSiteAuthCache(store: KeyValueStore, serverUrl: string, accountId: string): CachedSiteAuth | null {
  return parseSiteAuthCache(store.read(SITE_AUTH_CACHE_KEY), serverUrl, accountId);
}

export function writeSiteAuthCache(store: KeyValueStore, entry: Omit<CachedSiteAuth, 'version'>): void {
  const payload: CachedSiteAuth = {
    version: 1,
    serverUrl: entry.serverUrl,
    accountId: entry.accountId,
    kind: entry.kind,
    displayName: entry.displayName,
    username: entry.username,
    supporterTier: entry.supporterTier,
    pixelSeed: entry.pixelSeed,
    characters: entry.characters.slice(0, MAX_CACHED_CHARACTERS),
  };
  store.write(SITE_AUTH_CACHE_KEY, JSON.stringify(payload));
}

export function clearSiteAuthCache(store: KeyValueStore): void {
  store.remove(SITE_AUTH_CACHE_KEY);
}
