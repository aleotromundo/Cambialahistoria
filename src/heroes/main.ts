import { loadContent } from '../../sim/content/content.ts';
import type { Content } from '../../sim/content/types.ts';
import type { BoardRow, CharacterProfile, FetchFn, LeaderboardResult, ProfileLookup } from '../backend/api.ts';
import { createLobbyApi } from '../backend/lobby-api.ts';
import { createProfileApi } from '../backend/profile-api.ts';
import type { ProfileApi } from '../backend/profile-api.ts';
import { readServerUrl } from '../backend/server-url.ts';
import type { ServerUrl } from '../backend/server-url.ts';
import { BUILD_SHARE, decodeBuild } from '../hud/build-share.ts';
import type { SharedBuild } from '../hud/build-share.ts';
import { mountSiteHeader } from '../site/header.ts';
import type { MountedSiteHeader } from '../site/header.ts';
import type { SiteAuthState, SiteCharacter } from '../site/site-auth.ts';
import { renderCharacterProfile } from './profile-view.ts';
import { createTreeCanvas } from './tree-canvas.ts';
import type { TreeCanvasHandle } from './tree-canvas.ts';
import { buildTreeGraph, buildUrls, clampAllocated, reachableIds, searchTreeNodes, summarizeAllocatedTree, togglePlannedNode } from './tree-planner.ts';
import type { ToggleOutcome, TreeBuildTotals, TreeGraph, TreeNodeView } from './tree-planner.ts';

const FETCH_FN: FetchFn = (url: string, init: RequestInit): Promise<Response> => fetch(url, init);
const TIMEOUT_MS: number = 8000;

function byId<T extends HTMLElement>(id: string, kind: new () => T): T | null {
  const found: HTMLElement | null = document.getElementById(id);
  return found instanceof kind ? found : null;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string = '', text: string = ''): HTMLElementTagNameMap[K] {
  const node: HTMLElementTagNameMap[K] = document.createElement(tag);
  if (className !== '') node.className = className;
  if (text !== '') node.textContent = text;
  return node;
}

const headerMount: Element | null = document.querySelector('[data-site-header]');
const header: MountedSiteHeader | null = headerMount === null ? null : mountSiteHeader(headerMount);

const content: Content = loadContent();
const graph: TreeGraph = buildTreeGraph(content);
const server: ServerUrl = readServerUrl(import.meta.env.VITE_SERVER_URL);
const profileApi: ProfileApi | null = server.kind === 'ok' ? createProfileApi(content, server.url, FETCH_FN) : null;

const rosterPanel: HTMLElement | null = byId('heroes-roster', HTMLElement);
const ladderStrip: HTMLElement | null = byId('heroes-ladder-strip', HTMLElement);
const searchForm: HTMLFormElement | null = byId('hero-lookup-form', HTMLFormElement);
const searchInput: HTMLInputElement | null = byId('hero-lookup-input', HTMLInputElement);
const statusBanner: HTMLElement | null = byId('heroes-status', HTMLElement);
const profileCard: HTMLElement | null = byId('hero-profile-card', HTMLElement);
const treeStage: HTMLElement | null = byId('tree-canvas-stage', HTMLElement);
const treeSearch: HTMLInputElement | null = byId('tree-search-input', HTMLInputElement);
const treeModeBtn: HTMLButtonElement | null = byId('tree-mode-toggle', HTMLButtonElement);
const treeResetBtn: HTMLButtonElement | null = byId('tree-reset-btn', HTMLButtonElement);
const treeCopyBtn: HTMLButtonElement | null = byId('tree-copy-btn', HTMLButtonElement);
const treePlayLink: HTMLAnchorElement | null = byId('tree-play-link', HTMLAnchorElement);
const treeZoomIn: HTMLButtonElement | null = byId('tree-zoom-in', HTMLButtonElement);
const treeZoomOut: HTMLButtonElement | null = byId('tree-zoom-out', HTMLButtonElement);
const treeFitBtn: HTMLButtonElement | null = byId('tree-fit-btn', HTMLButtonElement);
const treeCountBadge: HTMLElement | null = byId('tree-count-badge', HTMLElement);
const treeInspector: HTMLElement | null = byId('tree-inspector', HTMLElement);
const treeSummary: HTMLElement | null = byId('tree-summary', HTMLElement);
const treeTotalLabel: HTMLElement | null = byId('tree-total-places', HTMLElement);

if (treeTotalLabel !== null) treeTotalLabel.textContent = graph.nodes.length.toLocaleString('en-US');

let activeProfile: CharacterProfile | null = null;
let activeRosterId: string | null = null;
let planning: boolean = false;
let allocated: readonly string[] = [];
let buildHero: string = 'man';
let buildName: string | null = null;
let buildLevel: number = 1;
let buildBar: readonly (string | null)[] = [];
let selectedNode: TreeNodeView | null = null;
let searchMatches: ReadonlySet<string> = new Set<string>();
let noteText: string = '';

const showStatus = (message: string, isError: boolean = false): void => {
  if (statusBanner === null) return;
  statusBanner.textContent = message;
  statusBanner.className = isError ? 'heroes-status error' : 'heroes-status';
  statusBanner.hidden = message === '';
};

const renderInspector = (): void => {
  if (treeInspector === null) return;
  treeInspector.replaceChildren();
  if (selectedNode === null) {
    treeInspector.append(
      el('p', 'tree-inspector-kicker', 'Skill Tree Inspector'),
      el('h3', '', `${graph.nodes.length.toLocaleString('en-US')} Places Across Five Paths`),
      el(
        'p',
        'tree-inspector-desc',
        planning
          ? 'Click any highlighted place to allocate or refund a point. Drag to pan and scroll to zoom.'
          : 'Hover or click any place on the tree to read its stats, keystones, and skill transforms. Toggle Plan Build to experiment.',
      ),
    );
    return;
  }
  const node: TreeNodeView = selectedNode;
  const held: boolean = allocated.includes(node.id);
  const badgeRow: HTMLDivElement = el('div', 'tree-inspector-badges');
  const pathBadge: HTMLSpanElement = el('span', 'tree-badge', node.pathName);
  pathBadge.style.setProperty('--badge-tint', node.pathTint);
  badgeRow.append(pathBadge, el('span', 'tree-badge muted', node.kind));
  if (node.specialty !== null) badgeRow.append(el('span', 'tree-badge spec', node.specialty));
  if (node.weapon !== null) badgeRow.append(el('span', 'tree-badge muted', node.weapon));
  if (held) badgeRow.append(el('span', 'tree-badge held', 'Allocated'));

  treeInspector.append(badgeRow, el('h3', '', node.name));
  const generatedSummary: string = node.bonuses.join(' · ');
  const hasAuthoredDescription: boolean = node.description !== '' && node.description !== generatedSummary;
  if (hasAuthoredDescription) {
    treeInspector.append(el('p', 'tree-inspector-desc', node.description));
  }
  const extraBonuses: readonly string[] = hasAuthoredDescription
    ? node.bonuses.filter((line: string): boolean => line.trim().toLowerCase() !== node.description.trim().toLowerCase())
    : node.bonuses;
  if (extraBonuses.length > 0) {
    const list: HTMLUListElement = el('ul', 'tree-inspector-bonuses');
    for (const line of extraBonuses) list.append(el('li', '', line));
    treeInspector.append(list);
  } else if (!hasAuthoredDescription && node.description !== '') {
    treeInspector.append(el('p', 'tree-inspector-desc', node.description));
  }
  if (noteText !== '') treeInspector.append(el('p', 'tree-inspector-note', noteText));

  if (planning) {
    const action: HTMLButtonElement = el('button', held ? 'heroes-btn quiet' : 'heroes-btn', held ? 'Remove point' : 'Allocate point');
    action.type = 'button';
    action.addEventListener('click', (): void => {
      handleToggle(node);
    });
    treeInspector.append(action);
  }
};

const renderSummary = (): void => {
  if (treeSummary === null) return;
  const totals: TreeBuildTotals = summarizeAllocatedTree(content, allocated);
  if (treeCountBadge !== null) {
    treeCountBadge.textContent = `${totals.points} / ${totals.maxPoints} points`;
  }
  const urls = buildUrls(
    content,
    { name: buildName, hero: buildHero, level: Math.max(buildLevel, totals.points + 1), allocated, bar: buildBar },
    window.location.origin,
  );
  if (treePlayLink !== null) treePlayLink.href = urls.playUrl;

  treeSummary.replaceChildren();
  const top: HTMLDivElement = el('div', 'tree-summary-head');
  top.append(el('h3', '', 'Allocated Tree Summary'), el('span', 'tree-summary-count', `${totals.points} places`));
  treeSummary.append(top);

  if (totals.points === 0) {
    const emptyMsg: string =
      activeProfile !== null && activeProfile.build !== null && activeProfile.build.places > 0 && activeProfile.build.allocated === undefined
        ? `${activeProfile.name} has ${activeProfile.build.places} skill points allocated (node breakdown unlocks after the server update).`
        : 'No skill tree places selected yet. Pick a hero above or enable Plan Build to chart a route.';
    treeSummary.append(el('p', 'hero-muted', emptyMsg));
    return;
  }

  if (totals.keystones.length > 0) {
    const kWrap: HTMLDivElement = el('div', 'tree-summary-block');
    kWrap.append(el('h4', '', 'Keystones'));
    const tags: HTMLDivElement = el('div', 'tree-summary-tags');
    for (const k of totals.keystones) tags.append(el('span', 'tree-tag keystone', k));
    kWrap.append(tags);
    treeSummary.append(kWrap);
  }

  if (totals.unlockedSkills.length > 0) {
    const sWrap: HTMLDivElement = el('div', 'tree-summary-block');
    sWrap.append(el('h4', '', 'Unlocked Skills'));
    const tags: HTMLDivElement = el('div', 'tree-summary-tags');
    for (const s of totals.unlockedSkills) tags.append(el('span', 'tree-tag skill', s));
    sWrap.append(tags);
    treeSummary.append(sWrap);
  }

  if (totals.transforms.length > 0) {
    const tWrap: HTMLDivElement = el('div', 'tree-summary-block');
    tWrap.append(el('h4', '', 'Skill Transforms'));
    const tags: HTMLDivElement = el('div', 'tree-summary-tags');
    for (const tr of totals.transforms) tags.append(el('span', 'tree-tag transform', tr));
    tWrap.append(tags);
    treeSummary.append(tWrap);
  }

  if (totals.stats.length > 0) {
    const grid: HTMLDListElement = el('dl', 'tree-summary-stats');
    for (const stat of totals.stats.slice(0, 18)) {
      const row: HTMLDivElement = el('div', 'tree-summary-stat');
      row.append(el('dt', '', stat.label), el('dd', '', stat.value));
      grid.append(row);
    }
    treeSummary.append(grid);
  }
};

let canvas: TreeCanvasHandle | null = null;

const syncCanvas = (): void => {
  if (canvas === null) return;
  canvas.update({
    allocated: new Set<string>(allocated),
    reachable: reachableIds(content, allocated),
    matches: searchMatches,
    selectedId: selectedNode?.id ?? null,
    planning,
  });
  if (treeModeBtn !== null) {
    treeModeBtn.textContent = planning ? 'Exit Planner' : 'Plan Build';
    treeModeBtn.setAttribute('aria-pressed', String(planning));
  }
  if (treeResetBtn !== null) treeResetBtn.hidden = !planning || allocated.length === 0;
  renderInspector();
  renderSummary();
};

const handleToggle = (node: TreeNodeView): void => {
  const outcome: ToggleOutcome = togglePlannedNode(content, allocated, node.id);
  if (outcome.kind === 'ok') {
    allocated = outcome.allocated;
    noteText = '';
  } else if (outcome.reason === 'max_nodes') {
    noteText = `Shareable builds hold at most ${BUILD_SHARE.maxNodes} places.`;
  } else if (outcome.reason === 'specialty') {
    noteText = 'That specialty is closed by another specialty already chosen.';
  } else if (outcome.reason === 'connect') {
    noteText = 'Select a starting place or a place adjacent to your current route.';
  } else if (outcome.reason === 'root') {
    noteText = 'Remove outer branches before removing a starting place.';
  } else {
    noteText = 'Removing this place would disconnect part of your route.';
  }
  syncCanvas();
};

if (treeStage !== null) {
  canvas = createTreeCanvas({
    host: treeStage,
    graph,
    onSelect: (node: TreeNodeView): void => {
      selectedNode = node;
      noteText = '';
      syncCanvas();
    },
    onToggle: (node: TreeNodeView): void => {
      handleToggle(node);
    },
  });
}

let profileRequestSeq: number = 0;
let autoLoadedAccountId: string | null = null;
let lastRosterAccountId: string | null = null;

const clearOwnedProfile = (): void => {
  if (activeRosterId === null) return;
  profileRequestSeq += 1;
  activeRosterId = null;
  activeProfile = null;
  buildHero = 'man';
  buildName = 'Planned Build';
  buildLevel = 1;
  buildBar = [];
  allocated = [];
  planning = false;
  noteText = '';
  showStatus('');
  if (profileCard !== null) {
    profileCard.hidden = true;
    profileCard.replaceChildren();
  }
  syncCanvas();
};

const showProfileSkeleton = (label: string): void => {
  if (profileCard === null) return;
  profileCard.hidden = false;
  profileCard.classList.add('loading');
  profileCard.replaceChildren();
  const head: HTMLDivElement = el('div', 'hero-skeleton-head');
  head.append(el('div', 'ui-skeleton hero-skel-title'), el('p', 'hero-muted', label));
  const grid: HTMLDivElement = el('div', 'hero-stats-grid');
  for (let i: number = 0; i < 6; i += 1) grid.append(el('div', 'ui-skeleton hero-skel-stat'));
  profileCard.append(head, grid);
};

const applyProfile = (profile: CharacterProfile): void => {
  activeProfile = profile;
  buildHero = profile.hero ?? 'man';
  buildName = profile.name;
  buildLevel = profile.level;
  buildBar = profile.build?.bar ?? [];
  const rawAllocated: readonly string[] = profile.build?.allocated ?? [];
  allocated = clampAllocated(rawAllocated);
  planning = false;
  noteText =
    rawAllocated.length > allocated.length
      ? `Showing the first ${allocated.length} of ${rawAllocated.length} allocated places (the build share limit).`
      : '';
  if (profileCard !== null) {
    profileCard.hidden = false;
    profileCard.classList.remove('loading');
    renderCharacterProfile(profileCard, content, profile);
  }
  syncCanvas();
};

const restoreProfileCard = (): void => {
  if (profileCard === null) return;
  profileCard.classList.remove('loading');
  if (activeProfile !== null) {
    profileCard.hidden = false;
    renderCharacterProfile(profileCard, content, activeProfile);
  } else {
    profileCard.hidden = true;
  }
};

const loadByName = async (name: string): Promise<void> => {
  const trimmed: string = name.trim();
  if (trimmed === '') return;
  if (profileApi === null) {
    showStatus('Live character lookup requires a connected game server. You can still browse and plan on the Skill Tree below.', true);
    return;
  }
  const reqId: number = ++profileRequestSeq;
  showStatus('');
  showProfileSkeleton(`Looking up ${trimmed}...`);
  const result: ProfileLookup = await profileApi.profile(trimmed, AbortSignal.timeout(TIMEOUT_MS));
  if (reqId !== profileRequestSeq) return;
  if (result.kind === 'ok') {
    showStatus('');
    activeRosterId = null;
    applyProfile(result.profile);
    const url: URL = new URL(window.location.href);
    url.searchParams.set('name', result.profile.name);
    url.searchParams.delete(BUILD_SHARE.param);
    window.history.replaceState(null, '', url.toString());
    return;
  }
  restoreProfileCard();
  if (result.kind === 'missing') {
    showStatus(`No character named "${trimmed}" was found on the live server.`, true);
  } else {
    showStatus('Could not reach the character server right now. Try again shortly.', true);
  }
};

const loadOwnedCharacter = async (character: SiteCharacter, token: string): Promise<boolean> => {
  if (profileApi === null) return false;
  const reqId: number = ++profileRequestSeq;
  const prevRosterId: string | null = activeRosterId;
  activeRosterId = character.id;
  showStatus('');
  showProfileSkeleton(`Loading ${character.name}...`);
  let result: ProfileLookup = await profileApi.characterProfile(token, character.id, AbortSignal.timeout(TIMEOUT_MS));
  if (reqId !== profileRequestSeq) return false;
  if (result.kind === 'unsupported' || result.kind === 'missing') {
    result = await profileApi.profile(character.name, AbortSignal.timeout(TIMEOUT_MS));
    if (reqId !== profileRequestSeq) return false;
  }
  if (result.kind === 'ok') {
    showStatus('');
    applyProfile(result.profile);
    return true;
  }
  activeRosterId = prevRosterId;
  restoreProfileCard();
  showStatus(`Could not load ${character.name} right now.`, true);
  return false;
};

const renderRoster = (state: SiteAuthState): void => {
  if (rosterPanel === null) return;
  if (state.probing && !state.signedIn) {
    rosterPanel.replaceChildren();
    const skel: HTMLDivElement = el('div', 'heroes-roster-cards');
    for (let i: number = 0; i < 3; i += 1) skel.append(el('div', 'ui-skeleton hero-roster-skel'));
    rosterPanel.append(skel);
    return;
  }
  rosterPanel.replaceChildren();
  const nextAccountKey: string | null = state.signedIn ? (state.accountId ?? 'signed-in') : null;
  if (lastRosterAccountId !== null && lastRosterAccountId !== nextAccountKey) {
    clearOwnedProfile();
  }
  lastRosterAccountId = nextAccountKey;
  if (!state.signedIn) {
    autoLoadedAccountId = null;
    clearOwnedProfile();
    const prompt: HTMLDivElement = el('div', 'heroes-roster-guest');
    prompt.append(el('p', '', 'Sign in to view all of your characters, equipped gear, and Skill Trees outside the game.'));
    if (state.status !== 'offline') {
      const btn: HTMLButtonElement = el('button', 'heroes-btn', 'Sign in to view my heroes');
      btn.type = 'button';
      btn.addEventListener('click', (): void => header?.openSignIn());
      prompt.append(btn);
    }
    rosterPanel.append(prompt);
    return;
  }
  if (state.characters.length === 0) {
    const empty: HTMLDivElement = el('div', 'heroes-roster-guest');
    empty.append(
      el('p', '', `Signed in as ${state.displayName}. You have no cloud heroes saved yet.`),
      el('a', 'heroes-btn', 'Create your first hero in Play'),
    );
    const link: Element | null = empty.querySelector('a');
    if (link instanceof HTMLAnchorElement) link.href = '/play/';
    rosterPanel.append(empty);
    return;
  }
  const list: HTMLDivElement = el('div', 'heroes-roster-cards');
  for (const character of state.characters) {
    const btn: HTMLButtonElement = el('button', character.id === activeRosterId ? 'hero-roster-card active' : 'hero-roster-card');
    btn.type = 'button';
    const heroLabel: string = character.hero === 'woman' ? 'Mage' : 'Wayfarer';
    btn.append(
      el('strong', '', character.name),
      el('span', '', `Lv ${character.level} ${heroLabel}${character.furthest !== '' ? ` · ${character.furthest}` : ''}`),
    );
    btn.addEventListener('click', (): void => {
      const currentToken: string | null = header?.auth.snapshot().token ?? null;
      if (currentToken !== null) {
        void (async (): Promise<void> => {
          const loaded: boolean = await loadOwnedCharacter(character, currentToken);
          if (loaded) renderRoster(header?.auth.snapshot() ?? state);
        })();
      }
    });
    list.append(btn);
  }
  rosterPanel.append(list);

  const incoming: URLSearchParams = new URLSearchParams(window.location.search);
  const accountKey: string = state.accountId ?? 'signed-in';
  if (
    activeProfile === null &&
    autoLoadedAccountId !== accountKey &&
    !incoming.has('name') &&
    !incoming.has(BUILD_SHARE.param) &&
    state.token !== null
  ) {
    autoLoadedAccountId = accountKey;
    const first: SiteCharacter | undefined = state.characters[0];
    if (first !== undefined) {
      const token: string = state.token;
      void (async (): Promise<void> => {
        const loaded: boolean = await loadOwnedCharacter(first, token);
        if (loaded) renderRoster(header?.auth.snapshot() ?? state);
      })();
    }
  }
};

if (searchForm !== null && searchInput !== null) {
  searchForm.addEventListener('submit', (event: SubmitEvent): void => {
    event.preventDefault();
    void loadByName(searchInput.value);
  });
}

if (treeModeBtn !== null) {
  treeModeBtn.addEventListener('click', (): void => {
    planning = !planning;
    noteText = '';
    syncCanvas();
  });
}

if (treeResetBtn !== null) {
  treeResetBtn.addEventListener('click', (): void => {
    allocated = [];
    noteText = '';
    syncCanvas();
  });
}

if (treeCopyBtn !== null) {
  treeCopyBtn.addEventListener('click', (): void => {
    const urls = buildUrls(
      content,
      { name: buildName, hero: buildHero, level: Math.max(buildLevel, allocated.length + 1), allocated, bar: buildBar },
      window.location.origin,
    );
    void (async (): Promise<void> => {
      try {
        await navigator.clipboard.writeText(urls.webUrl);
        treeCopyBtn.textContent = 'Link copied';
        window.setTimeout((): void => {
          treeCopyBtn.textContent = 'Copy Build Link';
        }, 1800);
      } catch {
        return;
      }
    })();
  });
}

if (treeZoomIn !== null) treeZoomIn.addEventListener('click', (): void => canvas?.zoomBy(1.35));
if (treeZoomOut !== null) treeZoomOut.addEventListener('click', (): void => canvas?.zoomBy(1 / 1.35));
if (treeFitBtn !== null) treeFitBtn.addEventListener('click', (): void => canvas?.fit());

if (treeSearch !== null) {
  treeSearch.addEventListener('input', (): void => {
    searchMatches = searchTreeNodes(graph, treeSearch.value);
    if (searchMatches.size === 1) {
      const only: string | undefined = [...searchMatches][0];
      if (only !== undefined) {
        selectedNode = graph.byId.get(only) ?? selectedNode;
        canvas?.focusNode(only);
      }
    }
    syncCanvas();
  });
}

const loadLadderQuickPicks = async (): Promise<void> => {
  if (server.kind !== 'ok' || ladderStrip === null) {
    if (ladderStrip !== null) {
      ladderStrip.replaceChildren(el('span', 'heroes-ladder-label', 'Top Ladder:'), el('span', 'hero-muted', 'Connect to live server to browse ladder heroes.'));
    }
    return;
  }
  const lobby = createLobbyApi(server.url, FETCH_FN);
  const result: LeaderboardResult = await lobby.leaderboard(null, AbortSignal.timeout(TIMEOUT_MS));
  if (result.kind !== 'ok' || result.board.top.length === 0) {
    ladderStrip.replaceChildren(el('span', 'heroes-ladder-label', 'Top Ladder:'), el('span', 'hero-muted', 'Enter any hero name above to inspect their build.'));
    return;
  }
  ladderStrip.replaceChildren();
  ladderStrip.append(el('span', 'heroes-ladder-label', 'Top Ladder:'));
  result.board.top.slice(0, 8).forEach((entry: BoardRow): void => {
    const btn: HTMLButtonElement = el('button', 'heroes-ladder-chip', `#${entry.rank} ${entry.name} (Lv ${entry.level})`);
    btn.type = 'button';
    btn.addEventListener('click', (): void => {
      if (searchInput !== null) searchInput.value = entry.name;
      void loadByName(entry.name);
    });
    ladderStrip.append(btn);
  });
};

const params: URLSearchParams = new URLSearchParams(window.location.search);
const initialBuildRaw: string | null = params.get(BUILD_SHARE.param);
const initialName: string | null = params.get('name');

if (initialBuildRaw !== null) {
  const decoded: SharedBuild | null = decodeBuild(content, initialBuildRaw);
  if (decoded !== null) {
    buildHero = decoded.hero;
    buildName = decoded.name;
    buildLevel = decoded.level;
    buildBar = decoded.bar;
    allocated = decoded.allocated;
    planning = true;
    showStatus(`Loaded shared build${decoded.name !== null ? ` "${decoded.name}"` : ''} (${decoded.allocated.length} places).`);
  } else {
    showStatus('That shared build link could not be decoded.', true);
  }
} else if (initialName !== null && initialName.trim() !== '') {
  if (searchInput !== null) searchInput.value = initialName.trim();
  void loadByName(initialName.trim());
}

if (header !== null) {
  renderRoster(header.auth.snapshot());
  header.auth.subscribe(renderRoster);
}

void loadLadderQuickPicks();
syncCanvas();
