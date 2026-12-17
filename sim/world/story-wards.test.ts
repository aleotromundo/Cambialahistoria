import assert from 'node:assert/strict';
import { test } from 'node:test';
import { must, withoutGlitches, worldIn, zoneOf } from '../../test/support.ts';
import { loadContent } from '../content/content.ts';
import type { WardDef } from '../content/scene-types.ts';
import type { Content, MonsterDef, SkillDef, ZoneDef, ZoneNpc } from '../content/types.ts';
import { directionOf, distance } from '../math.ts';
import { isWalkable, routedGrid } from '../nav/grid.ts';
import { stepBosses } from './boss.ts';
import { ignite, kill } from './combat.ts';
import { mayStrike } from './factions.ts';
import { stepQuests } from './quests.ts';
import { setFlags } from './story.ts';
import { syncStoryWards } from './story-wards.ts';
import { monsterLevel, spawnMonster } from './spawn.ts';
import { stepWorld } from './step.ts';
import type { MonsterState, NpcState, World } from './types.ts';
import type { WardState } from './wards.ts';
import { keepOutOfWards, wardStrength } from './wards.ts';
import { enterZone } from './zones.ts';

const CONTENT: Content = loadContent();
const DT: number = 1 / 30;
const PORTER_TIME: number = 60_000;

function run(world: World, seconds: number): void {
  const ticks: number = Math.max(1, Math.round(seconds / DT));
  for (let tick: number = 0; tick < ticks; tick += 1) stepWorld(world, [], DT);
}

function npcById(world: World, id: string): NpcState {
  return must(
    world.npcs.find((npc: NpcState): boolean => npc.def.id === id),
    `npc ${id}`,
  );
}

function storyWardsFor(world: World, ownerId: number): WardState[] {
  return world.wards.filter((ward: WardState): boolean => ward.origin === 'story' && ward.ownerId === ownerId);
}

function openByCommand(world: World, npc: NpcState): void {
  world.player.pos = { x: npc.pos.x + 1, z: npc.pos.z };
  world.player.path = [];
  world.player.intent = { type: 'idle' };
  stepWorld(world, [{ type: 'talk', npcId: npc.id }], DT);
  assert.notEqual(world.dialogue, null, `dialogue with ${npc.def.id}`);
}

function finishDialogue(world: World): void {
  for (let guard: number = 0; guard < 50 && world.dialogue !== null; guard += 1) stepWorld(world, [{ type: 'advance' }], DT);
  assert.equal(world.dialogue, null, 'dialogue finished');
}

function isReplaying(world: World): boolean {
  return world.dialogue?.replay === true;
}

function talkThrough(world: World, npc: NpcState): void {
  openByCommand(world, npc);
  finishDialogue(world);
}

function stormEyeWorld(): World {
  const world: World = withoutGlitches(worldIn(CONTENT, 'hideout', 49));
  world.player.level = 49;
  world.player.flags['loom_defeated'] = 'defeated';
  world.player.quests['the_storm'] = 1;
  enterZone(world, zoneOf(CONTENT, 'storm_eye'), { type: 'start' });
  return world;
}

function underHallWorld(zoneId: 'under_hall' | 'under_hall_3', step: number): World {
  const world: World = withoutGlitches(worldIn(CONTENT, 'hideout', 18));
  world.player.level = 18;
  world.player.flags['keeper_defeated'] = 'defeated';
  world.player.quests['the_bottom'] = step;
  enterZone(world, zoneOf(CONTENT, zoneId), { type: 'start' });
  return world;
}

void test('storyline NPCs in combat zones start with a full-strength default ward that never expires by time and lowers after talking', (): void => {
  const world: World = stormEyeWorld();
  const warden: NpcState = npcById(world, 'warden_returned');
  const wards: WardState[] = storyWardsFor(world, warden.id);
  assert.equal(wards.length, 1);
  const ward: WardState = must(wards[0], 'story ward');
  assert.equal(ward.def.lifetime, null);
  assert.equal(wardStrength(ward), 1);
  assert.deepEqual(ward.pos, warden.pos);
  world.monsters = [];
  run(world, 90);
  assert.equal(ward.lowering, null);
  assert.equal(wardStrength(ward), 1);
  talkThrough(world, warden);
  assert.notEqual(ward.lowering, null);
  run(world, ward.def.fall + ward.def.grace + 0.5);
  assert.equal(storyWardsFor(world, warden.id).length, 0);
});

void test('monsters outside a default story ward cannot walk in, cannot hit or burn the hero inside, and walk home', (): void => {
  const world: World = stormEyeWorld();
  const warden: NpcState = npcById(world, 'warden_returned');
  const ward: WardState = must(storyWardsFor(world, warden.id)[0], 'story ward');
  world.monsters = [];
  const bruteDef: MonsterDef = must(CONTENT.monsters.get('unfinished_brute'), 'brute');
  const monster: MonsterState = spawnMonster(world, bruteDef, world.nextPackId, { x: warden.pos.x + ward.def.radius + 7, z: warden.pos.z }, { summonerId: null, scatter: 0, revived: false, level: monsterLevel(world) });
  world.nextPackId += 1;
  monster.spawnTime = 0;
  monster.pos = { x: warden.pos.x + 1, z: warden.pos.z };
  monster.aggro = true;
  monster.foeId = world.player.id;
  world.player.pos = { x: warden.pos.x - 1, z: warden.pos.z };
  world.player.intent = { type: 'idle' };
  world.player.path = [];
  keepOutOfWards(world);
  assert.ok(distance(monster.pos, ward.pos) >= ward.def.radius + monster.radius - 1e-6);
  assert.equal(mayStrike(world, { sourceId: monster.id, faction: monster.def.faction }, world.player), false);
  const ember: SkillDef = must(
    [...CONTENT.skills.values()].find((skill: SkillDef): boolean => skill.burn !== null),
    'burn skill',
  );
  ignite(world, { sourceId: monster.id, team: 'monster', faction: monster.def.faction, damageMin: 20, damageMax: 20, damagePercent: 0, critChance: 0, critMultiplier: 1 }, world.player, ember, 40);
  const lifeBefore: number = world.player.life;
  run(world, 4);
  assert.equal(world.player.life, lifeBefore);
  assert.equal(monster.aggro, false);
  assert.ok(distance(monster.pos, monster.home) < 2);
});

void test('pushing a monster out of a ward near a cave wall keeps it on walkable ground', (): void => {
  const world: World = underHallWorld('under_hall', 0);
  const warden: NpcState = npcById(world, 'warden_below');
  const ward: WardState = must(storyWardsFor(world, warden.id)[0], 'under_hall ward');
  const bruteDef: MonsterDef = must(CONTENT.monsters.get('unfinished_brute'), 'brute');
  const grid = routedGrid(world.grid);
  const shell: number = ward.def.radius + bruteDef.radius * bruteDef.scale;
  let wallAngle: number | null = null;
  for (let step: number = 0; step < 36; step += 1) {
    const angle: number = (step / 36) * Math.PI * 2;
    if (!isWalkable(grid, ward.pos.x + Math.cos(angle) * shell, ward.pos.z + Math.sin(angle) * shell)) {
      wallAngle = angle;
      break;
    }
  }
  assert.notEqual(wallAngle, null, 'under_hall warden stands beside a cave wall');
  const angle: number = must(wallAngle, 'wall angle');
  const monster: MonsterState = spawnMonster(world, bruteDef, world.nextPackId, { x: warden.pos.x, z: warden.pos.z }, { summonerId: null, scatter: 0, revived: false, level: monsterLevel(world) });
  world.nextPackId += 1;
  monster.pos = { x: ward.pos.x + Math.cos(angle) * 1.5, z: ward.pos.z + Math.sin(angle) * 1.5 };
  keepOutOfWards(world);
  assert.ok(distance(monster.pos, ward.pos) >= shell - 1e-6);
  assert.equal(isWalkable(grid, monster.pos.x, monster.pos.z), true);
});

void test('towns, peaceful zones, and the hired Porter never get story wards', (): void => {
  const hideout: World = withoutGlitches(worldIn(CONTENT, 'hideout', 1));
  assert.equal(hideout.wards.length, 0);
  run(hideout, 0.2);
  assert.equal(hideout.wards.length, 0);

  const street: World = withoutGlitches(worldIn(CONTENT, 'next_moment', 2));
  assert.equal(street.wards.length, 0);
  run(street, 0.2);
  assert.equal(street.wards.length, 0);

  const eye: World = stormEyeWorld();
  eye.monsters = [];
  eye.porterUntil = eye.now + PORTER_TIME;
  run(eye, 0.2);
  const porter: NpcState = must(eye.porter, 'hired porter');
  assert.equal(storyWardsFor(eye, porter.id).length, 0);
});

void test('a placement may opt out of the default ward with false or override it with a custom ward', (): void => {
  const baseEye: ZoneDef = zoneOf(CONTENT, 'storm_eye');
  const placed: ZoneNpc = must(baseEye.npcs[0], 'warden_returned placement');
  const customDef: WardDef = { ...CONTENT.world.storyWard, radius: 6.5 };

  const withoutWard: Content = {
    ...CONTENT,
    zones: new Map<string, ZoneDef>([...CONTENT.zones, ['storm_eye', { ...baseEye, npcs: [{ ...placed, ward: false }] }]]),
  };
  const optedOut: World = withoutGlitches(worldIn(withoutWard, 'hideout', 49));
  optedOut.player.flags['loom_defeated'] = 'defeated';
  optedOut.player.quests['the_storm'] = 1;
  enterZone(optedOut, zoneOf(withoutWard, 'storm_eye'), { type: 'start' });
  assert.equal(optedOut.wards.length, 0);

  const withCustom: Content = {
    ...CONTENT,
    zones: new Map<string, ZoneDef>([...CONTENT.zones, ['storm_eye', { ...baseEye, npcs: [{ ...placed, ward: customDef }] }]]),
  };
  const overridden: World = withoutGlitches(worldIn(withCustom, 'hideout', 49));
  overridden.player.flags['loom_defeated'] = 'defeated';
  overridden.player.quests['the_storm'] = 1;
  enterZone(overridden, zoneOf(withCustom, 'storm_eye'), { type: 'start' });
  const warden: NpcState = npcById(overridden, 'warden_returned');
  assert.equal(must(storyWardsFor(overridden, warden.id)[0], 'custom ward').def.radius, 6.5);
});

void test('rescue fights in still_reach_2 and mended_ways_2 stay unwarded until the captive is freed to talk', (): void => {
  const reach: World = withoutGlitches(worldIn(CONTENT, 'hideout', 35));
  reach.player.level = 35;
  reach.player.flags['reeve_freed'] = 'freed';
  reach.player.quests['the_stilled'] = 1;
  enterZone(reach, zoneOf(CONTENT, 'still_reach_2'), { type: 'start' });
  assert.equal(reach.wards.length, 0);
  const ringer: MonsterState = must(
    reach.monsters.find((monster: MonsterState): boolean => monster.def.id === 'lamp_row_ringer'),
    'lamp_row_ringer',
  );
  kill(reach, ringer, directionOf(0));
  stepQuests(reach);
  syncStoryWards(reach);
  const wick: NpcState = npcById(reach, 'wick');
  assert.equal(storyWardsFor(reach, wick.id).length, 1);
  talkThrough(reach, wick);
  assert.notEqual(must(storyWardsFor(reach, wick.id)[0], 'wick ward').lowering, null);

  const ways: World = withoutGlitches(worldIn(CONTENT, 'hideout', 42));
  ways.player.level = 42;
  ways.player.flags['first_to_stop_defeated'] = 'defeated';
  ways.player.quests['the_mended'] = 1;
  enterZone(ways, zoneOf(CONTENT, 'mended_ways_2'), { type: 'start' });
  assert.equal(ways.wards.length, 0);
  const patchwright: MonsterState = must(
    ways.monsters.find((monster: MonsterState): boolean => monster.def.id === 'master_patchwright'),
    'master_patchwright',
  );
  kill(ways, patchwright, directionOf(0));
  stepQuests(ways);
  syncStoryWards(ways);
  const thread: NpcState = npcById(ways, 'thread');
  assert.equal(storyWardsFor(ways, thread.id).length, 1);
  talkThrough(ways, thread);
  assert.notEqual(must(storyWardsFor(ways, thread.id)[0], 'thread ward').lowering, null);
});

void test('under_hall_3 wards before and after the Reclaimer fight, lowers without calming the newly spawned boss, and ignores replay during the boss fight', (): void => {
  const world: World = underHallWorld('under_hall_3', 2);
  world.monsters = [];
  const warden: NpcState = npcById(world, 'warden_below');
  const preWard: WardState = must(storyWardsFor(world, warden.id)[0], 'pre-fight ward');
  assert.equal(preWard.lowering, null);

  talkThrough(world, warden);
  assert.notEqual(preWard.lowering, null);
  const reclaimer: MonsterState = must(
    world.monsters.find((monster: MonsterState): boolean => monster.def.id === 'timekeeper_reclaimer'),
    'timekeeper_reclaimer',
  );
  run(world, preWard.def.fall + 0.1);
  assert.equal(preWard.calmed?.includes(reclaimer.id) ?? false, false);

  openByCommand(world, warden);
  assert.equal(storyWardsFor(world, warden.id).filter((ward: WardState): boolean => ward.lowering === null).length, 0);
  finishDialogue(world);

  kill(world, reclaimer, directionOf(0));
  stepBosses(world);
  stepQuests(world);
  syncStoryWards(world);
  const postWards: WardState[] = storyWardsFor(world, warden.id).filter((ward: WardState): boolean => ward.lowering === null);
  assert.equal(postWards.length, 1);
  const postWard: WardState = must(postWards[0], 'post-fight ward');

  talkThrough(world, warden);
  assert.notEqual(postWard.lowering, null);
});

void test('the_search wards before the Seeker fight and lowers without calming the Seeker once the fight begins', (): void => {
  const world: World = withoutGlitches(worldIn(CONTENT, 'hideout', 50));
  world.player.level = 50;
  world.player.flags['loom_defeated'] = 'defeated';
  world.player.flags['warden_returned'] = 'returned';
  world.player.quests['the_storm'] = 2;
  enterZone(world, zoneOf(CONTENT, 'the_search'), { type: 'start' });
  stepWorld(world, [], DT);
  const warden: NpcState = npcById(world, 'warden_returned');
  const ward: WardState = must(storyWardsFor(world, warden.id)[0], 'stand ward');
  assert.equal(ward.lowering, null);
  talkThrough(world, warden);
  assert.notEqual(ward.lowering, null);
  const seeker: MonsterState = must(
    world.monsters.find((monster: MonsterState): boolean => monster.def.id === 'the_seeker'),
    'the_seeker',
  );
  run(world, ward.def.fall + 0.1);
  assert.equal(ward.calmed?.includes(seeker.id) ?? false, false);
});

void test('replaying a story talk outside a boss fight smoothly resumes a falling story ward without creating a second dome, while a nearby boss blocks replay warding', (): void => {
  const baseHall: ZoneDef = zoneOf(CONTENT, 'under_hall');
  const placed: ZoneNpc = must(baseHall.npcs[0], 'under_hall warden placement');
  const withGuide: Content = {
    ...CONTENT,
    zones: new Map<string, ZoneDef>([...CONTENT.zones, ['under_hall', { ...baseHall, npcs: [{ ...placed, npc: 'warden_guide', when: [] }] }]]),
  };
  const world: World = withoutGlitches(worldIn(withGuide, 'hideout', 18));
  world.player.flags['fire_lesson'] = 'given';
  world.player.flags['keeper_defeated'] = 'defeated';
  world.player.heard.push('warden_guide_after');
  enterZone(world, zoneOf(withGuide, 'under_hall'), { type: 'start' });
  world.monsters = [];
  const guide: NpcState = npcById(world, 'warden_guide');
  const ward: WardState = must(storyWardsFor(world, guide.id)[0], 'guide story ward');
  talkThrough(world, guide);
  assert.notEqual(ward.lowering, null);
  run(world, ward.def.fall * 0.4);
  assert.ok(wardStrength(ward) > 0 && wardStrength(ward) < 1);
  openByCommand(world, guide);
  stepWorld(world, [{ type: 'replay' }], DT);
  assert.equal(isReplaying(world), true);
  assert.equal(storyWardsFor(world, guide.id).length, 1);
  assert.equal(ward.lowering, null);
  finishDialogue(world);
  assert.notEqual(ward.lowering, null);
  run(world, ward.def.fall + ward.def.grace + 0.5);
  assert.equal(storyWardsFor(world, guide.id).length, 0);

  const bossDef: MonsterDef = must(CONTENT.monsters.get('timekeeper_reclaimer'), 'reclaimer');
  const boss: MonsterState = spawnMonster(world, bossDef, world.nextPackId, { x: guide.pos.x + 6, z: guide.pos.z }, { summonerId: null, scatter: 0, revived: false, level: monsterLevel(world) });
  world.nextPackId += 1;
  boss.spawnTime = 0;
  openByCommand(world, guide);
  stepWorld(world, [{ type: 'replay' }], DT);
  assert.equal(isReplaying(world), true);
  assert.equal(storyWardsFor(world, guide.id).length, 0);
  finishDialogue(world);
});

void test('wild Seeker sightings get a default story ward that lowers after his line is heard', (): void => {
  const world: World = withoutGlitches(worldIn(CONTENT, 'still_reach_3', 38));
  const seeker: NpcState = npcById(world, 'timekeeper_seeker');
  const ward: WardState = must(storyWardsFor(world, seeker.id)[0], 'seeker ward');
  assert.equal(wardStrength(ward), 1);
  talkThrough(world, seeker);
  assert.notEqual(ward.lowering, null);
});

void test('the scripted warden_meeting scene in hall_of_time keeps its single scene ward with no duplicate story ward', (): void => {
  const world: World = withoutGlitches(worldIn(CONTENT, 'hall_of_time', 4));
  setFlags(world, { opening: 'begun', first_choice: 'took_journal' });
  const scene = must(world.zone.scenes[0], 'warden_meeting');
  world.player.pos = { x: scene.x, z: scene.z };
  world.player.intent = { type: 'idle' };
  world.player.path = [];
  for (let tick: number = 0; tick < 400 && world.scene?.phase !== 'ward'; tick += 1) stepWorld(world, [], DT);
  assert.equal(world.scene?.phase, 'ward');
  assert.equal(world.wards.length, 1);
  assert.equal(must(world.wards[0], 'scene ward').origin, 'scene');
});
