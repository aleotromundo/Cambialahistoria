import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDpsMeter, describeDps, DPS_METER, formatDps } from './dps-meter.ts';

void test('dps meter returns null until damage is dealt and computes 5s, 30s, and map averages', (): void => {
  const meter = createDpsMeter();
  assert.equal(meter.reading(10_000), null);

  meter.record(10_000, 0);
  meter.record(10_000, -5);
  assert.equal(meter.reading(10_000), null);

  meter.record(10_000, 100);
  meter.record(12_000, 50);
  const early = meter.reading(12_000);
  assert.ok(early !== null);
  assert.equal(early.short, 150 / 5);
  assert.equal(early.medium, 150 / 30);
  assert.equal(early.map, 150 / 2);

  meter.record(20_000, 250);
  const later = meter.reading(20_000);
  assert.ok(later !== null);
  assert.equal(later.short, 250 / 5);
  assert.equal(later.medium, 400 / 30);
  assert.equal(later.map, 400 / 10);

  const expired = meter.reading(10_000 + DPS_METER.mediumMs + 10_001);
  assert.ok(expired !== null);
  assert.equal(expired.short, 0);
  assert.equal(expired.medium, 0);
  assert.ok(Math.abs(expired.map - 400 / 40.001) < 1e-6);

  meter.reset();
  assert.equal(meter.reading(50_000), null);
});

void test('formatDps and describeDps format compact values for the diagnostic strip', (): void => {
  assert.equal(formatDps(0), '0');
  assert.equal(formatDps(142.4), '142');
  assert.equal(formatDps(1850), '1.9k');
  assert.equal(formatDps(125_400), '125k');
  assert.equal(describeDps({ short: 240, medium: 120, map: 95 }), 'DPS 240 / 120 / 95');
});
