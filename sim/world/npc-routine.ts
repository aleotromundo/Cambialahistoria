import type { NpcStop } from '../content/types.ts';
import type { Vec2 } from '../math.ts';
import { DEGREES_TO_RADIANS, distance, facingOf, normalize } from '../math.ts';
import type { NavGrid } from '../nav/grid.ts';
import { nearestWalkable } from '../nav/grid.ts';
import { findPath } from '../nav/path.ts';
import type { NpcRoutineState, NpcState } from './npc-types.ts';

const ROUTINE = { atStop: 0.01, heroReach: 3 } as const;

function stopPoint(grid: NavGrid, hero: Vec2, npc: NpcState, stop: NpcStop): Vec2 {
  if (stop.approachHero === undefined) return stop;
  const away: Vec2 = normalize({ x: npc.pos.x - hero.x, z: npc.pos.z - hero.z }, { x: 1, z: 0 });
  const wish: Vec2 = { x: hero.x + away.x * stop.approachHero, z: hero.z + away.z * stop.approachHero };
  return nearestWalkable(grid, wish, ROUTINE.heroReach) ?? stop;
}

export function stepNpcRoutine(grid: NavGrid, hero: Vec2, npc: NpcState, routine: NpcRoutineState, dt: number): void {
  if (dt <= 0) {
    routine.action = null;
    return;
  }
  if (npc.route.length > 0) return;
  const stop: NpcStop | undefined = routine.def.stops[routine.stop];
  if (stop === undefined) return;
  const point: Vec2 = stopPoint(grid, hero, npc, stop);
  const atStop: boolean = distance(npc.pos, point) < ROUTINE.atStop;
  if (routine.remaining !== null) {
    routine.remaining -= dt;
    if (routine.remaining <= 0) {
      routine.stop = (routine.stop + 1) % routine.def.stops.length;
      routine.remaining = null;
      routine.action = null;
      return;
    }
  } else {
    if (!atStop) {
      const route: Vec2[] = findPath(grid, npc.pos, point);
      const end: Vec2 | undefined = route.at(-1);
      if (end !== undefined && distance(end, point) < ROUTINE.atStop) {
        npc.route = route;
        npc.pace = routine.def.pace;
        return;
      }
    }
    routine.remaining = stop.wait;
    npc.pace = 0;
  }
  if (atStop) {
    npc.facing = stop.approachHero === undefined
      ? stop.facingDegrees * DEGREES_TO_RADIANS
      : facingOf({ x: hero.x - npc.pos.x, z: hero.z - npc.pos.z });
    routine.action = stop.action;
  }
}
