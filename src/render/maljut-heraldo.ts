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
import { maljutStepAroundHero } from './maljut-avoidance.ts';

export const MALJUT_HERALDO = {
  zone: 'portal_world',
  rig: MALJUT_HERALDO_RIG,
  wear: MALJUT_HERALDO_WEAR,
  speed: 5.8,
  radius: 15,
  restShare: 0.27,
  reach: 0.75,
  scale: 1,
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

function pickTarget(state: HeraldoState, center: ReadonlyVec2, random: () => number): void {
  const angle: number = random() * Math.PI * 2;
  const radius: number = Math.sqrt(random()) * MALJUT_HERALDO.radius;
  state.targetX = center.x + Math.cos(angle) * radius;
  state.targetZ = center.z + Math.sin(angle) * radius;
}

function makeState(center: ReadonlyVec2, random: () => number): HeraldoState {
  const state: HeraldoState = { x: center.x + MALJUT_HERALDO.radius * 0.45, z: center.z, targetX: center.x - MALJUT_HERALDO.radius * 0.35, targetZ: center.z + MALJUT_HERALDO.radius * 0.25, facing: Math.PI, wait: 0 };
  pickTarget(state, center, random);
  return state;
}

export function createMaljutHeraldo(scene: Scene, library: CharacterLibrary, content: Content, feather: boolean, origin: ReadonlyVec2, _heroId: string | null, random: () => number = Math.random): MaljutHeraldo | null {
  const rig: string = MALJUT_HERALDO.rig;
  const loaded: LoadedRig | undefined = library.rigs.get(rig);
  if (loaded === undefined) return null;
  const look: Look = lookOf(content, rig, MALJUT_HERALDO.wear, null);
  const frame: string = frameOf(content, rig);
  if (!look.wearables.every((id: string): boolean => library.wearables.has(wearKey(frame, id)))) return null;
  const view: ActorView = createActorView(instantiateRig(loaded, library, { tint: MALJUT_HERALDO.tint, glow: MALJUT_HERALDO.glow, ghost: null, feather }, 'together', true), MALJUT_HERALDO.scale, Math.PI, ACTOR.friendlyHover);
  view.rig.setWear(look.wearables, look.hidden);
  view.prime();
  scene.add(view.rig.root);
  const center: Vec2 = { x: origin.x, z: origin.z };
  const state: HeraldoState = makeState(center, random);
  let heroX: number = origin.x;
  let heroZ: number = origin.z;

  return {
    update(dt: number, hero: ReadonlyVec2): void {
      const jumpX: number = hero.x - heroX;
      const jumpZ: number = hero.z - heroZ;
      if (Math.hypot(jumpX, jumpZ) > 3) {
        state.x += jumpX;
        state.z += jumpZ;
        state.targetX += jumpX;
        state.targetZ += jumpZ;
        center.x += jumpX;
        center.z += jumpZ;
      }
      heroX = hero.x;
      heroZ = hero.z;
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
          state.wait = Math.hypot(state.x - center.x, state.z - center.z) > MALJUT_HERALDO.radius * MALJUT_HERALDO.restShare ? 0.8 + random() * 2.2 : 0;
          pickTarget(state, center, random);
          dx = state.targetX - state.x;
          dz = state.targetZ - state.z;
          distance = Math.hypot(dx, dz);
        }
        if (state.wait <= 0 && distance > 1e-6) {
          const travel: number = Math.min(MALJUT_HERALDO.speed * step, distance);
          const next = maljutStepAroundHero(state, { x: state.targetX, z: state.targetZ }, hero, travel);
          const nextX: number = next.x;
          const nextZ: number = next.z;
          movedX = nextX - state.x;
          movedZ = nextZ - state.z;
          state.x = nextX;
          state.z = nextZ;
          state.facing = Math.atan2(movedX, movedZ);
        }
      }
      const moving: boolean = step > 0 && Math.hypot(movedX, movedZ) > 1e-5;
      const pose: ActorPose = { pos: { x: state.x, z: state.z }, facing: state.facing, motion: moving ? 'stride' : 'still', gait: moving ? Math.hypot(movedX, movedZ) / step : 0, knockTime: 0, busy: false, held: false, beat: null, deadTime: 0 };
      view.sync(step, pose, { rise: 1, floor: 0, turnRate: ACTOR.turnRate, seen: true });
    },
    companion(): MistCompanion {
      const dir: Vec2 = { x: Math.sin(state.facing), z: Math.cos(state.facing) };
      return { at: { x: state.x - heroX, z: state.z - heroZ }, dir, momentum: 1 };
    },
    dispose(): void {
      view.dispose();
    },
  };
}
