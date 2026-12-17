import { readServerUrl } from '../backend/server-url.ts';
import type { ServerUrl } from '../backend/server-url.ts';
import type { BoardRow, Leaderboard, LeaderboardResult } from '../backend/api.ts';
import { createLobbyApi } from '../backend/lobby-api.ts';
import { wireLeave } from './leave.ts';
import { mountClips } from './clips.ts';
import { mountHero } from './hero.ts';
import { mountStormCanvas } from './storm-canvas.ts';
import { mountReveals } from './reveal.ts';
import { mountFaqAccordion } from './faq.ts';
import { createOnlineApi, readOnlineConfig } from '../presence/online.ts';
import type { OnlineApi, OnlineConfig } from '../presence/online.ts';
import type { LobbyApi } from '../backend/lobby-api.ts';

const LIVE: { readonly refreshMs: number; readonly rows: number; readonly timeoutMs: number } = { refreshMs: 30_000, rows: 10, timeoutMs: 4000 };

function element<T extends HTMLElement>(id: string, kind: new () => T): T | null {
  const found: HTMLElement | null = document.getElementById(id);
  return found instanceof kind ? found : null;
}

function row(entry: BoardRow): HTMLLIElement {
  const item: HTMLLIElement = document.createElement('li');
  const rank: HTMLSpanElement = document.createElement('span');
  rank.className = 'live-rank';
  rank.textContent = String(entry.rank);
  const name: HTMLSpanElement = document.createElement('span');
  name.className = entry.online ? 'live-name on' : 'live-name';
  name.textContent = entry.name;
  const level: HTMLSpanElement = document.createElement('span');
  level.className = 'live-level';
  level.textContent = `Level ${entry.level}`;
  item.append(rank, name, level);
  return item;
}

function showNow(count: number): void {
  const now: HTMLElement | null = element('live-now', HTMLElement);
  const nowCount: HTMLElement | null = element('live-now-count', HTMLElement);
  if (now === null || nowCount === null) return;
  nowCount.textContent = String(count);
  now.classList.toggle('is-online', count > 0);
  now.classList.add('ready');
}

function show(panel: HTMLElement, ladder: Leaderboard): void {
  const online: HTMLElement | null = element('live-online', HTMLElement);
  const list: HTMLOListElement | null = element('live-top', HTMLOListElement);
  const empty: HTMLElement | null = element('live-empty', HTMLElement);
  if (online === null || list === null || empty === null) return;
  online.textContent = String(ladder.online);
  showNow(ladder.online);
  list.replaceChildren(...ladder.top.slice(0, LIVE.rows).map(row));
  empty.hidden = ladder.top.length > 0;
  panel.classList.add('ready');
}

function watch(panel: HTMLElement, serverUrl: string): void {
  const api: LobbyApi = createLobbyApi(serverUrl, (url: string, init: RequestInit): Promise<Response> => fetch(url, init));
  const refresh = async (): Promise<void> => {
    if (document.hidden) return;
    const result: LeaderboardResult = await api.leaderboard(null, AbortSignal.timeout(LIVE.timeoutMs));
    if (result.kind === 'ok') show(panel, result.board);
  };
  void refresh();
  window.setInterval((): void => void refresh(), LIVE.refreshMs);
  document.addEventListener('visibilitychange', (): void => void refresh());
}

function watchOnline(config: OnlineConfig): void {
  const api: OnlineApi = createOnlineApi(config, (url: string, init: RequestInit): Promise<Response> => fetch(url, init));
  const refresh = async (): Promise<void> => {
    if (document.hidden) return;
    const count: number | null = await api.count(AbortSignal.timeout(LIVE.timeoutMs));
    if (count !== null) showNow(count);
  };
  void refresh();
  window.setInterval((): void => void refresh(), LIVE.refreshMs);
  document.addEventListener('visibilitychange', (): void => void refresh());
}

const server: ServerUrl = readServerUrl(import.meta.env.VITE_SERVER_URL);
const panel: HTMLElement | null = element('live', HTMLElement);
showNow(0);
if (server.kind === 'ok' && panel !== null) watch(panel, server.url);
else {
  const online: OnlineConfig | null = readOnlineConfig(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);
  if (online !== null) watchOnline(online);
}
wireLeave();

const heroRoot: HTMLElement | null = element('top', HTMLElement);
const heroCanvas: HTMLCanvasElement | null = element('hero-canvas', HTMLCanvasElement);
if (heroRoot !== null && heroCanvas !== null) mountStormCanvas(heroCanvas, heroRoot);

const stage: HTMLElement | null = element('hero-stage', HTMLElement);
if (stage !== null) mountHero(stage, [...document.querySelectorAll<HTMLButtonElement>('button[data-pick]')]);
mountClips(document);
mountReveals(document);
mountFaqAccordion(document);

const COPY: { readonly shownMs: number } = { shownMs: 1800 };

function wireCopy(button: HTMLButtonElement): void {
  const link: string = button.dataset['copy'] ?? '';
  if (link === '') return;
  let reset: number = 0;
  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(link);
    button.classList.add('copied');
    window.clearTimeout(reset);
    reset = window.setTimeout((): void => button.classList.remove('copied'), COPY.shownMs);
  };
  button.addEventListener('click', (): void => {
    copy().catch((): void => undefined);
  });
}

for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-copy]')) wireCopy(button);
