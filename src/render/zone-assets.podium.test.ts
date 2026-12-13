import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, ZoneDef } from '../../sim/content/types.ts';
import { zoneModels } from './zone-assets.ts';

const content: Content = loadContent();

void test('the hideout replaces the experimental Satan setup with the illuminated Maljut', (): void => {
  const hideout: ZoneDef | undefined = content.zones.get('hideout');
  if (hideout === undefined) throw new Error('hideout zone is missing');

  const portal = hideout.props.find((prop): boolean => prop.prop === 'portal_gate');
  if (portal === undefined) throw new Error('the Maljut gate is missing');
  const definition = content.props.get(portal.prop);
  if (definition === undefined) throw new Error('the Maljut prop is missing');

  assert.equal(portal.x, 36);
  assert.equal(portal.z, 40);
  assert.equal(definition.model, 'models/world/doorway.glb');
  assert.equal(definition.scale, 1.1);
  assert.equal(definition.light?.form, 'glow');
  const loco = hideout.props.find((prop): boolean => prop.prop === 'loco_podium');
  if (loco === undefined) throw new Error('El Loco podium figure is missing');
  assert.equal(loco.x, 29.3);
  assert.equal(loco.z, 40);
  const locoDefinition = content.props.get('loco_podium');
  if (locoDefinition === undefined) throw new Error('El Loco prop is missing');
  assert.equal(locoDefinition.model, 'models/creatures/loco.glb');
  assert.equal(hideout.props.find((prop): boolean => prop.prop === 'satan_rig_test'), undefined);
  assert.ok(hideout.props.some((prop): boolean => prop.prop === 'hideout_tall_grass' && prop.x === 29.3 && prop.z === 40));
  assert.ok(hideout.props.some((prop): boolean => prop.prop === 'hideout_amanita_small' && prop.x === 29.3 && prop.z === 40));
  assert.equal(hideout.props.some((prop): boolean => prop.prop === 'campfire_wide' && prop.x === 29.3 && prop.z === 40), false);
  const satan = hideout.props.find((prop): boolean => prop.prop === 'satan_podium');
  if (satan === undefined) throw new Error('the Satan podium figure is missing');
  assert.equal(satan.x, 24);
  assert.equal(satan.z, 20);
  assert.equal(content.props.get('satan_podium')?.model, 'models/creatures/satan-meshy-animated.glb');
  assert.ok(hideout.props.some((prop): boolean => prop.prop === 'campfire_wide' && prop.x === 24 && prop.z === 20));

  const exit = hideout.exits.find((candidate): boolean => candidate.id === 'portal');
  if (exit === undefined) throw new Error('the Maljut exit is missing');
  assert.equal(exit.x, 36);
  assert.equal(exit.z, 40);
  assert.equal(exit.to, 'portal_world');
  assert.equal(exit.toExit, 'hideout');
  assert.ok(zoneModels(content, hideout).has(definition.model));
});

void test('the hideout Satan model keeps the podium-sized root scale', (): void => {
  const bytes = readFileSync(new URL('../../public/models/creatures/satan-meshy-animated.glb', import.meta.url));
  const jsonLength: number = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength)) as {
    readonly scene: number;
    readonly scenes: readonly { readonly nodes: readonly number[] }[];
    readonly nodes: readonly { readonly name: string; readonly scale?: readonly number[] }[];
  };
  const rootIndex: number | undefined = gltf.scenes[gltf.scene]?.nodes[0];
  if (rootIndex === undefined) throw new Error('the Satan model scene root is missing');
  const root = gltf.nodes[rootIndex];
  if (root === undefined) throw new Error('the Satan model scene root node is missing');

  assert.equal(root.name, 'FBX_Root');
  assert.deepEqual(root.scale ?? [1, 1, 1], [1, 1, 1]);
});

void test('Maljut opens a white cloud world with a return exit', (): void => {
  const portalWorld: ZoneDef | undefined = content.zones.get('portal_world');
  if (portalWorld === undefined) throw new Error('Maljut world is missing');

  assert.equal(portalWorld.name, 'Maljut');
  assert.equal(portalWorld.kind, 'void');
  assert.equal(portalWorld.void?.wake !== null, true);
  assert.equal(portalWorld.void?.shore, null);
  assert.equal(portalWorld.void.glimpses.length, 5);
  assert.ok(portalWorld.void.glimpses.some((glimpse): boolean => glimpse.pieces.some((piece): boolean => piece.prop === 'portal_gate')));
  assert.ok(portalWorld.void.glimpses.some((glimpse): boolean => glimpse.pieces.some((piece): boolean => piece.prop === 'castle_doorway')));
  assert.equal(portalWorld.ambience.background, '#fff6d8');
  assert.equal(portalWorld.ambience.skyColor, '#fffbe8');

  const returnExit = portalWorld.exits.find((candidate): boolean => candidate.id === 'hideout');
  if (returnExit === undefined) throw new Error('Maljut return exit is missing');
  assert.equal(returnExit.to, 'hideout');
  assert.equal(returnExit.toExit, 'portal');
});
