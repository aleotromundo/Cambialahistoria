import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from './content/content.ts';
import type { Content, ZoneDef } from './content/types.ts';
import { stepWorld } from './world/step.ts';
import type { World } from './world/types.ts';
import { must, worldIn } from '../test/support.ts';
import { talkVoiceIds, zoneVoiceIds } from './audio.ts';

const CONTENT: Content = loadContent();

void test('zoneVoiceIds gathers zone triggers, NPC talks and remarks, and boss barks in the zone', (): void => {
  const search: ZoneDef = must(CONTENT.zones.get('the_search'), 'the_search');
  const searchVoices: readonly string[] = zoneVoiceIds(CONTENT, search);
  assert.ok(searchVoices.includes('timekeeper_seeker_doors'));
  assert.ok(searchVoices.includes('warden_returned_two'));
  assert.ok(searchVoices.includes('warden_returned_quiet'));
  assert.ok(searchVoices.includes('the_seeker_early'));
  assert.ok(searchVoices.includes('the_seeker_walked_away'));
  assert.ok(searchVoices.includes('the_seeker_every_edge'));
  assert.ok(searchVoices.includes('the_seeker_yours'));
  assert.equal(new Set(searchVoices).size, searchVoices.length);

  const hideout: ZoneDef = must(CONTENT.zones.get('hideout'), 'hideout');
  const hideoutVoices: readonly string[] = zoneVoiceIds(CONTENT, hideout);
  assert.ok(hideoutVoices.length > 0);
  for (const id of hideoutVoices) assert.ok(CONTENT.lines.has(id));
});

void test('talkVoiceIds returns the active and remaining lines of an open conversation', (): void => {
  const world: World = worldIn(CONTENT, 'hideout', 1);
  assert.deepEqual(talkVoiceIds(world), []);
  const npc = must(world.npcs.find((candidate): boolean => candidate.def.talks.length > 0 && candidate.def.service === null), 'talking npc');
  world.player.pos = { x: npc.pos.x + 1, z: npc.pos.z };
  stepWorld(world, [{ type: 'talk', npcId: npc.id }], 1 / 30);
  const dialogue = must(world.dialogue, 'open dialogue');
  assert.deepEqual(talkVoiceIds(world), dialogue.talk.lines.slice(dialogue.index));
});
