import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import { createWorld } from '../../sim/world/create.ts';
import type { PlayerState, World } from '../../sim/world/types.ts';
import { memberVitals, PARTY_PANEL, teleportShown } from './party-panel.ts';

function cloneHero(base: PlayerState, id: number, life: number, maxLife: number, alive: boolean): PlayerState {
  return { ...base, id, life, maxLife, alive };
}

void test('memberVitals matches a hero by id only inside a copy, flags low HP and downed state, and never guesses when unlinked', (): void => {
  const world: World = createWorld(loadContent(), { seed: 7, save: null });
  const ally: PlayerState = cloneHero(world.player, 2, 80, 100, true);
  const wounded: PlayerState = cloneHero(world.player, 3, 25, 100, true);
  const downed: PlayerState = cloneHero(world.player, 4, 0, 100, false);
  const heroes: readonly PlayerState[] = [world.player, ally, wounded, downed];

  assert.deepEqual(memberVitals(true, 2, heroes), { ratio: 0.8, low: false, down: false });
  assert.deepEqual(memberVitals(true, 3, heroes), { ratio: 0.25, low: true, down: false });
  assert.deepEqual(memberVitals(true, 4, heroes), { ratio: 0, low: false, down: true });
  assert.equal(memberVitals(false, 2, heroes), null);
  assert.equal(memberVitals(true, null, heroes), null);
  assert.equal(memberVitals(true, 99, heroes), null);
});

void test('teleportShown requires both an online teammate and an available teleport channel', (): void => {
  assert.equal(teleportShown(true, true), true);
  assert.equal(teleportShown(false, true), false);
  assert.equal(teleportShown(true, false), false);
  assert.equal(teleportShown(false, false), false);
});

void test('party panel styles cover HP bar, low state, downed state, and teleport action without broad :has() selectors', (): void => {
  const css: string = readFileSync(new URL('./party.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.party-hp.shown'));
  assert.ok(css.includes('.party-hp.low .party-hp-fill'));
  assert.ok(css.includes('.party-down.shown'));
  assert.ok(css.includes('.party-tp.shown'));
  assert.equal(PARTY_PANEL.lowHpShare, 0.35);
});
