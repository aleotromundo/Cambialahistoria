import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, ZoneDef } from '../../sim/content/types.ts';
import { zoneModels } from './zone-assets.ts';

const content: Content = loadContent();

void test('the hideout keeps Satan above the existing native campfire', (): void => {
  const hideout: ZoneDef | undefined = content.zones.get('hideout');
  if (hideout === undefined) throw new Error('hideout zone is missing');
  const satan = hideout.props.find((prop): boolean => prop.prop === 'satan_podium');
  if (satan === undefined) throw new Error('Satan is missing from the hideout podium');
  const definition = content.props.get(satan.prop);
  if (definition === undefined) throw new Error('Satan podium prop is missing');
  assert.equal(satan.x, 24);
  assert.equal(satan.z, 20);
  assert.equal(satan.y, 3.571);
  assert.equal(definition.model, 'models/creatures/satan.glb');
  assert.equal(definition.scale, 3.57);
  const campfires = hideout.props.filter((prop): boolean => prop.prop === 'campfire_wide');
  assert.equal(campfires.length, 1);
  const campfire = campfires[0];
  if (campfire === undefined) throw new Error('the existing campfire is missing');
  assert.equal(campfire.x, 24);
  assert.equal(campfire.z, 20);
  assert.equal(campfire.y, 0);
  assert.ok(zoneModels(content, hideout).has(definition.model));
  assert.ok(zoneModels(content, hideout).has('models/props/fire_pit.glb'));
  assert.equal(hideout.props.some((prop): boolean => prop.prop === 'hideout_podium'), false);
  assert.equal(hideout.props.some((prop): boolean => prop.prop === 'still_figure_podium'), false);
  assert.equal(hideout.props.some((prop): boolean => prop.prop === 'still_figure_bowed_podium'), false);
});
