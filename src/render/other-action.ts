import type { Content, SkillDef } from '../../sim/content/types.ts';
import type { VfxShadow } from '../../sim/content/vfx-types.ts';
import type { Vec2 } from '../../sim/math.ts';
import { facingOf } from '../../sim/math.ts';
import { glidesWith } from '../../sim/world/momentum.ts';
import type { ActionState, Motion } from '../../sim/world/types.ts';
import type { HideoutFxPayload } from '../hideout/fx-protocol.ts';
import type { TrackPose } from './other-track.ts';

export const OTHER_ACTION = {
  maxQueue: 64,
  maxDelayMs: 1800,
  minActionSec: 0.2,
  blinkShadeSec: 0.25,
  spinFullTurn: Math.PI * 2,
  travelSlackSec: 0.3,
  channelSlackSec: 0.5,
  maxChannelSec: 30,
  chargeSlackSec: 0.4,
} as const;

interface QueuedFx {
  readonly at: number;
  readonly deadline: number;
  readonly fx: HideoutFxPayload;
}

export type ActionCue =
  | { readonly kind: 'start'; readonly animation: string; readonly windup: number; readonly recovery: number }
  | { readonly kind: 'stand_down' }
  | { readonly kind: 'interrupt' };

export interface ChargeCue {
  readonly skill: SkillDef;
  readonly direction: Vec2;
  readonly charge: number;
}

export interface OtherActionState {
  readonly queue: QueuedFx[];
  action: ActionState | null;
  serial: number;
  ttl: number;
  facing: number | null;
  blinkShade: VfxShadow | null;
  blinkShadeLeft: number;
}

export interface SteppedOtherAction {
  readonly due: readonly HideoutFxPayload[];
  readonly cues: readonly ActionCue[];
  readonly action: ActionState | null;
  readonly facing: number;
  readonly motion: Motion;
  readonly busy: boolean;
  readonly flightTime?: number;
  readonly shadow: VfxShadow | null;
  readonly spinning: boolean;
  readonly charging: ChargeCue | null;
}

export function createOtherActionState(): OtherActionState {
  return { queue: [], action: null, serial: 0, ttl: 0, facing: null, blinkShade: null, blinkShadeLeft: 0 };
}

export function resetOtherAction(state: OtherActionState): void {
  state.queue.length = 0;
  state.action = null;
  state.serial += 1;
  state.ttl = 0;
  state.facing = null;
  state.blinkShade = null;
  state.blinkShadeLeft = 0;
}

export function actionCueOf(state: OtherActionState): ActionCue | null {
  const action: ActionState | null = state.action;
  if (action === null) return null;
  if (action.skill.press?.type === 'travel') return { kind: 'stand_down' };
  const windup: number = Math.max(0, action.windup - action.elapsed);
  const total: number = action.windup + action.recovery;
  const recovery: number = Math.max(0.05, total - action.elapsed - windup);
  return { kind: 'start', animation: action.skill.animation, windup, recovery };
}

export function queueOtherFx(state: OtherActionState, at: number, now: number, fx: HideoutFxPayload): void {
  if (state.queue.length >= OTHER_ACTION.maxQueue) state.queue.shift();
  state.queue.push({ at, deadline: now + OTHER_ACTION.maxDelayMs, fx });
}

function unitDir(x: number, z: number): Vec2 {
  const length: number = Math.hypot(x, z);
  return length < 1e-4 ? { x: 0, z: 1 } : { x: x / length, z: z / length };
}

function makeAction(skill: SkillDef, direction: Vec2, windup: number, recovery: number): { readonly action: ActionState; readonly ttl: number } {
  const press = skill.press;
  const dashDuration: number = skill.delivery.type === 'dash' ? skill.delivery.duration : 0;
  const travelSpeed: number = skill.delivery.type === 'dash' && dashDuration > 0 ? skill.delivery.distance / dashDuration : 0;
  let phase: ActionState['phase'] = 'windup';
  let timeLeft: number = windup;
  let ttl: number = Math.max(OTHER_ACTION.minActionSec, windup + recovery);
  if (press?.type === 'channel') {
    phase = windup > 0 ? 'windup' : 'channel';
    timeLeft = windup > 0 ? windup : press.interval;
    ttl = Math.min(OTHER_ACTION.maxChannelSec, press.max) + OTHER_ACTION.channelSlackSec;
  } else if (press?.type === 'travel') {
    phase = 'channel';
    timeLeft = press.max;
    ttl = press.max + OTHER_ACTION.travelSlackSec;
  } else if (press?.type === 'charge') {
    phase = 'windup';
    timeLeft = press.max;
    ttl = press.max + recovery + OTHER_ACTION.chargeSlackSec;
  } else if (windup <= 0) {
    phase = 'recovery';
    timeLeft = Math.max(dashDuration, recovery);
    ttl = Math.max(OTHER_ACTION.minActionSec, dashDuration, recovery);
  }
  const action: ActionState = {
    skill,
    phase,
    timeLeft,
    windup,
    recovery,
    direction,
    target: null,
    travelSpeed,
    travelLeft: dashDuration,
    slot: null,
    elapsed: 0,
    goal: null,
    turned: 0,
    steeredAt: 0,
  };
  return { action, ttl };
}

function activeShadow(state: OtherActionState): VfxShadow | null {
  if (state.blinkShade !== null && state.blinkShadeLeft > 0) return state.blinkShade;
  const action: ActionState | null = state.action;
  if (action === null) return null;
  if (action.skill.delivery.type === 'blink') return action.skill.vfx.shadow;
  if (action.skill.delivery.type === 'dash' && action.travelLeft > 0) return action.skill.vfx.shadow;
  return null;
}

function advanceAction(state: OtherActionState, dt: number): void {
  if (state.blinkShadeLeft > 0) {
    state.blinkShadeLeft = Math.max(0, state.blinkShadeLeft - dt);
    if (state.blinkShadeLeft <= 0) state.blinkShade = null;
  }
  const action: ActionState | null = state.action;
  if (action === null) return;
  action.elapsed += dt;
  state.ttl -= dt;
  if (action.travelLeft > 0) action.travelLeft = Math.max(0, action.travelLeft - dt);
  const press = action.skill.press;
  if (press?.type === 'channel') {
    if (action.phase === 'windup') {
      action.timeLeft -= dt;
      if (action.timeLeft <= 0) {
        action.phase = 'channel';
        action.timeLeft = press.interval;
      }
    }
    if (action.phase === 'channel' && glidesWith(press) && press.interval > 0) {
      action.turned += (OTHER_ACTION.spinFullTurn / press.interval) * dt;
    }
  } else if (press?.type === 'travel') {
    action.timeLeft = Math.max(0, action.timeLeft - dt);
  } else if (press?.type !== 'charge') {
    action.timeLeft -= dt;
    if (action.phase === 'windup' && action.timeLeft <= 0) {
      action.phase = 'recovery';
      action.timeLeft = Math.max(action.travelLeft, action.recovery);
    }
  }
  if (state.ttl <= 0) {
    state.action = null;
    state.ttl = 0;
    state.facing = null;
  }
}

export function stepOtherAction(
  state: OtherActionState,
  content: Content,
  dt: number,
  head: number,
  idle: boolean,
  now: number,
  pose: TrackPose,
): SteppedOtherAction {
  advanceAction(state, dt);
  const due: HideoutFxPayload[] = [];
  const cues: ActionCue[] = [];
  while (state.queue.length > 0) {
    const next: QueuedFx | undefined = state.queue[0];
    if (next === undefined || (!idle && next.at > head && now < next.deadline)) break;
    state.queue.shift();
    const fx: HideoutFxPayload = next.fx;
    due.push(fx);
    switch (fx.kind) {
      case 'skill_start': {
        const base: SkillDef | undefined = content.skills.get(fx.skill);
        if (base === undefined) break;
        const skill: SkillDef = fx.anim === undefined ? base : { ...base, animation: fx.anim };
        const dir: Vec2 = unitDir(fx.dirX, fx.dirZ);
        const built = makeAction(skill, dir, fx.windup, fx.recovery);
        state.action = built.action;
        state.serial += 1;
        state.ttl = built.ttl;
        state.facing = facingOf(dir);
        if (skill.press?.type === 'travel') cues.push({ kind: 'stand_down' });
        else cues.push({ kind: 'start', animation: skill.animation, windup: fx.windup, recovery: fx.recovery });
        break;
      }
      case 'skill_impact': {
        const current: ActionState | null = state.action;
        if (current !== null && current.skill.id === fx.skill && current.skill.press?.type === 'charge') {
          current.phase = 'recovery';
          current.timeLeft = current.recovery;
          state.ttl = Math.max(OTHER_ACTION.minActionSec, current.recovery);
        }
        break;
      }
      case 'action_end': {
        if (fx.reason === 'interrupt') {
          state.action = null;
          state.serial += 1;
          state.ttl = 0;
          state.facing = null;
          cues.push({ kind: 'interrupt' });
        } else if (state.action !== null && (fx.skill === undefined || state.action.skill.id === fx.skill)) {
          state.action = null;
          state.serial += 1;
          state.ttl = 0;
          state.facing = null;
        }
        break;
      }
      case 'blink': {
        const skill: SkillDef | undefined = content.skills.get(fx.skill);
        if (skill?.vfx.shadow !== undefined && skill.vfx.shadow !== null) {
          state.blinkShade = skill.vfx.shadow;
          state.blinkShadeLeft = OTHER_ACTION.blinkShadeSec;
        }
        state.facing = fx.facing;
        break;
      }
      case 'beam':
      case 'chain':
      case 'projectile':
      case 'area':
      case 'summon':
      case 'flask':
      case 'level_up':
      case 'portal':
        break;
    }
  }
  const action: ActionState | null = state.action;
  const press = action?.skill.press ?? null;
  const strafing: boolean = pose.moving && press?.type === 'channel' && press.strafe === true;
  const spinning: boolean = action !== null && press?.type === 'channel' && glidesWith(press) && action.phase !== 'recovery';
  const dashing: boolean = action !== null && action.skill.delivery.type === 'dash' && action.travelLeft > 0;
  const flying: boolean = action !== null && press?.type === 'travel' && action.skill.vfx.style === 'firebird';
  const charging: ChargeCue | null = action !== null && action.phase === 'windup' && press?.type === 'charge'
    ? { skill: action.skill, direction: action.direction, charge: press.max > 0 ? Math.min(1, action.elapsed / press.max) : 1 }
    : null;
  const useAimFacing: boolean = state.facing !== null && action !== null && !strafing && !flying && !spinning;
  const motion: Motion = dashing ? 'dash' : pose.moving ? 'stride' : 'still';
  return {
    due,
    cues,
    action,
    facing: useAimFacing && state.facing !== null ? state.facing : pose.facing,
    motion,
    busy: action !== null && !strafing && !flying,
    ...(flying && action !== null ? { flightTime: action.elapsed } : {}),
    shadow: activeShadow(state),
    spinning,
    charging,
  };
}
