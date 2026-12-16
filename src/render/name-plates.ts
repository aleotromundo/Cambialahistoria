import type { Vec2 } from '../../sim/math.ts';
import type { MonsterRank, PackRankDef } from '../../sim/content/rank-types.ts';

export const NAME_PLATES = {
  reach: 11,
  bossColor: '#e8b866',
  majorFont: '600 13px Cinzel, Georgia, serif',
  minorFont: '500 11px Cinzel, Georgia, serif',
  gap: 3,
  shadow: 'rgba(0, 0, 0, 0.95)',
  shadowBlur: 4,
  fadeRate: 6,
  majorWidth: 64,
  minorWidth: 48,
} as const;

export interface NamePlate {
  readonly name: string;
  readonly color: string;
  readonly major: boolean;
}

export interface PlateBearer {
  readonly name: string;
  readonly boss: boolean;
  readonly rank: MonsterRank | null;
}

export interface PlateWatch {
  readonly alive: boolean;
  readonly yielded: boolean;
  readonly aggro: boolean;
  readonly life: number;
  readonly maxLife: number;
  readonly pos: Vec2;
  readonly hidden: boolean;
}

export function namePlateOf(bearer: PlateBearer, ranks: readonly PackRankDef[]): NamePlate | null {
  if (bearer.boss) return { name: bearer.name, color: NAME_PLATES.bossColor, major: true };
  const rank: MonsterRank | null = bearer.rank;
  if (rank === null) return null;
  if (rank.leader) return { name: bearer.name, color: rank.color, major: true };
  const def: PackRankDef | undefined = ranks.find((entry: PackRankDef): boolean => entry.id === rank.id);
  return def === undefined || def.leader === null ? null : { name: bearer.name, color: rank.color, major: false };
}

export function plateWanted(watch: PlateWatch, hero: Vec2, reach: number = NAME_PLATES.reach): boolean {
  if (!watch.alive || watch.yielded) return false;
  if (watch.aggro || watch.life < watch.maxLife) return true;
  return !watch.hidden && Math.hypot(watch.pos.x - hero.x, watch.pos.z - hero.z) <= reach;
}
