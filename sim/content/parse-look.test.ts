import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_GRADE, DEFAULT_HAZE, zoneGrade, zoneHaze } from './parse-look.ts';

void test('a zone with no grade or haze takes the defaults, and the haze takes the zone sky colour', (): void => {
  assert.deepEqual(zoneGrade(undefined, 'zone'), DEFAULT_GRADE);
  assert.deepEqual(zoneHaze(undefined, '#112233', 'zone'), { color: '#112233', ...DEFAULT_HAZE });
});

void test('a zone overrides only the fields it names', (): void => {
  const grade = zoneGrade({ contrast: 1.05, shadowTint: '#ffeedd' }, 'zone');
  assert.equal(grade.contrast, 1.05);
  assert.equal(grade.shadowTint, '#ffeedd');
  assert.equal(grade.saturation, DEFAULT_GRADE.saturation);
  const haze = zoneHaze({ density: 0.2, color: '#445566' }, '#000000', 'zone');
  assert.equal(haze.density, 0.2);
  assert.equal(haze.color, '#445566');
  assert.equal(haze.depth, DEFAULT_HAZE.depth);
});

void test('a grade or haze out of range is refused with its path', (): void => {
  assert.throws((): unknown => zoneGrade({ shadowAmount: 2 }, 'zone.grade'), /zone\.grade\.shadowAmount/);
  assert.throws((): unknown => zoneGrade({ shadowTint: 'blue' }, 'zone.grade'), /zone\.grade\.shadowTint/);
  assert.throws((): unknown => zoneHaze({ depth: 0 }, '#000000', 'zone.haze'), /zone\.haze\.depth/);
  assert.throws((): unknown => zoneHaze({ density: -1 }, '#000000', 'zone.haze'), /zone\.haze\.density/);
  assert.throws((): unknown => zoneHaze({ glow: 0.6 }, '#000000', 'zone.haze'), /zone\.haze\.glow/);
});
