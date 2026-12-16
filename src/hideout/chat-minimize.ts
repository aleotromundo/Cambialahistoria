import type { FoldState } from './chat-fold.ts';
import { FOLDED } from './chat-fold.ts';

export const CHAT_MINIMIZE = {
  storeKey: 'the-lost-storm.chat-minimized.v1',
  minimized: '1',
  shown: '0',
} as const;

export const SHOWN: FoldState = { unfolded: true, unread: 0 };

export function readMinimized(stored: string | null): FoldState {
  return stored === CHAT_MINIMIZE.minimized ? FOLDED : SHOWN;
}

export function storedMinimized(state: FoldState): string {
  return state.unfolded ? CHAT_MINIMIZE.shown : CHAT_MINIMIZE.minimized;
}

export function shownUnread(docked: boolean, folded: FoldState, minimized: FoldState): number {
  return docked ? folded.unread : minimized.unread;
}
