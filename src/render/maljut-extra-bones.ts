export type ExtraBonesMode = 'loco' | 'satan';

export type BoneAngles = readonly [number, number, number];

export const EXTRA_BONES = {
  loco: ['feather_01', 'feather_02'],
  satan: ['wing_01_l', 'wing_01_r', 'wing_02_l', 'wing_02_r', 'wing_03_l', 'wing_03_r', 'tail_01', 'tail_02', 'tail_03'],
} as const;

export const EXTRA_BONES_RATE = {
  locoRate: 5.2,
  satanMovingRate: 7.5,
  satanIdleRate: 2.4,
  featherAmpMoving: 0.55,
  featherAmpIdle: 0.22,
  wingAmpMoving: 0.42,
  wingAmpIdle: 0.14,
  tailAmpMoving: 0.3,
  tailAmpIdle: 0.12,
} as const;

function zero(): BoneAngles {
  return [0, 0, 0];
}

export function extraBonesPose(mode: ExtraBonesMode, phase: number, moving: boolean): Readonly<Record<string, BoneAngles>> {
  const pose: Record<string, BoneAngles> = {};
  if (mode === 'loco') {
    const amp: number = moving ? EXTRA_BONES_RATE.featherAmpMoving : EXTRA_BONES_RATE.featherAmpIdle;
    const swing: number = Math.sin(phase);
    const flutter: number = Math.sin(phase * 1.7 + 0.4);
    pose['feather_01'] = [amp * swing * 0.45, 0, amp * flutter * 0.3];
    pose['feather_02'] = [amp * 0.8 * Math.sin(phase - 0.45), 0, amp * 0.55 * Math.sin(phase * 1.7 - 0.25)];
    return pose;
  }
  const amp: number = moving ? EXTRA_BONES_RATE.wingAmpMoving : EXTRA_BONES_RATE.wingAmpIdle;
  const flap: number = amp * Math.sin(phase);
  const lag1: number = amp * 0.55 * Math.sin(phase - 0.45);
  const lag2: number = amp * 0.3 * Math.sin(phase - 0.9);
  pose['wing_01_l'] = [0, 0, flap];
  pose['wing_01_r'] = [0, 0, -flap];
  pose['wing_02_l'] = [0, 0, -lag1];
  pose['wing_02_r'] = [0, 0, lag1];
  pose['wing_03_l'] = [0, 0, lag2];
  pose['wing_03_r'] = [0, 0, -lag2];
  const tailAmp: number = moving ? EXTRA_BONES_RATE.tailAmpMoving : EXTRA_BONES_RATE.tailAmpIdle;
  const tailPhase: number = phase * 0.55;
  pose['tail_01'] = [tailAmp * Math.sin(tailPhase), 0, tailAmp * 0.55 * Math.sin(tailPhase * 0.5 + 0.3)];
  pose['tail_02'] = [tailAmp * 0.75 * Math.sin(tailPhase - 0.4), 0, tailAmp * 0.4 * Math.sin(tailPhase * 0.5 - 0.1)];
  pose['tail_03'] = [tailAmp * 0.55 * Math.sin(tailPhase - 0.8), 0, tailAmp * 0.3 * Math.sin(tailPhase * 0.5 - 0.4)];
  for (const name of EXTRA_BONES.satan) if (pose[name] === undefined) pose[name] = zero();
  return pose;
}

export function extraRate(mode: ExtraBonesMode, moving: boolean): number {
  if (mode === 'loco') return EXTRA_BONES_RATE.locoRate;
  return moving ? EXTRA_BONES_RATE.satanMovingRate : EXTRA_BONES_RATE.satanIdleRate;
}
