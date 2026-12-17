import assert from 'node:assert/strict';
import { test } from 'node:test';
import { surface } from './parse-surface.ts';

const PLAIN: Readonly<Record<string, unknown>> = { id: 'mire', color: 'textures/mud.jpg', normal: null, orm: null, metres: 4, tint: '#4b6e36', roughness: 0.3, metalness: 0, normalScale: 0.3, spill: 2 };

void test('a hazard hurts monsters unless it says it spares them', (): void => {
  assert.equal(surface({ ...PLAIN, heat: { skill: 'swamp_venom', lifeShare: 0.03 } }, 'surfaces[0]').heat?.hurtsMonsters, true);
  assert.equal(surface({ ...PLAIN, heat: { skill: 'swamp_venom', lifeShare: 0.03, hurtsMonsters: false } }, 'surfaces[0]').heat?.hurtsMonsters, false);
});
