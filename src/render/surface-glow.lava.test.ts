import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, SurfaceDef } from '../../sim/content/types.ts';
import { unsafeGlsl } from '../../test/glsl-support.ts';
import { glowLayerFunction } from './floor-material.ts';
import { glowFragment } from './surface-glow.ts';

void test('mapped volcanic lava surfaces emit safe GLSL with ridged crust plates and layered-floor rewrites', (): void => {
  const content: Content = loadContent();
  for (const id of ['lava', 'molten', 'vent_ground']) {
    const surface: SurfaceDef | undefined = content.surfaces.get(id);
    assert.ok(surface !== undefined && surface.glow !== null, `missing glowing surface ${id}`);
    const fragment: string = glowFragment(surface.glow);
    assert.deepEqual(unsafeGlsl(fragment), []);
    assert.match(fragment, /groundFbm\( glowPlateUv \)/);
    assert.match(fragment, /glowCollar/);
    assert.doesNotMatch(fragment, /glowPlates\(|glowRiver/);
    const layered: string = glowLayerFunction(0, surface.glow);
    assert.deepEqual(unsafeGlsl(layered), []);
    assert.match(layered, /floorMap\( glowFlowUv, layerId \)/);
    assert.match(layered, /albedo \*=/);
    assert.match(layered, /glow \+=/);
  }
});
