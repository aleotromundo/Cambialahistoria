import { t } from '../../sim/text/translate.ts';

export const SOCIAL_TOASTS = {
  maxVisible: 3,
  defaultMs: 4500,
  leaveMs: 520,
} as const;

export type ToastTone = 'friend' | 'teleport' | 'warn' | 'auction';

export interface ToastNoteOptions {
  readonly key?: string;
  readonly tone: ToastTone;
  readonly title: string;
  readonly detail?: string;
  readonly ms?: number;
}

export interface ToastAskOptions {
  readonly key: string;
  readonly tone: ToastTone;
  readonly title: string;
  readonly detail?: string;
  readonly expiresAt?: number;
  readonly acceptLabel: string;
  readonly declineLabel: string;
  onAccept(): void;
  onDecline(): void;
}

export interface SocialToasts {
  readonly element: HTMLDivElement;
  note(options: ToastNoteOptions): void;
  ask(options: ToastAskOptions): void;
  dismiss(key: string): void;
  frame(now: number): void;
}

interface Entry {
  readonly key: string;
  readonly element: HTMLDivElement;
  readonly startedAt: number;
  readonly endsAt: number | null;
  readonly fill: HTMLDivElement | null;
  readonly interactive: boolean;
  readonly decline: (() => void) | null;
  leaving: boolean;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: HTMLElement): HTMLElementTagNameMap[K] {
  const made: HTMLElementTagNameMap[K] = document.createElement(tag);
  made.className = className;
  parent.append(made);
  return made;
}

export function createSocialToasts(root: HTMLElement, clock: () => number = (): number => Date.now()): SocialToasts {
  const container: HTMLDivElement = make('div', 'social-toasts', root);
  container.setAttribute('aria-live', 'polite');
  const entries: Entry[] = [];
  let sequence: number = 0;

  const remove = (entry: Entry): void => {
    if (entry.leaving) return;
    entry.leaving = true;
    entry.element.classList.add('leaving');
    window.setTimeout((): void => {
      entry.element.remove();
      const index: number = entries.indexOf(entry);
      if (index >= 0) entries.splice(index, 1);
    }, SOCIAL_TOASTS.leaveMs);
  };

  const dismiss = (key: string): void => {
    for (const entry of entries) if (entry.key === key) remove(entry);
  };

  const trim = (): void => {
    const active: Entry[] = entries.filter((entry: Entry): boolean => !entry.leaving);
    while (active.length >= SOCIAL_TOASTS.maxVisible) {
      const noteIndex: number = active.findIndex((entry: Entry): boolean => !entry.interactive);
      if (noteIndex >= 0) {
        const [evicted] = active.splice(noteIndex, 1);
        if (evicted !== undefined) remove(evicted);
        continue;
      }
      const oldest: Entry | undefined = active.shift();
      if (oldest === undefined) break;
      oldest.decline?.();
      remove(oldest);
    }
  };

  const buildShell = (tone: ToastTone, title: string, detail: string | undefined, onClose: () => void): { readonly element: HTMLDivElement; readonly body: HTMLDivElement } => {
    const element: HTMLDivElement = make('div', `social-toast tone-${tone}`, container);
    const card: HTMLDivElement = make('div', 'social-toast-card', element);
    const body: HTMLDivElement = make('div', 'social-toast-body', card);
    const head: HTMLDivElement = make('div', 'social-toast-head', body);
    const copy: HTMLDivElement = make('div', 'social-toast-copy', head);
    make('div', 'social-toast-title', copy).textContent = title;
    if (detail !== undefined && detail !== '') make('div', 'social-toast-detail', copy).textContent = detail;
    const close: HTMLButtonElement = make('button', 'social-toast-close', head);
    close.type = 'button';
    close.textContent = '×';
    close.setAttribute('aria-label', t('Dismiss'));
    close.addEventListener('click', onClose);
    return { element, body };
  };

  return {
    element: container,
    note(options: ToastNoteOptions): void {
      sequence += 1;
      const key: string = options.key ?? `note:${String(sequence)}`;
      dismiss(key);
      trim();
      const now: number = clock();
      const endsAt: number = now + (options.ms ?? SOCIAL_TOASTS.defaultMs);
      let created: Entry | null = null;
      const { element } = buildShell(options.tone, options.title, options.detail, (): void => {
        if (created !== null) remove(created);
      });
      created = { key, element, startedAt: now, endsAt, fill: null, interactive: false, decline: null, leaving: false };
      entries.push(created);
    },
    ask(options: ToastAskOptions): void {
      dismiss(options.key);
      trim();
      const now: number = clock();
      let created: Entry | null = null;
      let answered: boolean = false;
      const close = (): void => {
        if (created !== null) remove(created);
      };
      const declineOnce = (): void => {
        if (answered) return;
        answered = true;
        options.onDecline();
      };
      const acceptOnce = (): void => {
        if (answered) return;
        answered = true;
        options.onAccept();
      };
      const { element, body } = buildShell(options.tone, options.title, options.detail, (): void => {
        close();
        declineOnce();
      });
      let fill: HTMLDivElement | null = null;
      if (options.expiresAt !== undefined) {
        const track: HTMLDivElement = make('div', 'social-toast-time', body);
        fill = make('div', 'social-toast-fill', track);
      }
      const actions: HTMLDivElement = make('div', 'social-toast-actions', body);
      const decline: HTMLButtonElement = make('button', 'social-toast-btn decline', actions);
      decline.type = 'button';
      decline.textContent = options.declineLabel;
      decline.addEventListener('click', (): void => {
        close();
        declineOnce();
      });
      const accept: HTMLButtonElement = make('button', 'social-toast-btn accept', actions);
      accept.type = 'button';
      accept.textContent = options.acceptLabel;
      accept.addEventListener('click', (): void => {
        close();
        acceptOnce();
      });
      created = { key: options.key, element, startedAt: now, endsAt: options.expiresAt ?? null, fill, interactive: true, decline: declineOnce, leaving: false };
      entries.push(created);
    },
    dismiss,
    frame(now: number): void {
      for (const entry of entries) {
        if (entry.leaving || entry.endsAt === null) continue;
        if (now >= entry.endsAt) {
          remove(entry);
          continue;
        }
        if (entry.fill !== null) {
          const total: number = Math.max(1, entry.endsAt - entry.startedAt);
          const left: number = Math.max(0, Math.min(1, (entry.endsAt - now) / total));
          entry.fill.style.transform = `scaleX(${String(left)})`;
        }
      }
    },
  };
}
