import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_APPEARANCE, type HeroAppearance } from './appearance.ts';
import { loadContent } from './content/content.ts';
import { heroRig } from './hero.ts';
import { MAGE_RIG } from './mage-looks.ts';
import { heroBase, lookOf, wornBasesOf, zoneCharacterNeeds } from './wear.ts';
import { emptyEquipment } from './items.ts';
import { must } from '../test/support.ts';

void test('the Woman is the Mage and needs no other body, with or without a chosen look', (): void => {
  const content = loadContent();
  const woman: string = heroRig(content, 'woman');
  const mage: HeroAppearance = { ...DEFAULT_APPEARANCE, mageLook: 'ember' };
  assert.equal(woman, MAGE_RIG);
  assert.notEqual(heroRig(content, 'man'), MAGE_RIG);
  const zone = must(content.zones.get(content.world.opening ?? ''), 'opening zone');
  const ordinary = zoneCharacterNeeds(content, zone, emptyEquipment(), 'woman');
  const styled = zoneCharacterNeeds(content, zone, emptyEquipment(), 'woman', null, mage);
  const heroBodies = (rigs: ReadonlySet<string>): string[] => [...rigs].filter((rig: string): boolean => content.player.heroes.some((hero): boolean => hero.rig === rig));
  assert.deepEqual(heroBodies(ordinary.rigs), [MAGE_RIG]);
  assert.deepEqual(heroBodies(styled.rigs), [MAGE_RIG]);
  assert.deepEqual(styled.wearables, ordinary.wearables);
  const gear = { ...emptyEquipment(), weapon: { base: 'rusted_blade' } };
  const ordinaryLook = lookOf(content, woman, heroBase(content, woman), gear);
  const mageLook = lookOf(content, MAGE_RIG, heroBase(content, MAGE_RIG), gear);
  assert.ok(ordinaryLook.held.length > 0);
  assert.deepEqual(mageLook.held, ordinaryLook.held);
  assert.deepEqual(mageLook.wearables, ['mage_top', 'mage_sleeves', 'mage_gloves', 'mage_leggings', 'mage_boots']);
  assert.deepEqual(lookOf(content, woman, [], wornBasesOf({ chest: 'traveller_coat', legs: 'traveller_trousers', feet: 'traveller_boots' })).wearables, mageLook.wearables);
});

void test('the Mage wears only her own armour in the lobby and loads those pieces in play', (): void => {
  const content = loadContent();
  const zone = must(content.zones.get('hideout'), 'hideout');
  const weapon = 'rusted_blade';
  const worn = { head: 'crown_of_the_struck_hour', chest: 'salvaged_hauberk', hands: 'iron_vambraces', legs: 'iron_greaves', feet: 'iron_sabatons', charm: 'gale_charm' };
  const equipped = wornBasesOf({ weapon, ...worn });
  const base: readonly string[] = heroBase(content, MAGE_RIG);
  const look = lookOf(content, MAGE_RIG, base, equipped);
  assert.deepEqual(new Set(look.wearables), new Set(Object.values(worn).map((id: string): string => `mage_${id}`)));
  assert.deepEqual(look.hidden, []);
  assert.ok(look.held.includes(must(content.itemBases.get(weapon)?.visual, 'weapon visual')));
  const needs = zoneCharacterNeeds(content, zone, equipped, 'woman');
  const defaults: readonly string[] = lookOf(content, MAGE_RIG, base, null).wearables;
  assert.deepEqual(new Set([...needs.wearables].filter((key: string): boolean => key.startsWith('mage/'))),
    new Set([...look.wearables, ...defaults].map((id: string): string => `mage/${id}`)));
});

void test('the Mage has her own wearable for every armour and charm base', (): void => {
  const content = loadContent();
  for (const item of content.itemBases.values()) {
    if (item.material === null && item.slot !== 'charm') continue;
    const ids: readonly string[] = must(item.wearByRig?.get(MAGE_RIG), item.id);
    assert.equal(ids.length, 1, item.id);
    const id: string = must(ids[0], item.id);
    const wearable = must(content.wearables.get(id), id);
    assert.deepEqual(wearable.frames, ['mage'], item.id);
    assert.deepEqual(wearable.covers.includes('hair'), false, item.id);
    assert.equal(wearable.model, item.id.startsWith('traveller_') ? 'models/wear/mage/default.glb' : 'models/wear/mage/wardrobe.glb', item.id);
  }
});
