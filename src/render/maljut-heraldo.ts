import type { Scene } from 'three';
import type { ReadonlyVec2, Vec2 } from '../../sim/math.ts';
import type { Content } from '../../sim/content/types.ts';
import type { Look } from '../../sim/wear.ts';
import { frameOf, lookOf, MALJUT_HERALDO_RIG, MALJUT_HERALDO_WEAR, wearKey } from '../../sim/wear.ts';
import type { ActorPose, ActorView } from './actor-view.ts';
import { ACTOR, createActorView } from './actor-view.ts';
import type { CharacterLibrary, LoadedRig } from './character-loader.ts';
import { instantiateRig } from './character-loader.ts';
import type { MistCompanion } from './mist-field.ts';

export const MALJUT_HERALDO = {
  zone: 'portal_world',
  rig: MALJUT_HERALDO_RIG,
  wear: MALJUT_HERALDO_WEAR,
  speed: 5.8,
  radius: 15,
  nearRadius: 4,
  clearance: 2.4,
  reach: 0.75,
  scale: 1,
  crossingShare: 0.3,
  maxStep: 0.1,
  tint: '#f2e2d0',
  glow: '#f0c070',
} as const;

export interface MaljutHeraldo {
  update(dt: number, hero: ReadonlyVec2): void;
  companion(): MistCompanion;
  dispose(): void;
}

interface HeraldoState {
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  facing: number;
  wait: number;
}

function pickTarget(state: HeraldoState, random: () => number): void {
  const angle: number = random() * Math.PI * 2;
  const near: number = MALJUT_HERALDO.clearance + random() * (MALJUT_HERALDO.nearRadius - MALJUT_HERALDO.clearance);
  const far: number = MALJUT_HERALDO.nearRadius + random() * (MALJUT_HERALDO.radius - MALJUT_HERALDO.nearRadius);
  const radius: number = random() < MALJUT_HERALDO.crossingShare ? near : far;
  state.targetX = Math.cos(angle) * radius;
  state.targetZ = Math.sin(angle) * radius;
}

function makeState(random: () => number): HeraldoState {
  const state: HeraldoState = { x: MALJUT_HERALDO.radius * 0.45, z: 0, targetX: -MALJUT_HERALDO.radius * 0.35, targetZ: MALJUT_HERALDO.radius * 0.25, facing: Math.PI, wait: 0 };
  pickTarget(state, random);
  return state;
}

export function createMaljutHeraldo(scene: Scene, library: CharacterLibrary, content: Content, feather: boolean, random: () => number = Math.random): MaljutHeraldo | null {
  const loaded: LoadedRig | undefined = library.rigs.get(MALJUT_HERALDO.rig);
  if (loaded === undefined) return null;
  const look: Look = lookOf(content, MALJUT_HERALDO.rig, MALJUT_HERALDO.wear, null);
  const frame: string = frameOf(content, MALJUT_HERALDO.rig);
  // Wait until the whole outfit is in the library: setWear keeps its first key,
  // so a piece that is still loading would stay missing for the life of the actor.
  if (!look.wearables.every((id: string): boolean => library.wearables.has(wearKey(frame, id)))) return null;
  const view: ActorView = createActorView(instantiateRig(loaded, library, { tint: MALJUT_HERALDO.tint, glow: MALJUT_HERALDO.glow, ghost: null, feather }, 'together', true), MALJUT_HERALDO.scale, Math.PI, ACTOR.friendlyHover);
  view.rig.setWear(look.wearables, look.hidden);
  view.prime();
  scene.add(view.rig.root);
  const state: HeraldoState = makeState(random);

  return {
    update(dt: number, hero: ReadonlyVec2): void {
      const step: number = Math.min(MALJUT_HERALDO.maxStep, Math.max(0, dt));
      let movedX: number = 0;
      let movedZ: number = 0;
      if (state.wait > 0) {
        state.wait = Math.max(0, state.wait - step);
      } else {
        let dx: number = state.targetX - state.x;
        let dz: number = state.targetZ - state.z;
        let distance: number = Math.hypot(dx, dz);
        if (distance <= MALJUT_HERALDO.reach) {
          // Rest a beat when the run took him far, then head back.
          state.wait = Math.hypot(state.x, state.z) > MALJUT_HERALDO.nearRadius ? 0.8 + random() * 2.2 : 0;
          pickTarget(state, random);
          dx = state.targetX - state.x;
          dz = state.targetZ - state.z;
          distance = Math.hypot(dx, dz);
        }
        if (state.wait <= 0 && distance > 1e-6) {
          const travel: number = Math.min(MALJUT_HERALDO.speed * step, distance);
          let nextX: number = state.x + (dx / distance) * travel;
          let nextZ: number = state.z + (dz / distance) * travel;
          if (Math.hypot(nextX, nextZ) < MALJUT_HERALDO.clearance) {
            // Glide around the hero instead of walking over him, keeping the
            // current ring so the body does not pop when it meets the clearance.
            const here: number = Math.atan2(state.z, state.x);
            const ring: number = Math.max(MALJUT_HERALDO.clearance, Math.hypot(state.x, state.z));
            let sweep: number = Math.atan2(state.targetZ, state.targetX) - here;
            while (sweep > Math.PI) sweep -= Math.PI * 2;
            while (sweep < -Math.PI) sweep += Math.PI * 2;
            const way: number = sweep >= 0 ? 1 : -1;
            const along: number = here + way * (travel / ring);
            nextX = Math.cos(along) * ring;
            nextZ = Math.sin(along) * ring;
          }
          movedX = nextX - state.x;
          movedZ = nextZ - state.z;
          state.x = nextX;
          state.z = nextZ;
          state.facing = Math.atan2(movedX, movedZ);
        }
      }
      const moving: boolean = step > 0 && Math.hypot(movedX, movedZ) > 1e-5;
      const pose: ActorPose = { pos: { x: hero.x + state.x, z: hero.z + state.z }, facing: state.facing, motion: moving ? 'stride' : 'still', gait: moving ? Math.hypot(movedX, movedZ) / step : 0, knockTime: 0, busy: false, held: false, beat: null, deadTime: 0 };
      view.sync(step, pose, { rise: 1, floor: 0, turnRate: ACTOR.turnRate, seen: true });
    },
    companion(): MistCompanion {
      const dir: Vec2 = { x: Math.sin(state.facing), z: Math.cos(state.facing) };
      return { at: { x: state.x, z: state.z }, dir, momentum: 1 };
    },
    dispose(): void {
      view.dispose();
    },
  };
}
