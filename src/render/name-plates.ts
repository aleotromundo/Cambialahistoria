import type { Vec2 } from '../../sim/math.ts';
import type { MonsterRank, PackRankDef } from '../../sim/content/rank-types.ts';

export const NAME_PLATES = {
  reach: 11,
  bossColor: '#e8b866',
  targetColor: '#e7decb',
  majorFont: '600 13px Cinzel, Georgia, serif',
  minorFont: '500 11px Cinzel, Georgia, serif',
  gap: 3,
  shadow: 'rgba(0, 0, 0, 0.95)',
  shadowBlur: 4,
  fadeRate: 6,
  majorWidth: 64,
  minorWidth: 48,
  majorHeight: 13,
  minorHeight: 11,
  clearance: 2,
} as const;

export interface NamePlate {
  readonly name: string;
  readonly color: string;
  readonly major: boolean;
}

export interface PlateBox {
  readonly id: number;
  readonly major: boolean;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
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

export function namePlateOf(bearer: PlateBearer, ranks: readonly PackRankDef[], pointed: boolean = false): NamePlate | null {
  if (bearer.boss) return { name: bearer.name, color: NAME_PLATES.bossColor, major: true };
  const rank: MonsterRank | null = bearer.rank;
  if (rank !== null && rank.leader) return { name: bearer.name, color: rank.color, major: true };
  const def: PackRankDef | undefined = rank === null ? undefined : ranks.find((entry: PackRankDef): boolean => entry.id === rank.id);
  if (rank !== null && def !== undefined && def.leader !== null) return { name: bearer.name, color: rank.color, major: false };
  return pointed ? { name: bearer.name, color: rank?.color ?? NAME_PLATES.targetColor, major: false } : null;
}

export function plateWanted(watch: PlateWatch, hero: Vec2, reach: number = NAME_PLATES.reach, pointed: boolean = false): boolean {
  if (!watch.alive || watch.yielded) return false;
  if (pointed && !watch.hidden) return true;
  if (watch.aggro || watch.life < watch.maxLife) return true;
  return !watch.hidden && Math.hypot(watch.pos.x - hero.x, watch.pos.z - hero.z) <= reach;
}

function overlaps(a: PlateBox, b: PlateBox, clearance: number): boolean {
  return Math.abs(a.x - b.x) * 2 < a.width + b.width + clearance * 2 && Math.abs(a.y - b.y) * 2 < a.height + b.height + clearance * 2;
}

export function clearPlates(boxes: readonly PlateBox[], clearance: number = NAME_PLATES.clearance): ReadonlySet<number> {
  const kept: PlateBox[] = [];
  const order: PlateBox[] = boxes.toSorted((a: PlateBox, b: PlateBox): number => a.major === b.major ? a.id - b.id : Number(b.major) - Number(a.major));
  for (const box of order) if (!kept.some((other: PlateBox): boolean => overlaps(box, other, clearance))) kept.push(box);
  return new Set<number>(kept.map((box: PlateBox): number => box.id));
}
