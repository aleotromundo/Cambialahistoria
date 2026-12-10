import { browserPresenceStore, createOnlineApi, presenceId, readOnlineConfig, startPresence } from './online.ts';
import type { Presence } from './online.ts';

export function startBrowserPresence(rawUrl: string | undefined, rawKey: string | undefined): Presence | null {
  const config = readOnlineConfig(rawUrl, rawKey);
  if (config === null) return null;
  return startPresence(createOnlineApi(config, (url: string, init: RequestInit): Promise<Response> => fetch(url, init)), presenceId(browserPresenceStore()));
}
