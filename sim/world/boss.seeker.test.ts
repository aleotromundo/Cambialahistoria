import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../content/content.ts';
import type { BossDef, Content, MonsterDef, SkillDef } from '../content/types.ts';
import { must } from '../../test/support.ts';
import { monsterScale } from './monster-scale.ts';
import { createWorld } from './create.ts';
import { stepBosses } from './boss.ts';
import { applyHit, offenceOf } from './combat.ts';
import { spawnMonster } from './spawn.ts';
import type { MonsterState, World } from './types.ts';

const CONTENT: Content = loadContent();

void test('the Seeker is scaled above earlier Act II bosses with a signature three-phase kit and presence', (): void => {
  const seeker: MonsterDef = must(CONTENT.monsters.get('the_seeker'), 'the_seeker');
  const first: MonsterDef = must(CONTENT.monsters.get('first_to_stop'), 'first_to_stop');
  const loom: MonsterDef = must(CONTENT.monsters.get('the_loom'), 'the_loom');
  const boss: BossDef = must(seeker.boss, 'the_seeker boss');

  const seekerScale = monsterScale(CONTENT.world.scaling, 50);
  const firstScale = monsterScale(CONTENT.world.scaling, 36);
  const loomScale = monsterScale(CONTENT.world.scaling, 43);

  assert.ok(seeker.life > first.life);
  assert.ok(seeker.life * seekerScale.life > first.life * firstScale.life * 1.4);
  assert.ok(seeker.life * seekerScale.life > loom.life * loomScale.life * 1.5);
  assert.ok(seeker.damageMax * seekerScale.damage > first.damageMax * firstScale.damage * 1.5);
  assert.ok(seeker.moveSpeed >= 3.8);
  assert.ok(seeker.scale >= 1.8);
  assert.ok(boss.presence !== null);

  assert.equal(boss.phases.length, 3);
  assert.equal(boss.phases[1]?.opener, 'seeker_hour_due');
  assert.equal(boss.phases[2]?.opener, 'seeker_shatter_hour');

  const requiredSkills: readonly string[] = [
    'seeker_pendulum',
    'seeker_shackle',
    'seeker_rift',
    'seeker_dial_beam',
    'seeker_shatter_hour',
    'seeker_collapse',
    'seeker_storm_volley',
  ];
  for (const id of requiredSkills) {
    const skill: SkillDef = must(CONTENT.skills.get(id), id);
    assert.equal(skill.manaCost, 0);
  }
});

void test('the Seeker enters phase 2 and phase 3 with distinct openers and barks', (): void => {
  const world: World = createWorld(CONTENT, { seed: 4, save: null });
  const def: MonsterDef = must(CONTENT.monsters.get('the_seeker'), 'the_seeker');
  const boss: MonsterState = spawnMonster(world, def, -1, { x: 25, z: 16 }, { summonerId: null, scatter: 0, revived: false, level: 50 });

  const bolt: SkillDef = must(CONTENT.skills.get('storm_bolt'), 'storm_bolt');
  boss.life = Math.floor(boss.maxLife * 0.65);
  applyHit(world, offenceOf(world.player), boss, bolt, { x: 1, z: 0 });
  stepBosses(world);
  assert.equal(boss.phase, 1);
  assert.equal(boss.nextSkill?.id, 'seeker_hour_due');

  world.events.length = 0;
  boss.life = Math.floor(boss.maxLife * 0.3);
  applyHit(world, offenceOf(world.player), boss, bolt, { x: 1, z: 0 });
  stepBosses(world);
  assert.equal(boss.phase, 2);
  assert.equal(boss.nextSkill.id, 'seeker_shatter_hour');
});
