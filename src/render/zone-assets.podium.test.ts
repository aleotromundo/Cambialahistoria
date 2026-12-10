import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, ZoneDef } from '../../sim/content/types.ts';
import { zoneModels } from './zone-assets.ts';

const content: Content = loadContent();

void test('the hideout replaces the experimental Satan setup with the illuminated Portal', (): void => {
  const hideout: ZoneDef | undefined = content.zones.get('hideout');
  if (hideout === undefined) throw new Error('hideout zone is missing');

  const portal = hideout.props.find((prop): boolean => prop.prop === 'portal_gate');
  if (portal === undefined) throw new Error('the Portal gate is missing');
  const definition = content.props.get(portal.prop);
  if (definition === undefined) throw new Error('the Portal prop is missing');

  assert.equal(portal.x, 36);
  assert.equal(portal.z, 40);
  assert.equal(definition.model, 'models/world/doorway.glb');
  assert.equal(definition.scale, 1.1);
  assert.equal(definition.light?.form, 'glow');
  const satan = hideout.props.find((prop): boolean => prop.prop === 'satan_rig_test');
  if (satan === undefined) throw new Error('the experimental Satan is missing');
  assert.equal(satan.x, 29.3);
  assert.equal(satan.z, 40);
  assert.ok(hideout.props.some((prop): boolean => prop.prop === 'campfire_wide' && prop.x === 29.3 && prop.z === 40));

  const exit = hideout.exits.find((candidate): boolean => candidate.id === 'portal');
  if (exit === undefined) throw new Error('the Portal exit is missing');
  assert.equal(exit.x, 36);
  assert.equal(exit.z, 40);
  assert.equal(exit.to, 'portal_world');
  assert.equal(exit.toExit, 'hideout');
  assert.ok(zoneModels(content, hideout).has(definition.model));
});

void test('the Portal opens a white cloud world with a return exit', (): void => {
  const portalWorld: ZoneDef | undefined = content.zones.get('portal_world');
  if (portalWorld === undefined) throw new Error('Portal world is missing');

  assert.equal(portalWorld.name, 'Portal');
  assert.equal(portalWorld.kind, 'void');
  assert.equal(portalWorld.void?.wake !== null, true);
  assert.equal(portalWorld.void?.shore, null);
  assert.equal(portalWorld.void.glimpses.length, 5);
  assert.ok(portalWorld.void.glimpses.some((glimpse): boolean => glimpse.pieces.some((piece): boolean => piece.prop === 'portal_gate')));
  assert.ok(portalWorld.void.glimpses.some((glimpse): boolean => glimpse.pieces.some((piece): boolean => piece.prop === 'castle_doorway')));
  assert.equal(portalWorld.ambience.background, '#f8fbff');
  assert.equal(portalWorld.ambience.skyColor, '#ffffff');

  const returnExit = portalWorld.exits.find((candidate): boolean => candidate.id === 'hideout');
  if (returnExit === undefined) throw new Error('Portal return exit is missing');
  assert.equal(returnExit.to, 'hideout');
  assert.equal(returnExit.toExit, 'portal');
});
