import { t } from '../../sim/text/translate.ts';

export const DPS_METER = {
  shortMs: 5_000,
  mediumMs: 30_000,
  msPerSecond: 1_000,
  minMapSeconds: 1,
  compactAt: 1_000,
  wholeCompactAt: 100_000,
} as const;

export interface DpsReading {
  readonly short: number;
  readonly medium: number;
  readonly map: number;
}

export interface DpsMeter {
  record(now: number, amount: number): void;
  reset(): void;
  reading(now: number): DpsReading | null;
}

interface Sample {
  readonly at: number;
  readonly amount: number;
}

export function formatDps(value: number): string {
  if (!(value > 0) || !Number.isFinite(value)) return '0';
  if (value >= DPS_METER.wholeCompactAt) return `${String(Math.round(value / DPS_METER.compactAt))}k`;
  if (value >= DPS_METER.compactAt) return `${(value / DPS_METER.compactAt).toFixed(1)}k`;
  return String(Math.round(value));
}

export function describeDps(reading: DpsReading): string {
  return t('DPS {short} / {medium} / {map}', {
    short: formatDps(reading.short),
    medium: formatDps(reading.medium),
    map: formatDps(reading.map),
  });
}

export function createDpsMeter(): DpsMeter {
  const samples: Sample[] = [];
  let mapTotal: number = 0;
  let mapStartedAt: number | null = null;

  const prune = (now: number): void => {
    const cutoff: number = now - DPS_METER.mediumMs;
    let keepFrom: number = 0;
    while (keepFrom < samples.length) {
      const sample: Sample | undefined = samples[keepFrom];
      if (sample === undefined || sample.at >= cutoff) break;
      keepFrom += 1;
    }
    if (keepFrom > 0) samples.splice(0, keepFrom);
  };

  return {
    record(now: number, amount: number): void {
      if (!(amount > 0) || !Number.isFinite(amount)) return;
      mapStartedAt ??= now;
      mapTotal += amount;
      samples.push({ at: now, amount });
      prune(now);
    },
    reset(): void {
      samples.length = 0;
      mapTotal = 0;
      mapStartedAt = null;
    },
    reading(now: number): DpsReading | null {
      if (mapStartedAt === null || mapTotal <= 0) return null;
      prune(now);
      const shortCutoff: number = now - DPS_METER.shortMs;
      let shortSum: number = 0;
      let mediumSum: number = 0;
      for (const sample of samples) {
        mediumSum += sample.amount;
        if (sample.at >= shortCutoff) shortSum += sample.amount;
      }
      const elapsedSeconds: number = Math.max(DPS_METER.minMapSeconds, (now - mapStartedAt) / DPS_METER.msPerSecond);
      return {
        short: shortSum / (DPS_METER.shortMs / DPS_METER.msPerSecond),
        medium: mediumSum / (DPS_METER.mediumMs / DPS_METER.msPerSecond),
        map: mapTotal / elapsedSeconds,
      };
    },
  };
}
