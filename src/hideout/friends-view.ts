import type { OneOpen } from '../hud/one-open.ts';
import type { FriendRow, FriendsState } from './friends.ts';
import { friendRows, friendsSummary } from './friends.ts';
import { key, t } from '../../sim/text/translate.ts';

export const FRIENDS_VIEW = { title: key('Friends'), empty: key('No friends yet. Click a name in chat to add one.'), leaveMs: 600 } as const;

export interface FriendsViewOptions {
  readonly slot: HTMLElement;
  readonly panels: OneOpen;
  message(name: string): void;
  accept(name: string): void;
  remove(name: string): void;
  teleport?(name: string): void;
  canTeleport?(): boolean;
  zoneName?(zone: string): string | null;
}

export interface FriendsView {
  render(state: FriendsState): void;
}

interface Shown {
  row: FriendRow;
  readonly element: HTMLLIElement;
  readonly place: HTMLSpanElement | null;
  readonly teleport: HTMLButtonElement | null;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: HTMLElement): HTMLElementTagNameMap[K] {
  const made: HTMLElementTagNameMap[K] = document.createElement(tag);
  made.className = className;
  parent.append(made);
  return made;
}

function fadeOut(element: HTMLElement, className: string): void {
  element.classList.add(className);
  window.setTimeout((): void => element.remove(), FRIENDS_VIEW.leaveMs);
}

export function createFriendsView(options: FriendsViewOptions): FriendsView {
  const box: HTMLDivElement = make('div', 'friends', options.slot);
  const inner: HTMLDivElement = make('div', 'friends-inner', box);
  const header: HTMLButtonElement = make('button', 'friends-header', inner);
  header.type = 'button';
  make('span', 'friends-title', header).textContent = t(FRIENDS_VIEW.title);
  const badge: HTMLSpanElement = make('span', 'friends-badge', header);
  const summary: HTMLSpanElement = make('span', 'friends-summary', header);
  const body: HTMLDivElement = make('div', 'friends-body', inner);
  const bodyInner: HTMLDivElement = make('div', 'friends-body-inner', body);
  const list: HTMLUListElement = make('ul', 'friends-list', bodyInner);
  const empty: HTMLDivElement = make('div', 'friends-empty', bodyInner);
  make('span', 'friends-empty-text', empty).textContent = t(FRIENDS_VIEW.empty);
  const shown: Map<string, Shown> = new Map<string, Shown>();
  let said: string = '';

  const collapse = (): void => {
    box.classList.remove('expanded');
    options.panels.closed(collapse);
  };

  header.addEventListener('click', (): void => {
    if (box.classList.contains('expanded')) {
      collapse();
      return;
    }
    box.classList.add('expanded');
    options.panels.opened(collapse);
  });

  const action = (parent: HTMLElement, label: string, run: () => void): void => {
    const button: HTMLButtonElement = make('button', 'friends-action', parent);
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', (): void => {
      button.disabled = true;
      run();
    });
  };

  const message = (parent: HTMLElement, name: string): void => {
    const button: HTMLButtonElement = make('button', 'friends-action', parent);
    button.type = 'button';
    button.textContent = t('Message');
    button.addEventListener('click', (): void => {
      collapse();
      options.message(name);
    });
  };

  const placeLabel = (row: FriendRow): string => {
    if (!row.online) return t('Offline');
    if (row.here) return t('Hideout');
    if (row.zone !== null) return options.zoneName?.(row.zone) ?? t('Online');
    return t('Online');
  };

  const rowFor = (row: FriendRow): Shown => {
    const element: HTMLLIElement = document.createElement('li');
    element.className = `friends-row ${row.kind}`;
    const line: HTMLDivElement = make('div', 'friends-row-inner', element);
    make('span', 'friends-dot', line);
    if (row.kind === 'friend') {
      const identity: HTMLDivElement = make('div', 'friends-identity', line);
      make('span', 'friends-name', identity).textContent = row.name;
      const place: HTMLSpanElement = make('span', 'friends-place', identity);
      const actions: HTMLDivElement = make('div', 'friends-actions', line);
      let tp: HTMLButtonElement | null = null;
      if (options.teleport !== undefined) {
        const button: HTMLButtonElement = make('button', 'friends-action tp', actions);
        button.type = 'button';
        button.textContent = t('Teleport');
        button.addEventListener('click', (): void => {
          collapse();
          options.teleport?.(row.name);
        });
        tp = button;
      }
      message(actions, row.name);
      return { row, element, place, teleport: tp };
    }
    make('span', 'friends-name', line).textContent = row.name;
    switch (row.kind) {
      case 'incoming':
        make('span', 'friends-note', line).textContent = t('asks to be friends');
        action(line, t('Accept'), (): void => options.accept(row.name));
        action(line, t('Decline'), (): void => options.remove(row.name));
        break;
      case 'outgoing':
        make('span', 'friends-note', line).textContent = t('request sent');
        action(line, t('Cancel'), (): void => options.remove(row.name));
        break;
    }
    return { row, element, place: null, teleport: null };
  };

  const tell = (text: string): void => {
    if (text === said) return;
    said = text;
    for (const old of summary.querySelectorAll('.friends-count:not(.leaving)')) if (old instanceof HTMLElement) fadeOut(old, 'leaving');
    if (text !== '') make('span', 'friends-count', summary).textContent = text;
  };

  return {
    render(state: FriendsState): void {
      box.classList.toggle('shown', state.available && state.list !== null);
      const incomingCount: number = state.list?.incoming.length ?? 0;
      badge.textContent = incomingCount > 9 ? '9+' : String(incomingCount);
      badge.classList.toggle('shown', incomingCount > 0);
      header.classList.toggle('has-incoming', incomingCount > 0);
      tell(friendsSummary(state.list));
      const rows: readonly FriendRow[] = friendRows(state.list);
      empty.classList.toggle('shown', state.list !== null && rows.length === 0);
      const keys: ReadonlySet<string> = new Set<string>(rows.map((row: FriendRow): string => row.key));
      for (const [rowKey, old] of shown) {
        if (keys.has(rowKey)) continue;
        shown.delete(rowKey);
        fadeOut(old.element, 'leaving');
      }
      let before: HTMLLIElement | null = null;
      const canTp: boolean = options.canTeleport?.() === true;
      for (const row of rows.toReversed()) {
        const known: Shown | undefined = shown.get(row.key);
        const entry: Shown = known ?? rowFor(row);
        if (known === undefined) {
          shown.set(row.key, entry);
          list.insertBefore(entry.element, before);
        } else {
          entry.row = row;
          if (entry.element.nextSibling !== before) list.insertBefore(entry.element, before);
        }
        entry.element.classList.toggle('here', row.here);
        entry.element.classList.toggle('online', row.online);
        if (entry.place !== null) entry.place.textContent = placeLabel(row);
        if (entry.teleport !== null) entry.teleport.hidden = !(row.online && canTp);
        before = entry.element;
      }
    },
  };
}
