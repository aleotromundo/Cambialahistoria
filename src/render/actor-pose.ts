import type { AnimationClip, Box3, Color } from 'three';
import type { ReadonlyVec2 } from '../../sim/math.ts';
import type { Motion } from '../../sim/world/types.ts';
import type { RigInstance } from './character-loader.ts';
import type { SpinPose } from './spin-view.ts';
import type { WakePose } from './wake-pose.ts';

export interface ActorPose {
  readonly flightTime?: number;
  readonly pos: ReadonlyVec2;
  readonly facing: number;
  readonly motion: Motion;
  readonly gait: number;
  readonly knockTime: number;
  readonly busy: boolean;
  readonly held: boolean;
  readonly beat: number | null;
  readonly deadTime: number;
}

export interface SyncOptions {
  readonly rise: number;
  readonly floor: number;
  readonly turnRate: number;
  readonly seen: boolean;
  readonly runningLean?: boolean;
  readonly sink?: number;
  readonly reducePhysiqueMotion?: boolean;
}

export interface ActorView {
  readonly rig: RigInstance;
  readonly height: number;
  sync(dt: number, actor: ActorPose, options: SyncOptions): void;
  setShadowOpacity(amount: number): void;
  startAction(animation: string, windup: number, recovery: number): boolean;
  setEdge(amount: number): void;
  interrupt(): void;
  hit(color: Color, strength: number, stagger: boolean): void;
  glance(span: number): void;
  flinch(span: number): void;
  die(): void;
  standDown(): void;
  revive(): void;
  detach(): void;
  wake(pose: WakePose | null): void;
  setHover(hovered: boolean): void;
  face(facing: number): void;
  spin(pose: SpinPose): void;
  bounds(out: Box3): void;
  prime(): void;
  dispose(): void;
}
