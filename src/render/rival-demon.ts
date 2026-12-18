import type { ActorView } from './actor-view.ts';

const RIVAL_DEMONS: WeakSet<ActorView> = new WeakSet<ActorView>();

function demonAction(animation: string): string {
  if (animation.startsWith('attack')) return 'attack';
  if (animation.startsWith('slam')) return 'slam_charged';
  if (animation.startsWith('cast') || animation.startsWith('shoot')) return 'cast';
  if (animation === 'throw') return 'throw';
  return animation;
}

export function withRivalDemon(view: ActorView): ActorView {
  const wrapped: ActorView = {
    ...view,
    startAction: (animation: string, windup: number, recovery: number): boolean => view.startAction(demonAction(animation), windup, recovery),
  };
  RIVAL_DEMONS.add(wrapped);
  return wrapped;
}

export function isRivalDemon(view: ActorView): boolean {
  return RIVAL_DEMONS.has(view);
}
