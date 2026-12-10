import type { Scene } from 'three';
import type { ReadonlyVec2, Vec2 } from '../../sim/math.ts';
import type { Content } from '../../sim/content/types.ts';
import type { Look } from '../../sim/wear.ts';
import { lookOf, MALJUT_HERALDO_RIG, MALJUT_HERALDO_WEAR } from '../../sim/wear.ts';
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
  nearRadius: 2.4,
  reach: 0.75,
  scale: 1,
  crossingShare: 0.22,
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
}

function pickTarget(state: HeraldoState, random: () => number): void {
  const angle: number = random() * Math.PI * 2;
  const radius: number = random() < MALJUT_HERALDO.crossingShare ? random() * MALJUT_HERALDO.nearRadius : MALJUT_HERALDO.nearRadius + random() * (MALJUT_HERALDO.radius - MALJUT_HERALDO.nearRadius);
  state.targetX = Math.cos(angle) * radius;
  state.targetZ = Math.sin(angle) * radius;
}

function makeState(random: () => number): HeraldoState {
  const state: HeraldoState = { x: MALJUT_HERALDO.radius * 0.45, z: 0, targetX: -MALJUT_HERALDO.radius * 0.35, targetZ: MALJUT_HERALDO.radius * 0.25, facing: Math.PI };
  pickTarget(state, random);
  return state;
}

export function createMaljutHeraldo(scene: Scene, library: CharacterLibrary, content: Content, feather: boolean, random: () => number = Math.random): MaljutHeraldo | null {
  const loaded: LoadedRig | undefined = library.rigs.get(MALJUT_HERALDO.rig);
  if (loaded === undefined) return null;
  const view: ActorView = createActorView(instantiateRig(loaded, library, { tint: MALJUT_HERALDO.tint, glow: MALJUT_HERALDO.glow, ghost: null, feather }, 'together', true), MALJUT_HERALDO.scale, Math.PI, ACTOR.friendlyHover);
  const look: Look = lookOf(content, MALJUT_HERALDO.rig, MALJUT_HERALDO.wear, null);
  view.rig.setWear(look.wearables, look.hidden);
  view.prime();
  scene.add(view.rig.root);
  const state: HeraldoState = makeState(random);

  return {
    update(dt: number, hero: ReadonlyVec2): void {
      const step: number = Math.min(MALJUT_HERALDO.maxStep, Math.max(0, dt));
      let dx: number = state.targetX - state.x;
      let dz: number = state.targetZ - state.z;
      let distance: number = Math.hypot(dx, dz);
      if (distance <= MALJUT_HERALDO.reach) {
        pickTarget(state, random);
        dx = state.targetX - state.x;
        dz = state.targetZ - state.z;
        distance = Math.hypot(dx, dz);
      }
      let movedX: number = 0;
      let movedZ: number = 0;
      if (distance > 1e-6) {
        const travel: number = Math.min(MALJUT_HERALDO.speed * step, distance);
        movedX = (dx / distance) * travel;
        movedZ = (dz / distance) * travel;
        state.x += movedX;
        state.z += movedZ;
        state.facing = Math.atan2(movedX, movedZ);
      }
      const pose: ActorPose = { pos: { x: hero.x + state.x, z: hero.z + state.z }, facing: state.facing, motion: step > 0 && Math.hypot(movedX, movedZ) > 1e-5 ? 'stride' : 'still', gait: step > 0 ? Math.hypot(movedX, movedZ) / step : 0, knockTime: 0, busy: false, held: false, beat: null, deadTime: 0 };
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
