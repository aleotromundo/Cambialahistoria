import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from './content.ts';
import type { NpcDef, RigDef } from './types.ts';

const CONTENT = loadContent();

void test('no NPC stands on a rig with a private body, which would drop the NPC outfit for a monster body', (): void => {
  const onPrivate: string[] = [...CONTENT.npcs.values()]
    .filter((npc: NpcDef): boolean => CONTENT.rigs.get(npc.rig)?.private !== undefined)
    .map((npc: NpcDef): string => `${npc.id} on ${npc.rig}`);
  assert.deepEqual(onPrivate, []);
});

void test('every hero rig stays public, so no private body ever replaces the hero', (): void => {
  const heroRigs: readonly (RigDef | undefined)[] = CONTENT.player.heroes.map((hero): RigDef | undefined => CONTENT.rigs.get(hero.rig));
  assert.ok(heroRigs.every((rig: RigDef | undefined): boolean => rig !== undefined && rig.private === undefined));
});
