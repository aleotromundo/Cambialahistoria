import { el, setText } from './dom.ts';
import type { DpsMeter, DpsReading } from './dps-meter.ts';
import { createDpsMeter, describeDps } from './dps-meter.ts';
import type { FrameMeter, FrameReading, FrameView } from './frame-meter.ts';
import { createFrameMeter, describeFrames, FRAME_METER } from './frame-meter.ts';

export interface FpsReadout {
  frame(now: number, view: FrameView): void;
  setVisible(visible: boolean): void;
  readInput(source: () => string): void;
  recordDamage(now: number, amount: number): void;
  resetDps(): void;
}

export function createFpsReadout(parent: HTMLElement, tier: () => string): FpsReadout {
  const element: HTMLDivElement = el('div', 'hud-fps', parent);
  const rate: HTMLSpanElement = el('span', 'hud-fps-rate', element);
  const quality: HTMLSpanElement = el('span', 'hud-fps-tier', element);
  const dps: HTMLSpanElement = el('span', 'hud-fps-dps', element);
  const input: HTMLSpanElement = el('span', 'hud-fps-input', element);
  let inputSource: (() => string) | null = null;
  const meter: FrameMeter = createFrameMeter();
  const dpsMeter: DpsMeter = createDpsMeter();
  let visible: boolean = false;
  let shownAt: number = -Infinity;
  return {
    setVisible(next: boolean): void {
      visible = next;
      element.classList.toggle('shown', next);
    },
    readInput(source: () => string): void {
      inputSource = source;
    },
    recordDamage(now: number, amount: number): void {
      dpsMeter.record(now, amount);
    },
    resetDps(): void {
      dpsMeter.reset();
      setText(dps, '', false);
    },
    frame(now: number, view: FrameView): void {
      meter.frame(now, view);
      if (!visible || now - shownAt < FRAME_METER.updateMs) return;
      if (inputSource !== null) setText(input, inputSource(), false);
      const reading: FrameReading | null = meter.reading(now);
      if (reading === null) return;
      shownAt = now;
      setText(rate, describeFrames(reading), false);
      setText(quality, tier(), false);
      const dpsReading: DpsReading | null = dpsMeter.reading(now);
      setText(dps, dpsReading === null ? '' : describeDps(dpsReading), false);
    },
  };
}
