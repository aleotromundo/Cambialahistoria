import type { Fields } from '../../sim/content/read.ts';

export const TELEPORT_VERSION: number = 1;

export const TELEPORT_LIMITS: {
  readonly nameChars: number;
  readonly zoneChars: number;
  readonly level: number;
  readonly id: number;
  readonly coordinate: number;
} = {
  nameChars: 40,
  zoneChars: 64,
  level: 1000,
  id: Number.MAX_SAFE_INTEGER,
  coordinate: 10_000,
};

export type TeleportNoteKind = 'asked' | 'accepted' | 'declined' | 'expired' | 'opening' | 'arriving' | 'arrived' | 'failed';

export type TeleportRefusal =
  | 'unsupported'
  | 'not_friends'
  | 'no_such_player'
  | 'offline'
  | 'self'
  | 'ignored'
  | 'slow_down'
  | 'pending'
  | 'expired'
  | 'busy'
  | 'in_other_party'
  | 'party_full'
  | 'not_leader'
  | 'in_copy'
  | 'name_needed';

export const TELEPORT_NOTES: readonly TeleportNoteKind[] = ['asked', 'accepted', 'declined', 'expired', 'opening', 'arriving', 'arrived', 'failed'];

export const TELEPORT_REFUSALS: readonly TeleportRefusal[] = [
  'unsupported',
  'not_friends',
  'no_such_player',
  'offline',
  'self',
  'ignored',
  'slow_down',
  'pending',
  'expired',
  'busy',
  'in_other_party',
  'party_full',
  'not_leader',
  'in_copy',
  'name_needed',
];

export type TeleportGoFrame =
  | { readonly type: 'teleport_go'; readonly mode: 'hideout'; readonly zone: string; readonly x: number; readonly z: number; readonly name: string }
  | { readonly type: 'teleport_go'; readonly mode: 'copy_host' | 'copy_join'; readonly zone: string; readonly name: string };

export type TeleportFrame =
  | { readonly type: 'teleport_asked'; readonly id: number; readonly from: string; readonly level: number | null; readonly zone: string | null; readonly expiresAt: number }
  | { readonly type: 'teleport_note'; readonly kind: TeleportNoteKind; readonly name: string }
  | { readonly type: 'teleport_refused'; readonly reason: TeleportRefusal; readonly name: string | null }
  | TeleportGoFrame;

function text(value: unknown, limit: number): string | null {
  return typeof value === 'string' && value !== '' && value.length <= limit ? value : null;
}

function whole(value: unknown, limit: number): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= limit ? value : null;
}

function finite(value: unknown, limit: number): number | null {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
}

function instant(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const parsed: number = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function known<T extends string>(list: readonly T[], value: unknown): T | null {
  return list.find((entry: T): boolean => entry === value) ?? null;
}

export function readTeleportFrame(source: Fields): TeleportFrame | null {
  switch (source['type']) {
    case 'teleport_asked': {
      const id: number | null = whole(source['id'], TELEPORT_LIMITS.id);
      const from: string | null = text(source['from'], TELEPORT_LIMITS.nameChars);
      const rawLevel: unknown = source['level'];
      const level: number | null = rawLevel === null || rawLevel === undefined ? null : whole(rawLevel, TELEPORT_LIMITS.level);
      const rawZone: unknown = source['zone'];
      const zone: string | null = rawZone === null || rawZone === undefined ? null : text(rawZone, TELEPORT_LIMITS.zoneChars);
      const expiresAt: number | null = instant(source['expiresAt']);
      if (id === null || from === null || expiresAt === null) return null;
      if (rawLevel !== null && rawLevel !== undefined && level === null) return null;
      if (rawZone !== null && rawZone !== undefined && zone === null) return null;
      return { type: 'teleport_asked', id, from, level, zone, expiresAt };
    }
    case 'teleport_note': {
      const kind: TeleportNoteKind | null = known(TELEPORT_NOTES, source['kind']);
      const name: string | null = text(source['name'], TELEPORT_LIMITS.nameChars);
      return kind === null || name === null ? null : { type: 'teleport_note', kind, name };
    }
    case 'teleport_refused': {
      const reason: TeleportRefusal | null = known(TELEPORT_REFUSALS, source['reason']);
      const rawName: unknown = source['name'];
      const name: string | null = rawName === null || rawName === undefined ? null : text(rawName, TELEPORT_LIMITS.nameChars);
      if (reason === null || (rawName !== null && rawName !== undefined && name === null)) return null;
      return { type: 'teleport_refused', reason, name };
    }
    case 'teleport_go': {
      const mode: unknown = source['mode'];
      const zone: string | null = text(source['zone'], TELEPORT_LIMITS.zoneChars);
      const name: string | null = text(source['name'], TELEPORT_LIMITS.nameChars);
      if (zone === null || name === null) return null;
      if (mode === 'hideout') {
        const x: number | null = finite(source['x'], TELEPORT_LIMITS.coordinate);
        const z: number | null = finite(source['z'], TELEPORT_LIMITS.coordinate);
        return x === null || z === null ? null : { type: 'teleport_go', mode: 'hideout', zone, x, z, name };
      }
      if (mode === 'copy_host' || mode === 'copy_join') return { type: 'teleport_go', mode, zone, name };
      return null;
    }
    default:
      return null;
  }
}

export function teleportAskFrame(to: string): string {
  return JSON.stringify({ type: 'teleport_ask', to });
}

export function teleportAnswerFrame(id: number, accept: boolean): string {
  return JSON.stringify({ type: 'teleport_answer', id, accept });
}

export function teleportCancelFrame(): string {
  return JSON.stringify({ type: 'teleport_cancel' });
}
