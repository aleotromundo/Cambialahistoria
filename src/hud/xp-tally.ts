export const XP_TALLY = {
  mergeMs: 1100,
  holdMs: 1300,
  most: 3,
} as const;

export interface XpTally {
  readonly id: number;
  readonly amount: number;
  readonly lastAt: number;
}

export interface TallyGain {
  readonly tally: XpTally;
  readonly merged: boolean;
}

export function gainXp(live: XpTally | null, amount: number, now: number, nextId: number): TallyGain {
  if (live !== null && now - live.lastAt <= XP_TALLY.mergeMs) return { tally: { id: live.id, amount: live.amount + amount, lastAt: now }, merged: true };
  return { tally: { id: nextId, amount, lastAt: now }, merged: false };
}

export function tallyDue(live: XpTally, now: number): boolean {
  return now - live.lastAt >= XP_TALLY.holdMs;
}

export function overflow<T>(shown: readonly T[], most: number = XP_TALLY.most): readonly T[] {
  return shown.length <= most ? [] : shown.slice(0, shown.length - most);
}

export function shownXp(amount: number): number {
  return Math.max(0, Math.round(amount));
}
