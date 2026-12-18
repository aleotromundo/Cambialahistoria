import type { ChatEntry } from './chat.ts';
import { CHAT_WORDS } from './chat.ts';
import { t } from '../../sim/text/translate.ts';

export const CHAT_SELECT = {
  addressed: '→',
  rowBreak: '\n',
} as const;

export type CopyPlan = 'none' | 'part' | 'rows';

export function copyPlan(rows: number, withinText: boolean): CopyPlan {
  if (rows <= 0) return 'none';
  return rows === 1 && withinText ? 'part' : 'rows';
}

export function bodyText(text: string, itemToken: string | null): string {
  if (itemToken === null || text.includes(itemToken)) return text;
  return `${text} ${itemToken}`;
}

function withExtra(text: string, extra: string | null): string {
  return extra === null ? text : `${text} ${extra}`;
}

export function copyLine(entry: ChatEntry, itemToken: string | null = null, extra: string | null = null): string {
  switch (entry.kind) {
    case 'note':
      return entry.text;
    case 'whisper': {
      const dir: string = entry.dir === 'from' ? t('From') : t('To');
      return withExtra(`${dir} ${entry.with}: ${bodyText(entry.line.text, itemToken)}`, extra);
    }
    case 'party':
      return withExtra(`${t(CHAT_WORDS.party)} · ${entry.line.name}: ${bodyText(entry.line.text, itemToken)}`, extra);
    case 'line': {
      if (entry.line.system === true) return withExtra(entry.line.text, extra);
      const to: string = entry.line.to === undefined ? '' : ` ${CHAT_SELECT.addressed} ${entry.line.to}`;
      return withExtra(`${entry.line.name}${to}: ${bodyText(entry.line.text, itemToken)}`, extra);
    }
  }
  return '';
}

export function joinRows(rows: readonly (string | null)[]): string {
  return rows.filter((row: string | null): row is string => row !== null && row !== '').join(CHAT_SELECT.rowBreak);
}

export interface CopyChord {
  readonly code: string;
  readonly ctrl: boolean;
  readonly meta: boolean;
  readonly selected: boolean;
}

export function keepsCopyChord(chord: CopyChord): boolean {
  return chord.selected && chord.code === 'KeyC' && (chord.ctrl || chord.meta);
}
