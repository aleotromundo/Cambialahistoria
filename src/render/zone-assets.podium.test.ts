import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, ZoneDef } from '../../sim/content/types.ts';
import { zoneModels } from './zone-assets.ts';

const content: Content = loadContent();

void test('the hideout podium places Satan on its lower-right step', (): void => {
  const hideout: ZoneDef | undefined = content.zones.get('hideout');
  if (hideout === undefined) throw new Error('hideout zone is missing');
  const satan = hideout.props.find((prop): boolean => prop.prop === 'satan_podium');
  if (satan === undefined) throw new Error('Satan is missing from the hideout podium');
  const definition = content.props.get(satan.prop);
  if (definition === undefined) throw new Error('Satan podium prop is missing');
  assert.equal(satan.x, 29.3);
  assert.equal(satan.z, 40);
  assert.equal(satan.y, 3.571);
  assert.equal(definition.model, 'models/creatures/satan-rigged.glb');
  assert.equal(definition.scale, 3.57);
  assert.ok(zoneModels(content, hideout).has(definition.model));
  assert.ok(hideout.props.some((prop): boolean => prop.prop === 'still_figure_podium' && prop.x === 18.7));
  assert.ok(hideout.props.some((prop): boolean => prop.prop === 'still_figure_bowed_podium' && prop.x === 24));
});
