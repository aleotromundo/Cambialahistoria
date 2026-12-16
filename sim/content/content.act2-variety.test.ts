import assert from 'node:assert/strict';
import { test } from 'node:test';
import { must } from '../../test/support.ts';
import { loadContent } from './content.ts';
import type { Content, MonsterDef, RigDef, ZoneDef } from './types.ts';

const CONTENT: Content = loadContent();

const ACT_TWO_WILD: readonly string[] = [
  'still_reach',
  'still_reach_2',
  'still_reach_3',
  'mended_ways',
  'mended_ways_2',
  'mended_ways_3',
  'storm_rim',
  'storm_rim_2',
  'storm_eye',
];

const EXPECTED_SPAWNS: Readonly<Record<string, number>> = {
  still_reach: 255,
  still_reach_2: 269,
  still_reach_3: 261,
  mended_ways: 192,
  mended_ways_2: 191,
  mended_ways_3: 181,
  storm_rim: 190,
  storm_rim_2: 184,
  storm_eye: 188,
};

const VARIETY_BOUNDS = {
  minDistinctMonsters: 8,
  minDistinctModels: 6,
  maxHumanoidShare: 0.45,
  maxHoodedShare: 0.15,
} as const;

function isHumanoidRig(rig: RigDef): boolean {
  return rig.url.startsWith('models/characters/man.glb') || rig.url.startsWith('models/characters/woman.glb') || rig.url.startsWith('models/characters/wight_');
}

function wearsHood(monster: MonsterDef): boolean {
  return monster.wear.some((piece: string): boolean => piece.includes('hood'));
}

void test('every Act II wild zone mixes distinct creature models and limits hooded humanoids', (): void => {
  for (const id of ACT_TWO_WILD) {
    const zone: ZoneDef = must(CONTENT.zones.get(id), id);
    const kinds: Set<string> = new Set<string>();
    const models: Set<string> = new Set<string>();
    let total: number = 0;
    let humanoids: number = 0;
    let hooded: number = 0;
    for (const pack of zone.packs) {
      for (const member of pack.members) {
        const monster: MonsterDef = must(CONTENT.monsters.get(member.monster), member.monster);
        const rig: RigDef = must(CONTENT.rigs.get(monster.rig), monster.rig);
        kinds.add(monster.id);
        models.add(rig.url);
        total += member.count;
        if (isHumanoidRig(rig)) humanoids += member.count;
        if (wearsHood(monster)) hooded += member.count;
      }
    }
    assert.equal(total, EXPECTED_SPAWNS[id], `${id} keeps baseline spawn total`);
    assert.ok(kinds.size >= VARIETY_BOUNDS.minDistinctMonsters, `${id} has ${kinds.size} monster kinds`);
    assert.ok(models.size >= VARIETY_BOUNDS.minDistinctModels, `${id} has ${models.size} distinct models`);
    assert.ok(humanoids / total <= VARIETY_BOUNDS.maxHumanoidShare, `${id} humanoid share ${(humanoids / total).toFixed(2)}`);
    assert.ok(hooded / total <= VARIETY_BOUNDS.maxHoodedShare, `${id} hooded share ${(hooded / total).toFixed(2)}`);
  }
});

void test('the Mended Ways use native Mender constructs and creatures instead of Act I skeletons or cave spiders', (): void => {
  for (const id of ['mended_ways', 'mended_ways_2', 'mended_ways_3']) {
    const zone: ZoneDef = must(CONTENT.zones.get(id), id);
    const ids: Set<string> = new Set<string>(zone.packs.flatMap((pack): string[] => pack.members.map((member): string => member.monster)));
    assert.equal(ids.has('risen_thrall'), false, `${id} should not recycle risen_thrall`);
    assert.equal(ids.has('spider'), false, `${id} should not recycle spider`);
    assert.ok(ids.has('loom_frame'), `${id} includes loom_frame`);
    assert.ok(ids.has('needle_wasp'), `${id} includes needle_wasp`);
    assert.ok(ids.has('seam_wraith'), `${id} includes seam_wraith`);
  }
});

void test('each Act II region introduces themed non-humanoid mechanics', (): void => {
  const hart: MonsterDef = must(CONTENT.monsters.get('rime_hart'), 'rime_hart');
  assert.equal(hart.behaviour.type, 'stalker');
  assert.notEqual(hart.dormant, null);
  assert.equal(must(CONTENT.skills.get(hart.skill), hart.skill).leap?.lane, true);

  const monolith: MonsterDef = must(CONTENT.monsters.get('still_monolith'), 'still_monolith');
  assert.notEqual(monolith.guard, null);
  assert.equal(monolith.deathSkill, 'still_shatter');

  const loom: MonsterDef = must(CONTENT.monsters.get('loom_frame'), 'loom_frame');
  assert.notEqual(loom.guard, null);
  assert.equal(loom.deathSkill, 'unravel_burst');

  const seamWraith: MonsterDef = must(CONTENT.monsters.get('seam_wraith'), 'seam_wraith');
  assert.equal(seamWraith.support, 'mender_stitch');

  const horn: MonsterDef = must(CONTENT.monsters.get('thunder_horn'), 'thunder_horn');
  assert.notEqual(horn.guard, null);
  assert.equal(horn.deathSkill, 'thunder_discharge');
  assert.equal(must(CONTENT.skills.get(horn.skill), horn.skill).leap?.lane, true);

  const wyvern: MonsterDef = must(CONTENT.monsters.get('eye_wyvern'), 'eye_wyvern');
  const squall = must(CONTENT.skills.get(wyvern.skill), wyvern.skill);
  assert.equal(squall.delivery.type, 'mark');
  assert.equal(squall.delivery.count, 3);
});
