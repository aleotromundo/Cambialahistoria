export const SOAK_PROGRESS = {
  pollMs: 5000,
  stallMs: 300_000,
  shown: 6,
  second: 1000,
} as const;

export interface Standing {
  readonly zone: string;
  readonly clock: number;
}

export interface SoakProgress {
  readonly zone: string | null;
  readonly since: number;
  readonly moves: number;
  readonly clock: number | null;
  readonly clockSince: number;
  readonly spent: ReadonlyMap<string, number>;
}

export function startProgress(now: number): SoakProgress {
  return { zone: null, since: now, moves: 0, clock: null, clockSince: now, spent: new Map<string, number>() };
}

function spentBy(progress: SoakProgress, now: number): ReadonlyMap<string, number> {
  if (progress.zone === null) return progress.spent;
  return new Map<string, number>(progress.spent).set(progress.zone, (progress.spent.get(progress.zone) ?? 0) + now - progress.since);
}

export function standAt(progress: SoakProgress, standing: Standing, now: number): SoakProgress {
  const ticked: Pick<SoakProgress, 'clock' | 'clockSince'> = standing.clock === progress.clock ? { clock: progress.clock, clockSince: progress.clockSince } : { clock: standing.clock, clockSince: now };
  if (standing.zone === progress.zone) return { ...progress, ...ticked };
  if (progress.zone === null) return { ...progress, ...ticked, zone: standing.zone, since: now };
  return { ...ticked, zone: standing.zone, since: now, moves: progress.moves + 1, spent: spentBy(progress, now) };
}

function seconds(ms: number): number {
  return Math.round(ms / SOAK_PROGRESS.second);
}

export function stallOf(progress: SoakProgress, now: number, stallMs: number = SOAK_PROGRESS.stallMs): string | null {
  const stood: number = now - progress.since;
  if (stood < stallMs) return null;
  const where: string = progress.zone === null ? 'the page never said where the walk is' : `the walk stood in ${progress.zone} for ${seconds(stood)} s after ${progress.moves} moves`;
  const quiet: number = now - progress.clockSince;
  return `${where}, and the game clock ${quiet >= stallMs ? `has not moved for ${seconds(quiet)} s` : 'is still running'}`;
}

export function slowestLine(progress: SoakProgress, now: number, shown: number = SOAK_PROGRESS.shown): string {
  const slowest: readonly (readonly [string, number])[] = [...spentBy(progress, now)].toSorted((a: readonly [string, number], b: readonly [string, number]): number => b[1] - a[1]).slice(0, shown);
  return `slowest zones: ${slowest.map(([zone, ms]: readonly [string, number]): string => `${zone} ${seconds(ms)} s`).join(', ')}`;
}
