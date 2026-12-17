import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, Scene } from 'three';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, MonsterDef, ZoneAmbience, ZoneDef } from '../../sim/content/types.ts';
import type { ZoneWeather } from '../../sim/content/road-types.ts';
import { createWorld } from '../../sim/world/create.ts';
import { spawnMonster } from '../../sim/world/spawn.ts';
import type { MonsterState, World } from '../../sim/world/types.ts';
import { must } from '../../test/support.ts';
import { CALM_LOOK } from '../glitch/tear-look.ts';
import type { SeekerArena } from './seeker-arena.ts';
import { chaosWave, createSeekerArena, SEEKER_ARENA, seekerArenaAmbience, seekerArenaStage, seekerArenaWeather, seekerChaosTear, seekerPresenceColor } from './seeker-arena.ts';

const CONTENT: Content = loadContent();
const SEARCH: ZoneDef = must(CONTENT.zones.get(SEEKER_ARENA.zoneId), 'the_search');
const SEEKER_DEF: MonsterDef = must(CONTENT.monsters.get(SEEKER_ARENA.bossId), 'the_seeker');

void test('arena stage tracks the Seeker aggro and phase only inside the Calm', (): void => {
  const world: World = createWorld(CONTENT, { seed: 3, save: null });
  world.zone = SEARCH;
  world.monsters = [];
  assert.equal(seekerArenaStage(world), 'calm');

  const boss: MonsterState = spawnMonster(world, SEEKER_DEF, -1, { x: 25, z: 16 }, { summonerId: null, scatter: 0, revived: false, level: 50 });
  boss.aggro = false;
  assert.equal(seekerArenaStage(world), 'calm');

  boss.aggro = true;
  boss.phase = 0;
  assert.equal(seekerArenaStage(world), 'phase1');
  boss.phase = 1;
  assert.equal(seekerArenaStage(world), 'phase2');
  boss.phase = 2;
  assert.equal(seekerArenaStage(world), 'phase3');

  boss.alive = false;
  assert.equal(seekerArenaStage(world), 'calm');
});

void test('each Timekeeper phase shifts the map palette and phase 3 pulses dynamically', (): void => {
  const base: ZoneAmbience = SEARCH.ambience;
  const calm: ZoneAmbience = seekerArenaAmbience(base, 'calm', 0);
  const p1: ZoneAmbience = seekerArenaAmbience(base, 'phase1', 0);
  const p2: ZoneAmbience = seekerArenaAmbience(base, 'phase2', 0);
  const p3a: ZoneAmbience = seekerArenaAmbience(base, 'phase3', 0);
  const p3b: ZoneAmbience = seekerArenaAmbience(base, 'phase3', 1.2);

  assert.deepEqual(calm, base);
  assert.notEqual(p1.background, base.background);
  assert.notEqual(p2.background, p1.background);
  assert.notEqual(p3a.background, p2.background);
  assert.notEqual(p3a.background, p3b.background);
  assert.ok(p3a.fogFar < p2.fogFar);
  assert.ok(p2.fogFar < p1.fogFar);
  assert.ok(chaosWave(0) >= 0 && chaosWave(0) <= 1);
});

void test('weather escalates from calm through storm rain into violent phase 3 lightning', (): void => {
  const base: ZoneWeather = SEARCH.weather;
  const p1: ZoneWeather = seekerArenaWeather(base, 'phase1');
  const p2: ZoneWeather = seekerArenaWeather(base, 'phase2');
  const p3: ZoneWeather = seekerArenaWeather(base, 'phase3');

  assert.deepEqual(seekerArenaWeather(base, 'calm'), base);
  assert.ok(p1.rain > base.rain);
  assert.ok(p2.rain > p1.rain);
  assert.ok(p3.rain > p2.rain);
  assert.ok((p3.lightning?.min ?? 99) < (p2.lightning?.min ?? 99));
  assert.ok((p3.lightning?.kinds.fork ?? 0) > (p2.lightning?.kinds.fork ?? 0));
});

void test('chaos tear pulses during phase 3 surges and transition bursts while staying gentle when requested', (): void => {
  assert.deepEqual(seekerChaosTear('calm', 0, 1, false), CALM_LOOK);
  assert.deepEqual(seekerChaosTear('phase1', 0, 1, false), CALM_LOOK);

  const burst = seekerChaosTear('phase2', 0.9, 1, false);
  assert.ok(burst.split > 0 && burst.tear > 0);

  const gentleBurst = seekerChaosTear('phase3', 0.9, 1, true);
  assert.equal(gentleBurst.split, 0);
  assert.equal(gentleBurst.slip, 0);
  assert.ok(gentleBurst.white > 0);

  const presenceGold: Color = seekerPresenceColor(0, 0, new Color());
  const presenceViolet: Color = seekerPresenceColor(1, 0, new Color());
  const presenceChaos: Color = seekerPresenceColor(2, 0.8, new Color());
  assert.notEqual(presenceGold.getHex(), presenceViolet.getHex());
  assert.notEqual(presenceViolet.getHex(), presenceChaos.getHex());
});

void test('calm restore reaches exact zone ambience at 60 fps and stops updating once settled', (): void => {
  const world: World = createWorld(CONTENT, { seed: 5, save: null });
  world.zone = SEARCH;
  world.monsters = [];
  const boss: MonsterState = spawnMonster(world, SEEKER_DEF, -1, { x: 25, z: 16 }, { summonerId: null, scatter: 0, revived: false, level: 50 });
  const seenAmbience: ZoneAmbience[] = [];
  const arena: SeekerArena = createSeekerArena({
    world,
    scene: new Scene(),
    stage: {
      setAmbience(ambience: ZoneAmbience): void {
        seenAmbience.push(ambience);
      },
      setFlash(): void {
        return;
      },
    },
    weather: {
      light: { amount: 0, sheet: 0, cool: 0, dip: 0, dirX: 0, dirZ: 0 },
      setLightning(): void {
        return;
      },
      pulse(): void {
        return;
      },
      strike(): void {
        return;
      },
    },
    rain: {
      setWeather(): void {
        return;
      },
    },
    camera: {
      addTrauma(): void {
        return;
      },
    },
    particles: {
      burst(): void {
        return;
      },
    },
    tearPass: {
      show(): void {
        return;
      },
    },
    gentle: (): boolean => false,
  });

  const dt: number = 1 / 60;
  let now: number = 0;
  boss.aggro = true;
  boss.phase = 2;
  for (let frame: number = 0; frame < 70; frame += 1) {
    now += dt;
    arena.update(now, dt, dt, false);
  }
  assert.ok(seenAmbience.length > 0);
  const peak: ZoneAmbience = must(seenAmbience[seenAmbience.length - 1], 'phase3 ambience');
  assert.notEqual(peak.background, SEARCH.ambience.background);

  boss.alive = false;
  for (let frame: number = 0; frame < 110; frame += 1) {
    now += dt;
    arena.update(now, dt, dt, false);
  }
  const restored: ZoneAmbience = must(seenAmbience[seenAmbience.length - 1], 'restored ambience');
  assert.strictEqual(restored, SEARCH.ambience);

  const countAfterRestore: number = seenAmbience.length;
  for (let frame: number = 0; frame < 10; frame += 1) {
    now += dt;
    arena.update(now, dt, dt, false);
  }
  assert.equal(seenAmbience.length, countAfterRestore);
});
