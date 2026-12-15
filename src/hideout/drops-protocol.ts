import type { Fields } from '../../sim/content/read.ts';
import { isFields } from '../../sim/content/read.ts';
import type { TradeItem } from '../player-trade/trade-protocol.ts';
import { readTradeItem } from '../player-trade/trade-protocol.ts';

export const HIDEOUT_DROPS_VERSION: number = 1;

export const HIDEOUT_DROP_LIMITS: {
  readonly idChars: number;
  readonly nameChars: number;
  readonly coordinate: number;
  readonly maxDrops: number;
  readonly precision: number;
} = {
  idChars: 64,
  nameChars: 40,
  coordinate: 10_000,
  maxDrops: 128,
  precision: 100,
};

export interface HideoutDropBody {
  readonly id: string;
  readonly item: TradeItem;
  readonly x: number;
  readonly z: number;
  readonly fromX: number;
  readonly fromZ: number;
  readonly by: string;
  readonly own: boolean;
  readonly droppedAt: number;
  readonly expiresAt: number;
}

export type HideoutDropGone = 'expired' | 'returned';

export type HideoutDropRefusal =
  | 'unsupported'
  | 'not_here'
  | 'in_trade'
  | 'in_copy'
  | 'not_yours'
  | 'story'
  | 'off_floor'
  | 'too_far'
  | 'too_many'
  | 'slow_down'
  | 'gone'
  | 'too_soon'
  | 'no_room'
  | 'not_allowed'
  | 'no_character';

export const HIDEOUT_DROP_REFUSALS: readonly HideoutDropRefusal[] = [
  'unsupported',
  'not_here',
  'in_trade',
  'in_copy',
  'not_yours',
  'story',
  'off_floor',
  'too_far',
  'too_many',
  'slow_down',
  'gone',
  'too_soon',
  'no_room',
  'not_allowed',
  'no_character',
];

export type HideoutDropsFrame =
  | { readonly type: 'hideout_drops'; readonly drops: readonly HideoutDropBody[] }
  | { readonly type: 'hideout_dropped'; readonly drop: HideoutDropBody }
  | { readonly type: 'hideout_picked'; readonly id: string; readonly by: string }
  | { readonly type: 'hideout_drop_gone'; readonly id: string; readonly reason: HideoutDropGone }
  | { readonly type: 'hideout_drop_claimed'; readonly id: string; readonly item: TradeItem; readonly own: boolean }
  | { readonly type: 'hideout_drop_refused'; readonly reason: HideoutDropRefusal };

function text(value: unknown, limit: number): string | null {
  return typeof value === 'string' && value !== '' && value.length <= limit ? value : null;
}

function finite(value: unknown, limit: number): number | null {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
}

function stamp(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function rounded(value: number): number {
  return Math.round(value * HIDEOUT_DROP_LIMITS.precision) / HIDEOUT_DROP_LIMITS.precision;
}

export function readHideoutDropBody(value: unknown): HideoutDropBody | null {
  if (!isFields(value)) return null;
  const id: string | null = text(value['id'], HIDEOUT_DROP_LIMITS.idChars);
  const item: TradeItem | null = readTradeItem(value['item']);
  const x: number | null = finite(value['x'], HIDEOUT_DROP_LIMITS.coordinate);
  const z: number | null = finite(value['z'], HIDEOUT_DROP_LIMITS.coordinate);
  const fromX: number | null = finite(value['fromX'], HIDEOUT_DROP_LIMITS.coordinate);
  const fromZ: number | null = finite(value['fromZ'], HIDEOUT_DROP_LIMITS.coordinate);
  const by: string | null = text(value['by'], HIDEOUT_DROP_LIMITS.nameChars);
  const own: unknown = value['own'];
  const droppedAt: number | null = stamp(value['droppedAt']);
  const expiresAt: number | null = stamp(value['expiresAt']);
  if (id === null || item === null || x === null || z === null || fromX === null || fromZ === null || by === null || typeof own !== 'boolean' || droppedAt === null || expiresAt === null) {
    return null;
  }
  return { id, item, x, z, fromX, fromZ, by, own, droppedAt, expiresAt };
}

export function readHideoutDropsFrame(source: Fields): HideoutDropsFrame | null {
  switch (source['type']) {
    case 'hideout_drops': {
      const raw: unknown = source['drops'];
      if (!Array.isArray(raw)) return null;
      const list: readonly unknown[] = raw;
      const drops: HideoutDropBody[] = [];
      for (const entry of list.slice(0, HIDEOUT_DROP_LIMITS.maxDrops)) {
        const drop: HideoutDropBody | null = readHideoutDropBody(entry);
        if (drop !== null) drops.push(drop);
      }
      return { type: 'hideout_drops', drops };
    }
    case 'hideout_dropped': {
      const drop: HideoutDropBody | null = readHideoutDropBody(source['drop']);
      return drop === null ? null : { type: 'hideout_dropped', drop };
    }
    case 'hideout_picked': {
      const id: string | null = text(source['id'], HIDEOUT_DROP_LIMITS.idChars);
      const by: string | null = text(source['by'], HIDEOUT_DROP_LIMITS.nameChars);
      return id === null || by === null ? null : { type: 'hideout_picked', id, by };
    }
    case 'hideout_drop_gone': {
      const id: string | null = text(source['id'], HIDEOUT_DROP_LIMITS.idChars);
      const reason: unknown = source['reason'];
      if (id === null || (reason !== 'expired' && reason !== 'returned')) return null;
      return { type: 'hideout_drop_gone', id, reason };
    }
    case 'hideout_drop_claimed': {
      const id: string | null = text(source['id'], HIDEOUT_DROP_LIMITS.idChars);
      const item: TradeItem | null = readTradeItem(source['item']);
      const own: unknown = source['own'];
      return id === null || item === null || typeof own !== 'boolean' ? null : { type: 'hideout_drop_claimed', id, item, own };
    }
    case 'hideout_drop_refused': {
      const reason: HideoutDropRefusal | undefined = HIDEOUT_DROP_REFUSALS.find((known: HideoutDropRefusal): boolean => known === source['reason']);
      return reason === undefined ? null : { type: 'hideout_drop_refused', reason };
    }
    default:
      return null;
  }
}

export function hideoutDropFrame(item: string, x: number, z: number): string {
  return JSON.stringify({ type: 'hideout_drop', item, x: rounded(x), z: rounded(z) });
}

export function hideoutPickupFrame(id: string): string {
  return JSON.stringify({ type: 'hideout_pickup', id });
}
