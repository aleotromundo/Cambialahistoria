import assert from 'node:assert/strict';
import { test } from 'node:test';
import { content } from '../../test/backend-support.ts';
import { must, worldIn } from '../../test/support.ts';
import { EVENTS_PROTOCOL } from '../backend/api.ts';
import type { PlayerEventBody } from '../backend/api.ts';
import { respawnPlayer } from '../../sim/world/death.ts';
import { goThrough, openPortal, portalEndHere } from '../../sim/world/portal.ts';
import { setOut } from '../../sim/world/run-table.ts';
import type { RunPin } from '../../sim/world/run-types.ts';
import type { World, WorldEvent } from '../../sim/world/types.ts';
import { enterZone } from '../../sim/world/zones.ts';
import { worldEvents } from './player-events.ts';
import { createRunTracker, formatRunPins } from './run-tracker.ts';
import type { RunTracker } from './run-tracker.ts';

const START_AT: number = 1_800_000_000_000;
const CAVE: string = 'under_hall';
const SECOND: string = 'under_hall_2';

function atTable(gold: number = 100_000, level: number = 20): World {
  const world: World = worldIn(content, content.world.town, 11);
  world.player.level = level;
  world.player.gold = gold;
  world.player.waypoints.push(CAVE, SECOND);
  world.service = { kind: 'descent', owner: 'descent_table', anchor: { x: 0, z: 0 } };
  return world;
}

function take(world: World): WorldEvent[] {
  const copy: WorldEvent[] = [...world.events];
  world.events.length = 0;
  return copy;
}

function runEvents(events: readonly PlayerEventBody[]): PlayerEventBody[] {
  return events.filter((event: PlayerEventBody): boolean => event.kind === 'run');
}

void test('formatRunPins sorts pins, keeps picks, and stays inside protocol textChars', (): void => {
  const pins: readonly RunPin[] = [
    { condition: 'swift', pick: null },
    { condition: 'one_family', pick: 'many_legs' },
    { condition: 'hardened', pick: null },
  ];
  assert.equal(formatRunPins(pins), 'hardened,one_family:many_legs,swift');
  assert.equal(formatRunPins([]), '');
  const huge: readonly RunPin[] = [
    { condition: 'a'.repeat(40), pick: null },
    { condition: 'b'.repeat(40), pick: null },
  ];
  assert.equal(formatRunPins(huge), 'a'.repeat(40));
  assert.ok(formatRunPins(huge).length <= EVENTS_PROTOCOL.textChars);
});

void test('shaped descent logs 8-field start and end payloads with kills, deaths, duration and again', (): void => {
  const world: World = atTable(100_000, 46);
  const tracker: RunTracker = createRunTracker();
  const pins: readonly RunPin[] = [
    { condition: 'swift', pick: null },
    { condition: 'one_family', pick: 'many_legs' },
  ];
  setOut(world, { zone: CAVE, pins }, true);
  const started: PlayerEventBody[] = runEvents(worldEvents(take(world), world, START_AT, tracker));
  assert.equal(started.length, 1);
  const startFields = must(started[0], 'start').fields;
  assert.equal(Object.keys(startFields).length, EVENTS_PROTOCOL.maxFields);
  assert.equal(startFields['run'], CAVE);
  assert.equal(startFields['stage'], 'set');
  assert.equal(startFields['level'], 46);
  assert.equal(startFields['pins'], 'one_family:many_legs,swift');
  assert.equal(startFields['pin_count'], 2);
  assert.equal(startFields['again'], true);
  assert.ok(typeof startFields['price'] === 'number' && startFields['price'] > 0);
  assert.ok(typeof startFields['danger'] === 'number' && startFields['danger'] > 0);

  world.player.kills += 17;
  const death: WorldEvent = { type: 'death', actorId: world.player.id, team: 'player', pos: { x: 0, z: 0 }, direction: { x: 0, z: 1 } };
  assert.deepEqual(runEvents(worldEvents([death], world, START_AT + 30_000, tracker)), []);

  const cleared: PlayerEventBody[] = runEvents(worldEvents([{ type: 'run_ended', zone: CAVE, end: 'cleared' }], world, START_AT + 95_400, tracker));
  assert.equal(cleared.length, 1);
  const endFields = must(cleared[0], 'cleared').fields;
  assert.equal(Object.keys(endFields).length, EVENTS_PROTOCOL.maxFields);
  assert.deepEqual(endFields, {
    run: CAVE,
    stage: 'cleared',
    level: 46,
    pin_count: 2,
    danger: startFields['danger'],
    duration_s: 95,
    kills: 17,
    deaths: 1,
  });
});

void test('shaped descent preserves town-portal bounce and closes superseded run when a new run starts', (): void => {
  const world: World = atTable(100_000, 35);
  const tracker: RunTracker = createRunTracker();
  setOut(world, { zone: CAVE, pins: [{ condition: 'marked', pick: null }] });
  runEvents(worldEvents(take(world), world, START_AT, tracker));

  openPortal(world, 2);
  take(world);
  goThrough(world, must(portalEndHere(world), 'out portal'));
  assert.deepEqual(runEvents(worldEvents(take(world), world, START_AT + 20_000, tracker)), []);

  world.service = { kind: 'descent', owner: 'descent_table', anchor: { x: 0, z: 0 } };
  setOut(world, { zone: SECOND, pins: [] });
  const next: PlayerEventBody[] = runEvents(worldEvents(take(world), world, START_AT + 40_000, tracker));
  assert.deepEqual(
    next.map((event: PlayerEventBody): [unknown, unknown] => [event.fields['run'], event.fields['stage']]),
    [[CAVE, 'left'], [SECOND, 'set']],
  );
  assert.equal(next[0]?.fields['duration_s'], 40);
  assert.equal(next[1]?.fields['pin_count'], 0);
});

void test('plain 0-pin descent ignores death respawn and town portal, then logs clear or leave', (): void => {
  const world: World = atTable(100_000, 22);
  const tracker: RunTracker = createRunTracker();
  setOut(world, { zone: CAVE, pins: [] });
  const started: PlayerEventBody[] = runEvents(worldEvents(take(world), world, START_AT, tracker));
  const plainStart: PlayerEventBody = must(started[0], 'plain start');
  assert.equal(plainStart.fields['pin_count'], 0);
  assert.equal(plainStart.fields['price'], 0);
  assert.equal(plainStart.fields['pins'], '');

  world.player.alive = false;
  world.player.death = { killer: 'Spider', skill: 'Bite', elapsed: 10, xpLost: 0 };
  const death: WorldEvent = { type: 'death', actorId: world.player.id, team: 'player', pos: { x: 0, z: 0 }, direction: { x: 0, z: 1 } };
  assert.deepEqual(runEvents(worldEvents([death], world, START_AT + 10_000, tracker)), []);

  respawnPlayer(world, 'town');
  assert.deepEqual(runEvents(worldEvents(take(world), world, START_AT + 15_000, tracker)), []);

  enterZone(world, must(content.zones.get(CAVE), CAVE), { type: 'waypoint' });
  world.events.push({ type: 'zone_changed', from: content.world.town, to: CAVE });
  assert.deepEqual(runEvents(worldEvents(take(world), world, START_AT + 20_000, tracker)), []);

  openPortal(world, 2);
  take(world);
  goThrough(world, must(portalEndHere(world), 'out portal'));
  assert.deepEqual(runEvents(worldEvents(take(world), world, START_AT + 25_000, tracker)), []);

  goThrough(world, must(portalEndHere(world), 'home portal'));
  assert.deepEqual(runEvents(worldEvents(take(world), world, START_AT + 30_000, tracker)), []);

  for (const monster of world.monsters) monster.alive = false;
  for (const pack of world.zone.packs) if (!world.spawnedPacks.includes(pack)) world.spawnedPacks.push(pack);
  world.player.kills += 12;
  const monsterDeath: WorldEvent = { type: 'death', actorId: 999, team: 'monster', pos: { x: 0, z: 0 }, direction: { x: 0, z: 1 } };
  const cleared: PlayerEventBody[] = runEvents(worldEvents([monsterDeath], world, START_AT + 60_000, tracker));
  assert.equal(cleared.length, 1);
  assert.deepEqual(cleared[0]?.fields, {
    run: CAVE,
    stage: 'cleared',
    level: 22,
    pin_count: 0,
    danger: 0,
    duration_s: 60,
    kills: 12,
    deaths: 1,
  });
});

void test('plain 0-pin descent emits left when walking away to another zone', (): void => {
  const world: World = atTable(100_000, 18);
  const tracker: RunTracker = createRunTracker();
  setOut(world, { zone: CAVE, pins: [] });
  runEvents(worldEvents(take(world), world, START_AT, tracker));

  enterZone(world, must(content.zones.get(SECOND), SECOND), { type: 'waypoint' });
  world.events.push({ type: 'zone_changed', from: CAVE, to: SECOND });
  const left: PlayerEventBody[] = runEvents(worldEvents(take(world), world, START_AT + 45_000, tracker));
  assert.equal(left.length, 1);
  const leftEvent: PlayerEventBody = must(left[0], 'left event');
  assert.equal(leftEvent.fields['run'], CAVE);
  assert.equal(leftEvent.fields['stage'], 'left');
  assert.equal(leftEvent.fields['duration_s'], 45);
});

void test('abandon emits abandoned once and entered seeds resumed shaped runs from saves', (): void => {
  const world: World = atTable(100_000, 60);
  const tracker: RunTracker = createRunTracker();
  setOut(world, { zone: CAVE, pins: [{ condition: 'hardened', pick: null }] });
  runEvents(worldEvents(take(world), world, START_AT, tracker));

  world.player.kills += 5;
  const abandoned: PlayerEventBody = must(tracker.abandon(world, START_AT + 12_000), 'abandoned');
  assert.equal(abandoned.fields['stage'], 'abandoned');
  assert.equal(abandoned.fields['kills'], 5);
  assert.equal(abandoned.fields['duration_s'], 12);
  assert.equal(tracker.abandon(world, START_AT + 15_000), null);

  const resumed: RunTracker = createRunTracker();
  resumed.entered(world, START_AT + 20_000);
  world.player.kills += 8;
  const ended: PlayerEventBody[] = runEvents(worldEvents([{ type: 'run_ended', zone: CAVE, end: 'left' }], world, START_AT + 50_000, resumed));
  assert.equal(ended.length, 1);
  const endedEvent: PlayerEventBody = must(ended[0], 'ended event');
  assert.equal(endedEvent.fields['stage'], 'left');
  assert.equal(endedEvent.fields['pin_count'], 1);
  assert.equal(endedEvent.fields['kills'], 8);
  assert.equal(endedEvent.fields['duration_s'], 30);
});
