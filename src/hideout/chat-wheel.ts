export const CHAT_WHEEL = {
  linePx: 16,
  homeMs: 6000,
  pixelMode: 0,
  lineMode: 1,
  pageMode: 2,
} as const;

export function wheelPixels(deltaY: number, deltaMode: number, pagePx: number): number {
  if (deltaMode === CHAT_WHEEL.lineMode) return deltaY * CHAT_WHEEL.linePx;
  if (deltaMode === CHAT_WHEEL.pageMode) return deltaY * pagePx;
  return deltaY;
}

export interface WheelSpot {
  readonly shown: boolean;
  readonly inside: boolean;
  readonly overChat: boolean;
  readonly overflows: boolean;
  readonly zoom: boolean;
}

export function takesWheel(spot: WheelSpot): boolean {
  return spot.shown && spot.inside && spot.overChat && spot.overflows && !spot.zoom;
}

export interface HomeSpot {
  readonly away: boolean;
  readonly typing: boolean;
  readonly over: boolean;
  readonly selecting: boolean;
}

export type HomeStep = 'stay' | 'wait' | 'home';

export function homeStep(spot: HomeSpot): HomeStep {
  if (!spot.away) return 'stay';
  return spot.typing || spot.over || spot.selecting ? 'wait' : 'home';
}
