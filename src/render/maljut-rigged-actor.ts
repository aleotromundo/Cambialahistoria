import type { Quaternion, Scene } from 'three';
import { Quaternion as ThreeQuaternion, Vector3 } from 'three';
import type { ReadonlyVec2, Vec2 } from '../../sim/math.ts';
import type { ActorPose, ActorView } from './actor-view.ts';
import { ACTOR, createActorView } from './actor-view.ts';
import type { CharacterLibrary, LoadedRig } from './character-loader.ts';
import { findNode, instantiateRig } from './character-loader.ts';
import type { MistCompanion } from './mist-field.ts';
import type { ExtraBonesMode } from './maljut-extra-bones.ts';
import { extraBonesPose, extraRate } from './maljut-extra-bones.ts';

export const MALJUT_RIGGED = {
  zone: 'portal_world',
  speed: 4.6,
  radius: 12,
  nearRadius: 4,
  clearance: 2.6,
  reach: 0.75,
  crossingShare: 0.3,
  maxStep: 0.1,
  restBeat: [0.4, 2.4] as const,
} as const;

export interface MaljutRiggedActorConfig {
  readonly rig: string;
  readonly mode: ExtraBonesMode;
  readonly scale?: number;
  readonly speed?: number;
  readonly radius?: number;
  readonly nearRadius?: number;
  readonly clearance?: number;
  readonly reach?: number;
  readonly homeOffset: ReadonlyVec2;
  readonly tint?: string;
  readonly glow?: string;
}

export interface MaljutRiggedActor {
  update(dt: number, hero: ReadonlyVec2): void;
  companion(): MistCompanion;
  dispose(): void;
}

interface WanderState {
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  facing: number;
  wait: number;
}

const X_AXIS: Vector3 = new Vector3(1, 0, 0);
const Y_AXIS: Vector3 = new Vector3(0, 1, 0);
const Z_AXIS: Vector3 = new Vector3(0, 0, 1);

export function additiveSwing(rest: Quaternion, angles: readonly [number, number, number]): Quaternion {
  const [ax, ay, az] = angles;
  const out = rest.clone();
  if (ax !== 0) out.multiply(new ThreeQuaternion().setFromAxisAngle(X_AXIS, ax));
  if (ay !== 0) out.multiply(new ThreeQuaternion().setFromAxisAngle(Y_AXIS, ay));
  if (az !== 0) out.multiply(new ThreeQuaternion().setFromAxisAngle(Z_AXIS, az));
  return out.normalize();
}

function pickTarget(state: WanderState, center: ReadonlyVec2, random: () => number, radius: number, nearRadius: number, clearance: number): void {
  const angle: number = random() * Math.PI * 2;
  const near: number = clearance + random() * Math.max(0, nearRadius - clearance);
  const far: number = nearRadius + random() * Math.max(0, radius - nearRadius);
  const pick: number = random() < MALJUT_RIGGED.crossingShare ? near : far;
  state.targetX = center.x + Math.cos(angle) * pick;
  state.targetZ = center.z + Math.sin(angle) * pick;
}

export function createMaljutRiggedActor(
  scene: Scene,
  library: CharacterLibrary,
  config: MaljutRiggedActorConfig,
  origin: ReadonlyVec2,
  random: () => number = Math.random,
  feather: boolean = false,
): MaljutRiggedActor | null {
  const loaded: LoadedRig | undefined = library.rigs.get(config.rig);
  if (loaded === undefined) return null;

  const scale: number = config.scale ?? 1;
  const speed: number = config.speed ?? MALJUT_RIGGED.speed;
  const radius: number = config.radius ?? MALJUT_RIGGED.radius;
  const nearRadius: number = config.nearRadius ?? MALJUT_RIGGED.nearRadius;
  const clearance: number = config.clearance ?? MALJUT_RIGGED.clearance;
  const reach: number = config.reach ?? MALJUT_RIGGED.reach;
  const homeOffset: ReadonlyVec2 = config.homeOffset;

  const view: ActorView = createActorView(
    instantiateRig(loaded, library, { tint: config.tint ?? '#ffffff', glow: config.glow ?? '#f0c070', ghost: null, feather }, 'together', true),
    scale,
    Math.PI,
    ACTOR.friendlyHover,
  );
  view.rig.setWear([], []);
  view.prime();
  scene.add(view.rig.root);

  const center: Vec2 = { x: origin.x + homeOffset.x, z: origin.z + homeOffset.z };
  const state: WanderState = { x: center.x + radius * 0.35, z: center.z, targetX: center.x - radius * 0.3, targetZ: center.z + radius * 0.25, facing: Math.PI, wait: 0 };
  pickTarget(state, center, random, radius, nearRadius, clearance);

  const mode: ExtraBonesMode = config.mode;
  const extraNames: readonly string[] = mode === 'loco' ? ['feather_01', 'feather_02'] : ['wing_01_l', 'wing_01_r', 'wing_02_l', 'wing_02_r', 'wing_03_l', 'wing_03_r', 'tail_01', 'tail_02', 'tail_03'];
  const restQuats: Map<string, Quaternion> = new Map<string, Quaternion>();
  for (const name of extraNames) {
    const bone = findNode(view.rig.root, name);
    if (bone === undefined) continue;
    restQuats.set(name, bone.quaternion.clone());
  }

  let phase: number = 0;
  let heroX: number = origin.x;
  let heroZ: number = origin.z;


  function applyExtra(dt: number, moving: boolean): void {
    if (restQuats.size === 0) return;
    phase += dt * extraRate(mode, moving);
    const pose = extraBonesPose(mode, phase, moving);
    for (const [name, rest] of restQuats) {
      const bone = findNode(view.rig.root, name);
      const angles = pose[name];
      if (bone === undefined || angles === undefined) continue;
      bone.quaternion.copy(additiveSwing(rest, angles));
    }
  }

  return {
    update(dt: number, hero: ReadonlyVec2): void {
      heroX = hero.x;
      heroZ = hero.z;
      const step: number = Math.min(MALJUT_RIGGED.maxStep, Math.max(0, dt));
      let movedX: number = 0;
      let movedZ: number = 0;
      if (state.wait > 0) {
        state.wait = Math.max(0, state.wait - step);
      } else {
        let dx: number = state.targetX - state.x;
        let dz: number = state.targetZ - state.z;
        let distance: number = Math.hypot(dx, dz);
        if (distance <= reach) {
          state.wait = random() < 0.4 ? 0.4 + random() * 2.2 : 0;
          pickTarget(state, center, random, radius, nearRadius, clearance);
          dx = state.targetX - state.x;
          dz = state.targetZ - state.z;
          distance = Math.hypot(dx, dz);
        }
        if (state.wait <= 0 && distance > 1e-6) {
          const travel: number = Math.min(speed * step, distance);
          let nextX: number = state.x + (dx / distance) * travel;
          let nextZ: number = state.z + (dz / distance) * travel;
          if (Math.hypot(nextX - hero.x, nextZ - hero.z) < clearance) {
            const relX: number = state.x - hero.x;
            const relZ: number = state.z - hero.z;
            const here: number = Math.atan2(relZ, relX);
            const ring: number = Math.max(clearance, Math.hypot(relX, relZ));
            let sweep: number = Math.atan2(state.targetZ - hero.z, state.targetX - hero.x) - here;
            while (sweep > Math.PI) sweep -= Math.PI * 2;
            while (sweep < -Math.PI) sweep += Math.PI * 2;
            const way: number = sweep >= 0 ? 1 : -1;
            const along: number = here + way * (travel / ring);
            nextX = hero.x + Math.cos(along) * ring;
            nextZ = hero.z + Math.sin(along) * ring;
          }
          movedX = nextX - state.x;
          movedZ = nextZ - state.z;
          state.x = nextX;
          state.z = nextZ;
          state.facing = Math.atan2(movedX, movedZ);
        }
      }
      const relX: number = state.x - hero.x;
      const relZ: number = state.z - hero.z;
      const apart: number = Math.hypot(relX, relZ);
      if (apart < clearance) {
        const angle: number = apart > 1e-6 ? Math.atan2(relZ, relX) : state.facing;
        const shovedX: number = hero.x + Math.cos(angle) * clearance;
        const shovedZ: number = hero.z + Math.sin(angle) * clearance;
        movedX += shovedX - state.x;
        movedZ += shovedZ - state.z;
        state.x = shovedX;
        state.z = shovedZ;
        state.facing = Math.atan2(movedX, movedZ);
      }
      const moving: boolean = step > 0 && Math.hypot(movedX, movedZ) > 1e-5;
      const pose: ActorPose = { pos: { x: state.x, z: state.z }, facing: state.facing, motion: moving ? 'stride' : 'still', gait: moving ? Math.hypot(movedX, movedZ) / step : 0, knockTime: 0, busy: false, held: false, beat: null, deadTime: 0 };
      view.sync(step, pose, { rise: 1, floor: 0, turnRate: ACTOR.turnRate, seen: true });
      applyExtra(step, moving);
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
