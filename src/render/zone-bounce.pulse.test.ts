import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, ZoneDef } from '../../sim/content/types.ts';
import { createZoneBounce, isVolcanicZone, ZONE_BOUNCE, ZONE_BOUNCE_UNIFORMS } from './zone-bounce.ts';
import type { ZoneBounce } from './zone-bounce.ts';

const content: Content = loadContent();

function requireZone(id: string): ZoneDef {
  const zone: ZoneDef | undefined = content.zones.get(id);
  assert.ok(zone !== undefined, `missing zone ${id}`);
  return zone;
}

void test('volcanic zones gently breathe bounce light while non-volcanic zones hold steady at 1', async (): Promise<void> => {
  const lava: ZoneDef = requireZone('lava_depths');
  const hideout: ZoneDef = requireZone('hideout');
  assert.equal(isVolcanicZone(content, lava), true);
  assert.equal(isVolcanicZone(content, hideout), false);

  const bounce: ZoneBounce = createZoneBounce(content, lava, { useWorker: false });
  assert.ok((await bounce.ready) !== null);
  bounce.update(10);
  const cycle: number = (Math.PI * 2) / ZONE_BOUNCE.volcanicPulseRate;
  const baseTime: number = Math.ceil((10 + ZONE_BOUNCE.arrivalSeconds) / cycle) * cycle;
  const peakTime: number = baseTime + Math.PI / (2 * ZONE_BOUNCE.volcanicPulseRate);
  const troughTime: number = baseTime + (3 * Math.PI) / (2 * ZONE_BOUNCE.volcanicPulseRate);
  bounce.update(peakTime);
  const high: number = ZONE_BOUNCE_UNIFORMS.uBounceStrength.value;
  bounce.update(troughTime);
  const low: number = ZONE_BOUNCE_UNIFORMS.uBounceStrength.value;
  assert.ok(high <= 1 + 1e-6 && high >= 1 - 1e-6, `expected peak at 1, got ${high}`);
  assert.ok(low < 1 && low >= 1 - 2 * ZONE_BOUNCE.volcanicPulseDepth - 1e-6, `expected trough near ${1 - 2 * ZONE_BOUNCE.volcanicPulseDepth}, got ${low}`);
  assert.ok(high - low > ZONE_BOUNCE.volcanicPulseDepth);
  bounce.dispose();
});
