import { EVENTS_PROTOCOL } from '../backend/api.ts';
import type { PlayerEventBody } from '../backend/api.ts';
import type { Content } from '../../sim/content/types.ts';
import { dangerOf } from '../../sim/world/run-state.ts';
import type { RunEnd, RunPin, RunSetup } from '../../sim/world/run-types.ts';
import type { World, WorldEvent } from '../../sim/world/types.ts';

export type TrackedRunEnd = RunEnd | 'abandoned';

export type RunSetEvent = Extract<WorldEvent, { readonly type: 'run_set' }>;

export interface ActiveRunSession {
  readonly zone: string;
  readonly depth: number;
  readonly danger: number;
  readonly startedAt: number;
  readonly startKills: number;
  deaths: number;
}

export interface RunTracker {
  entered(world: World, at: number): void;
  onWorld(events: readonly WorldEvent[], world: World, at: number): PlayerEventBody[];
  abandon(world: World, at: number): PlayerEventBody | null;
}

const RUN_TRACK = {
  msPerSecond: 1000,
  percentScale: 100,
} as const;

export function formatRunPins(pins: readonly RunPin[]): string {
  const tokens: readonly string[] = pins
    .map((pin: RunPin): string => (pin.pick === null ? pin.condition : `${pin.condition}:${pin.pick}`))
    .toSorted();
  let joined: string = '';
  for (const token of tokens) {
    const next: string = joined === '' ? token : `${joined},${token}`;
    if (next.length > EVENTS_PROTOCOL.textChars) {
      if (joined === '') return token.slice(0, EVENTS_PROTOCOL.textChars);
      break;
    }
    joined = next;
  }
  return joined;
}

export function runDangerPercent(content: Content, pins: readonly RunPin[], depth: number = 1): number {
  return Math.round(dangerOf(content, pins, depth) * RUN_TRACK.percentScale);
}

export function runSetEvent(event: RunSetEvent, world: World, at: number): PlayerEventBody {
  return {
    kind: 'run',
    at,
    zone: world.zone.id,
    fields: {
      run: event.zone,
      stage: 'set',
      level: world.player.level,
      depth: event.depth,
      pins: formatRunPins(event.pins),
      price: event.price,
      danger: runDangerPercent(world.content, event.pins, event.depth),
      again: event.again,
    },
  };
}

function durationSeconds(startedAt: number, at: number): number {
  return Math.max(0, Math.round((at - startedAt) / RUN_TRACK.msPerSecond));
}

function endEvent(session: ActiveRunSession, stage: TrackedRunEnd, world: World, at: number): PlayerEventBody {
  return {
    kind: 'run',
    at,
    zone: world.zone.id,
    fields: {
      run: session.zone,
      stage,
      level: world.player.level,
      depth: session.depth,
      danger: session.danger,
      duration_s: durationSeconds(session.startedAt, at),
      kills: Math.max(0, world.player.kills - session.startKills),
      deaths: session.deaths,
    },
  };
}

function sessionFromSetup(setup: RunSetup, world: World, at: number): ActiveRunSession {
  return {
    zone: setup.zone,
    depth: setup.depth,
    danger: runDangerPercent(world.content, setup.pins, setup.depth),
    startedAt: at,
    startKills: world.player.kills,
    deaths: 0,
  };
}

export function createRunTracker(): RunTracker {
  let active: ActiveRunSession | null = null;

  const close = (stage: TrackedRunEnd, world: World, at: number): PlayerEventBody | null => {
    if (active === null) return null;
    const ended: PlayerEventBody = endEvent(active, stage, world, at);
    active = null;
    return ended;
  };

  return {
    entered(world: World, at: number): void {
      const held: RunSetup | null = world.run.active;
      active = held === null ? null : sessionFromSetup(held, world, at);
    },

    onWorld(events: readonly WorldEvent[], world: World, at: number): PlayerEventBody[] {
      const emitted: PlayerEventBody[] = [];

      for (const event of events) {
        if (event.type === 'death') {
          if (event.team === 'player' && event.actorId === world.player.id && active !== null && world.zone.id === active.zone) {
            active.deaths += 1;
          }
          continue;
        }
        if (event.type === 'run_ended') {
          if (active !== null && active.zone === event.zone) {
            const ended: PlayerEventBody | null = close(event.end, world, at);
            if (ended !== null) emitted.push(ended);
          } else {
            emitted.push({ kind: 'run', at, zone: world.zone.id, fields: { run: event.zone, stage: event.end, level: world.player.level, depth: event.depth } });
          }
          continue;
        }
        if (event.type === 'run_set') {
          const previous: PlayerEventBody | null = close('left', world, at);
          if (previous !== null) emitted.push(previous);
          active = {
            zone: event.zone,
            depth: event.depth,
            danger: runDangerPercent(world.content, event.pins, event.depth),
            startedAt: at,
            startKills: world.player.kills,
            deaths: 0,
          };
          emitted.push(runSetEvent(event, world, at));
        }
      }

      return emitted;
    },

    abandon(world: World, at: number): PlayerEventBody | null {
      return close('abandoned', world, at);
    },
  };
}
