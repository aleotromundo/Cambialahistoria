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
import { maljutStepAroundHero } from './maljut-avoidance.ts';

export const MALJUT_RIGGED = {
  zone: 'portal_world',
  speed: 4.6,
  radius: 18,
  visibilityLeash: 20,
  reach: 0.75,
  maxStep: 0.1,
  restBeat: [0.4, 2.4] as const,
} as const;

export interface MaljutRiggedActorConfig {
  readonly rig: string;
  readonly mode: ExtraBonesMode;
  readonly scale?: number;
  readonly speed?: number;
  readonly radius?: number;
  readonly reach?: number;
  readonly homeOffset: ReadonlyVec2;
  readonly tint?: string;
  readonly glow?: string;
}

export interface MaljutRiggedActor {
  update(dt: number, hero: ReadonlyVec2): void;
  face(at: ReadonlyVec2): void;
  seek(at: ReadonlyVec2): void;
  stay(at: ReadonlyVec2): void;
  release(): void;
  play(action: string): boolean;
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

function pickTarget(state: WanderState, center: ReadonlyVec2, random: () => number, radius: number): void {
  const angle: number = random() * Math.PI * 2;
  const pick: number = Math.sqrt(random()) * radius;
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
  pickTarget(state, center, random, radius);

  const mode: ExtraBonesMode = config.mode;
  const extraNames: readonly string[] = mode === 'loco' ? ['feather_01', 'feather_02'] : ['wing_01_l', 'wing_01_r', 'wing_02_l', 'wing_02_r', 'wing_03_l', 'wing_03_r', 'tail_01', 'tail_02', 'tail_03'];
  const restQuats: Map<string, Quaternion> = new Map<string, Quaternion>();
  for (const name of extraNames) {
    const bone = findNode(view.rig.root, name);
    if (bone === undefined) continue;
    restQuats.set(name, bone.quaternion.clone());
  }

  let phase: number = 0;
  let actLeft: number = 0;
  let held: boolean = false;
  let returning: boolean = false;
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
      const anchor: Vec2 = { x: hero.x + homeOffset.x, z: hero.z + homeOffset.z };
      const distanceFromAnchor: number = Math.hypot(state.x - anchor.x, state.z - anchor.z);
      if (returning && distanceFromAnchor <= MALJUT_RIGGED.reach) returning = false;
      if (!held && !returning && distanceFromAnchor > MALJUT_RIGGED.visibilityLeash) {
        center.x = anchor.x;
        center.z = anchor.z;
        state.targetX = anchor.x;
        state.targetZ = anchor.z;
        state.wait = 0;
        returning = true;
      }
      const step: number = Math.min(MALJUT_RIGGED.maxStep, Math.max(0, dt));
      if (held) {
        if (actLeft > 0) actLeft = Math.max(0, actLeft - step);
        const still: ActorPose = { pos: { x: state.x, z: state.z }, facing: state.facing, motion: 'still', gait: 0, knockTime: 0, busy: actLeft > 0, held: false, beat: null, deadTime: 0 };
        view.sync(step, still, { rise: 1, floor: 0, turnRate: ACTOR.turnRate, seen: true });
        applyExtra(step, false);
        return;
      }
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
          pickTarget(state, center, random, radius);
          dx = state.targetX - state.x;
          dz = state.targetZ - state.z;
          distance = Math.hypot(dx, dz);
        }
        if (state.wait <= 0 && distance > 1e-6) {
          const travel: number = Math.min(speed * step, distance);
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
      if (actLeft > 0) actLeft = Math.max(0, actLeft - step);
      const moving: boolean = step > 0 && Math.hypot(movedX, movedZ) > 1e-5;
      const pose: ActorPose = { pos: { x: state.x, z: state.z }, facing: state.facing, motion: moving ? 'stride' : 'still', gait: moving ? Math.hypot(movedX, movedZ) / step : 0, knockTime: 0, busy: actLeft > 0, held: false, beat: null, deadTime: 0 };
      view.sync(step, pose, { rise: 1, floor: 0, turnRate: ACTOR.turnRate, seen: true });
      applyExtra(step, moving);
    },
    face(at: ReadonlyVec2): void {
      state.facing = Math.atan2(at.x - state.x, at.z - state.z);
      view.face(state.facing);
    },
    seek(at: ReadonlyVec2): void {
      state.targetX = at.x;
      state.targetZ = at.z;
      state.wait = 0;
    },
    stay(at: ReadonlyVec2): void {
      held = true;
      state.facing = Math.atan2(at.x - state.x, at.z - state.z);
      view.face(state.facing);
    },
    release(): void {
      held = false;
      state.wait = 0;
    },
    play(action: string): boolean {
      const started: boolean = view.startAction(action, 0, 0.45);
      if (started) actLeft = 0.9;
      return started;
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
