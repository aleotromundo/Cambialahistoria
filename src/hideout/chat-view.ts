import type { ChatLine } from '../backend/live-protocol.ts';
import { LIVE_LIMITS } from '../backend/live-protocol.ts';
import type { TradeItem } from '../player-trade/trade-protocol.ts';
import type { ChatEntry, ChatState } from './chat.ts';
import { CHAT_WORDS, dayDivider, destination, isResidentName, readers } from './chat.ts';
import type { FoldEvent, FoldState } from './chat-fold.ts';
import { CHAT_DOCK } from './chat-dock.ts';
import { chipText, FOLDED, foldStep, freshLines, freshWhispers, unreadLabel } from './chat-fold.ts';
import { CHAT_KEYS, takesEnter } from './chat-keys.ts';
import type { Mutes } from './mute.ts';
import { draftWithSpoken } from './push-to-talk.ts';
import { key, t } from '../../sim/text/translate.ts';

export const CHAT_VIEW = {
  placeholder: key('Press Enter to talk'),
  typingPlaceholder: key('Type a message, or /dm name'),
  namePlaceholder: key('Your name'),
  nameChars: 32,
  closeKey: 'Escape',
  swapMs: 320,
  addressed: '→',
  systemMark: '✦',
  stays: '.player-menu',
  chipLabel: key('Open chat'),
  foldLabel: key('Fold chat'),
} as const;

const CHIP_ICON: string = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 5.5h15a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8.2L7 20v-3.5H4.5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Z"/></svg>';
const FOLD_ICON: string = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>';

export interface Submitted {
  readonly clear: boolean;
  readonly keepOpen: boolean;
}

export interface ChatItemHooks {
  readonly label: (item: TradeItem) => { readonly name: string; readonly color: string };
  readonly show: (item: TradeItem, x: number, y: number) => void;
  readonly move: (x: number, y: number) => void;
  readonly hide: () => void;
}

export interface ChatViewOptions {
  readonly root: HTMLElement;
  readonly events: Window;
  readonly mutes: Mutes;
  readonly items?: ChatItemHooks;
  submit(text: string): Submitted;
  canFocus(): boolean;
  rename(name: string): void;
  pick(name: string, line: ChatLine | null, anchor: HTMLElement): void;
  general(): void;
  party(): void;
}

export interface ChatView {
  readonly partiesSlot: HTMLElement;
  readonly friendsSlot: HTMLElement;
  readonly talkSlot: HTMLElement;
  show(open: boolean): void;
  render(state: ChatState, backlog?: boolean): void;
  focus(): void;
  draft(text: string): void;
  insert(token: string, replace?: string | null): void;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: HTMLElement | null = null): HTMLElementTagNameMap[K] {
  const made: HTMLElementTagNameMap[K] = document.createElement(tag);
  made.className = className;
  parent?.append(made);
  return made;
}

function typingIn(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable);
}

function onControl(target: EventTarget | null): boolean {
  return target instanceof HTMLButtonElement || target instanceof HTMLAnchorElement;
}

export function isSystemEntry(entry: ChatEntry): boolean {
  return entry.kind === 'line' && entry.line.system === true;
}

export function isMutedEntry(entry: ChatEntry, muted: (name: string) => boolean): boolean {
  if (isSystemEntry(entry)) return false;
  return (entry.kind === 'line' || entry.kind === 'party') && !entry.own && muted(entry.line.name);
}

export function swapText(holder: HTMLElement, text: string): void {
  const current: Element | null = holder.querySelector('.swap:not(.leaving)');
  if (current?.textContent === text) return;
  if (current instanceof HTMLElement) {
    current.classList.add('leaving');
    window.setTimeout((): void => current.remove(), CHAT_VIEW.swapMs);
  }
  make('span', 'swap', holder).textContent = text;
}

interface Row {
  readonly entry: ChatEntry;
  readonly element: HTMLLIElement;
  readonly divider: HTMLLIElement | null;
}

export function createChatView(options: ChatViewOptions): ChatView {
  const panel: HTMLDivElement = make('div', 'hideout-chat', options.root);
  const head: HTMLDivElement = make('div', 'chat-head', panel);
  const channels: HTMLDivElement = make('div', 'chat-channels', head);
  const general: HTMLButtonElement = make('button', 'chat-channel chat-general active', channels);
  general.type = 'button';
  general.textContent = t(CHAT_WORDS.general);
  general.setAttribute('aria-label', t('Back to General'));
  const partyTab: HTMLDivElement = make('div', 'chat-channel-slot', channels);
  const partyButton: HTMLButtonElement = make('button', 'chat-channel chat-party-tab', partyTab);
  partyButton.type = 'button';
  partyButton.textContent = t(CHAT_WORDS.party);
  partyButton.setAttribute('aria-label', t('Speak to your party'));
  const whisperTab: HTMLDivElement = make('div', 'chat-channel-slot', channels);
  const whisperName: HTMLSpanElement = make('span', 'chat-channel chat-whisper-tab', whisperTab);
  const partiesSlot: HTMLDivElement = make('div', 'chat-slot', head);
  const friendsSlot: HTMLDivElement = make('div', 'chat-slot', head);
  const foldButton: HTMLButtonElement = make('button', 'chat-fold', head);
  foldButton.type = 'button';
  foldButton.setAttribute('aria-label', t(CHAT_VIEW.foldLabel));
  foldButton.innerHTML = FOLD_ICON;
  const readerLine: HTMLDivElement = make('div', 'chat-readers', panel);
  const scroller: HTMLDivElement = make('div', 'chat-scroll', panel);
  const list: HTMLOListElement = make('ol', 'chat-lines', scroller);
  const inputRow: HTMLDivElement = make('div', 'chat-input', panel);
  const to: HTMLSpanElement = make('span', 'chat-to', inputRow);
  const field: HTMLInputElement = make('input', 'chat-field', inputRow);
  field.type = 'text';
  field.maxLength = LIVE_LIMITS.sayChars + LIVE_LIMITS.nameChars + 8;
  field.placeholder = t(CHAT_VIEW.placeholder);
  field.autocomplete = 'off';
  field.spellcheck = false;
  const talkSlot: HTMLSpanElement = make('span', 'chat-talk-slot', inputRow);
  const chip: HTMLButtonElement = make('button', 'chat-chip', panel);
  chip.type = 'button';
  chip.setAttribute('aria-label', t(CHAT_VIEW.chipLabel));
  make('span', 'chat-chip-icon', chip).innerHTML = CHIP_ICON;
  const chipLine: HTMLSpanElement = make('span', 'chat-chip-line', chip);
  const chipCount: HTMLSpanElement = make('span', 'chat-chip-count', chip);
  const chipNumber: HTMLSpanElement = make('span', 'chat-chip-number', chipCount);
  let folded: FoldState = FOLDED;
  let unreadWhispers: number = 0;
  let pinnedItem: HTMLButtonElement | null = null;
  let typedBeforeSpeech: string | null = null;
  const rows: Map<string, Row> = new Map<string, Row>();
  const residents: Set<string> = new Set<string>();
  let open: boolean = false;
  let lastSaid: string | null = null;
  swapText(to, destination({ kind: 'general' }));
  swapText(readerLine, t('Everyone online reads this.'));
  swapText(chipLine, chipText([], (): boolean => false));

  const muted = (name: string): boolean => options.mutes.has(name);
  const docked = (): boolean => panel.closest(`.${CHAT_DOCK.className}`) !== null;

  const giveBack = (): void => {
    field.blur();
  };

  const foldTo = (event: FoldEvent): void => {
    const next: FoldState = foldStep(folded, event);
    if (event.kind === 'unfold' || event.kind === 'fold') {
      unreadWhispers = 0;
      chip.classList.remove('has-whisper');
    }
    if (next === folded) return;
    const closing: boolean = folded.unfolded && !next.unfolded;
    folded = next;
    panel.classList.toggle('unfolded', next.unfolded);
    chipCount.classList.toggle('shown', next.unread > 0);
    if (next.unread > 0) swapText(chipNumber, unreadLabel(next.unread));
    if (closing && docked()) giveBack();
  };
  chip.addEventListener('click', (): void => {
    foldTo({ kind: 'unfold' });
  });
  foldButton.addEventListener('click', (): void => {
    foldTo({ kind: 'fold' });
  });
  options.events.addEventListener(
    'pointerdown',
    (event: PointerEvent): void => {
      const target: EventTarget | null = event.target;
      if (pinnedItem !== null && target !== pinnedItem) {
        pinnedItem = null;
        options.items?.hide();
      }
      if (!folded.unfolded || !docked()) return;
      if (target instanceof Node && panel.contains(target)) return;
      if (target instanceof Element && target.closest(CHAT_VIEW.stays) !== null) return;
      foldTo({ kind: 'fold' });
    },
    { capture: true },
  );

  const applyMutes = (): void => {
    for (const row of rows.values()) row.element.classList.toggle('muted', isMutedEntry(row.entry, (name: string): boolean => options.mutes.has(name)));
  };

  general.addEventListener('click', (): void => {
    options.general();
  });
  partyButton.addEventListener('click', (): void => {
    options.party();
  });

  const nameField = (parent: HTMLElement): void => {
    const form: HTMLFormElement = make('form', 'chat-name-form', parent);
    const input: HTMLInputElement = make('input', 'chat-field chat-name-field', form);
    input.type = 'text';
    input.maxLength = CHAT_VIEW.nameChars;
    input.placeholder = t(CHAT_VIEW.namePlaceholder);
    input.autocomplete = 'off';
    const save: HTMLButtonElement = make('button', 'chat-reason', form);
    save.type = 'submit';
    save.textContent = t('Save');
    const stop = (event: KeyboardEvent): void => {
      event.stopPropagation();
      if (event.type === 'keydown' && event.code === CHAT_VIEW.closeKey) input.blur();
    };
    input.addEventListener('keydown', stop);
    input.addEventListener('keyup', stop);
    form.addEventListener('submit', (event: SubmitEvent): void => {
      event.preventDefault();
      const name: string = input.value.trim();
      if (name === '') return;
      input.blur();
      options.rename(name);
    });
  };

  const nameButton = (parent: HTMLElement, name: string, line: ChatLine | null): void => {
    if (line?.resident === true) residents.add(name.toLowerCase());
    if (isResidentName(name, line, residents)) {
      make('span', 'chat-name resident', parent).textContent = name;
      return;
    }
    const button: HTMLButtonElement = make('button', 'chat-name', parent);
    button.type = 'button';
    button.textContent = name;
    button.addEventListener('click', (): void => {
      if (isResidentName(name, line, residents)) {
        button.classList.add('resident');
        return;
      }
      options.pick(name, line, button);
    });
  };

  const addressee = (parent: HTMLElement, name: string): void => {
    make('span', 'chat-dir chat-addressed', parent).textContent = CHAT_VIEW.addressed;
    make('span', 'chat-addressee', parent).textContent = name;
  };

  const appendLineText = (parent: HTMLElement, text: string, item: TradeItem | undefined): void => {
    const span: HTMLSpanElement = make('span', 'chat-text', parent);
    const hooks: ChatItemHooks | undefined = options.items;
    if (item === undefined || hooks === undefined) {
      span.textContent = text;
      return;
    }
    const info: { readonly name: string; readonly color: string } = hooks.label(item);
    const token: string = `[${info.name}]`;
    const at: number = text.indexOf(token);
    const button: HTMLButtonElement = make('button', 'chat-item-link');
    button.type = 'button';
    button.textContent = token;
    button.style.color = info.color;
    button.addEventListener('pointerenter', (event: PointerEvent): void => {
      hooks.show(item, event.clientX, event.clientY);
    });
    button.addEventListener('pointermove', (event: PointerEvent): void => {
      hooks.move(event.clientX, event.clientY);
    });
    button.addEventListener('pointerleave', (): void => {
      if (pinnedItem !== button) hooks.hide();
    });
    button.addEventListener('click', (event: MouseEvent): void => {
      event.stopPropagation();
      if (pinnedItem === button) {
        pinnedItem = null;
        hooks.hide();
        return;
      }
      pinnedItem = button;
      const rect: DOMRect = button.getBoundingClientRect();
      hooks.show(item, rect.right, rect.top);
    });
    if (at >= 0) {
      if (at > 0) span.append(document.createTextNode(text.slice(0, at)));
      span.append(button);
      if (at + token.length < text.length) span.append(document.createTextNode(text.slice(at + token.length)));
    } else {
      span.append(document.createTextNode(`${text} `));
      span.append(button);
    }
  };

  const rowFor = (entry: ChatEntry): HTMLLIElement => {
    switch (entry.kind) {
      case 'note': {
        const element: HTMLLIElement = make('li', `chat-row chat-note ${entry.note}`);
        const inner: HTMLDivElement = make('div', 'chat-row-inner', element);
        make('span', 'chat-text', inner).textContent = entry.text;
        if (entry.note === 'name') nameField(inner);
        return element;
      }
      case 'whisper': {
        const element: HTMLLIElement = make('li', `chat-row chat-whisper ${entry.dir}`);
        const inner: HTMLDivElement = make('div', 'chat-row-inner', element);
        make('span', 'chat-dir', inner).textContent = entry.dir === 'from' ? t('From') : t('To');
        nameButton(inner, entry.with, entry.dir === 'from' ? entry.line : null);
        appendLineText(inner, entry.line.text, entry.line.item);
        return element;
      }
      case 'party': {
        const element: HTMLLIElement = make('li', 'chat-row chat-party');
        const inner: HTMLDivElement = make('div', 'chat-row-inner', element);
        make('span', 'chat-dir', inner).textContent = t(CHAT_WORDS.party);
        if (entry.own) make('span', 'chat-name own', inner).textContent = entry.line.name;
        else nameButton(inner, entry.line.name, entry.line);
        appendLineText(inner, entry.line.text, entry.line.item);
        return element;
      }
      case 'line': {
        if (entry.line.system === true) {
          const element: HTMLLIElement = make('li', 'chat-row chat-system');
          const inner: HTMLDivElement = make('div', 'chat-row-inner', element);
          const mark: HTMLSpanElement = make('span', 'chat-system-mark', inner);
          mark.textContent = CHAT_VIEW.systemMark;
          mark.setAttribute('aria-hidden', 'true');
          make('span', 'chat-text', inner).textContent = entry.line.text;
          return element;
        }
        const element: HTMLLIElement = make('li', 'chat-row');
        const inner: HTMLDivElement = make('div', 'chat-row-inner', element);
        if (entry.own) make('span', 'chat-name own', inner).textContent = entry.line.name;
        else nameButton(inner, entry.line.name, entry.line);
        if (entry.line.to !== undefined) addressee(inner, entry.line.to);
        appendLineText(inner, entry.line.text, entry.line.item);
        return element;
      }
    }
    return make('li', 'chat-row');
  };

  const dividerFor = (entry: ChatEntry): HTMLLIElement | null => {
    if (entry.kind !== 'line') return null;
    const label: string | null = dayDivider(lastSaid, entry.line.at, Date.now());
    if (entry.line.at !== null) lastSaid = entry.line.at;
    if (label === null) return null;
    const element: HTMLLIElement = make('li', 'chat-row chat-day');
    make('span', 'chat-day-label', make('div', 'chat-row-inner', element)).textContent = label;
    return element;
  };

  const send = (): void => {
    const result: Submitted = options.submit(field.value);
    if (result.clear) field.value = '';
    if (!result.keepOpen) giveBack();
  };

  const stopKeys = (event: KeyboardEvent): void => {
    event.stopPropagation();
    if (event.type !== 'keydown') return;
    if (event.code === CHAT_VIEW.closeKey) {
      event.preventDefault();
      if (typedBeforeSpeech !== null) field.value = typedBeforeSpeech;
      typedBeforeSpeech = null;
      giveBack();
      return;
    }
    if (!CHAT_KEYS.enter.some((code: string): boolean => code === event.code)) return;
    event.preventDefault();
    typedBeforeSpeech = null;
    send();
  };
  field.addEventListener('keydown', stopKeys);
  field.addEventListener('keyup', stopKeys);
  field.addEventListener('input', (): void => {
    typedBeforeSpeech = null;
  });
  field.addEventListener('focus', (): void => {
    foldTo({ kind: 'unfold' });
    panel.classList.add('typing');
    field.placeholder = t(CHAT_VIEW.typingPlaceholder);
  });
  field.addEventListener('blur', (): void => {
    panel.classList.remove('typing');
    field.placeholder = t(CHAT_VIEW.placeholder);
    scroller.scrollTo({ top: 0, behavior: 'smooth' });
  });

  options.events.addEventListener(
    'keydown',
    (event: KeyboardEvent): void => {
      if (!takesEnter({ code: event.code, repeat: event.repeat, taken: event.defaultPrevented, typing: typingIn(event.target), onControl: onControl(event.target) }, { shown: open, canFocus: options.canFocus() })) return;
      event.stopPropagation();
      window.setTimeout((): void => {
        if (open && !event.defaultPrevented) field.focus();
      }, CHAT_KEYS.settleMs);
    },
    { capture: true },
  );
  return {
    partiesSlot,
    friendsSlot,
    talkSlot,
    show(next: boolean): void {
      if (next === open) return;
      open = next;
      panel.classList.toggle('open', next);
      if (next) return;
      if (pinnedItem !== null) {
        pinnedItem = null;
        options.items?.hide();
      }
      giveBack();
      foldTo({ kind: 'fold' });
    },
    render(state: ChatState, backlog: boolean = false): void {
      const keys: ReadonlySet<string> = new Set<string>(state.entries.map((entry: ChatEntry): string => entry.key));
      for (const [rowKey, row] of rows) {
        if (keys.has(rowKey)) continue;
        row.divider?.remove();
        row.element.remove();
        rows.delete(rowKey);
      }
      const added: ChatEntry[] = [];
      for (const entry of state.entries) {
        if (rows.has(entry.key)) continue;
        const element: HTMLLIElement = rowFor(entry);
        const divider: HTMLLIElement | null = dividerFor(entry);
        rows.set(entry.key, { entry, element, divider });
        if (divider !== null) list.append(divider);
        list.append(element);
        added.push(entry);
      }
      applyMutes();
      const arrival = { backlog, docked: docked() };
      const addedWhispers: number = freshWhispers(added, arrival, muted);
      foldTo({ kind: 'heard', lines: freshLines(added, arrival, muted) });
      if (!folded.unfolded && addedWhispers > 0) {
        unreadWhispers += addedWhispers;
        chip.classList.add('has-whisper');
      }
      swapText(chipLine, chipText(state.entries, muted));
      const whispering: boolean = state.target.kind === 'whisper';
      const partying: boolean = state.target.kind === 'party';
      general.classList.toggle('active', state.target.kind === 'general');
      partyTab.classList.toggle('shown', state.party);
      partyButton.classList.toggle('active', partying);
      panel.classList.toggle('partying', partying);
      whisperTab.classList.toggle('shown', whispering);
      if (state.target.kind === 'whisper') swapText(whisperName, state.target.name);
      panel.classList.toggle('whispering', whispering);
      swapText(readerLine, readers(state));
      swapText(to, destination(state.target));
    },
    focus(): void {
      if (!open) return;
      foldTo({ kind: 'unfold' });
      field.focus();
    },
    draft(text: string): void {
      if (!open) return;
      typedBeforeSpeech ??= field.value;
      const value: string = draftWithSpoken(field.value, text);
      field.value = value;
      field.focus();
      field.setSelectionRange(value.length, value.length);
    },
    insert(token: string, replace: string | null = null): void {
      if (!open) return;
      foldTo({ kind: 'unfold' });
      const base: string = replace !== null && replace !== '' && field.value.includes(replace) ? field.value.replace(replace, token) : draftWithSpoken(field.value, token);
      field.value = base;
      field.focus();
      field.setSelectionRange(base.length, base.length);
    },
  };
}
