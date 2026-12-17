import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color } from 'three';
import { dummy, offset, shapeArena } from '../../test/shape-support.ts';
import type { MonsterState, World } from '../../sim/world/types.ts';
import { createMonsterFx, MONSTER_FX } from './monster-fx.ts';
import type { BurstOptions } from './particles.ts';

void test('monsters with a positive shed rate emit shedding motes even without elite mods', (): void => {
  const world: World = shapeArena([]);
  const base: MonsterState = dummy(world, offset(4, 0));
  const rival: MonsterState = { ...base, def: { ...base.def, mods: [], shed: 12 } };
  const deadRival: MonsterState = { ...rival, id: base.id + 1, alive: false };
  const farRival: MonsterState = { ...rival, id: base.id + 2, pos: offset(MONSTER_FX.eliteRange + 10, 0) };
  world.monsters = [rival, deadRival, farRival];

  const emittedAt: number[] = [];
  const fx = createMonsterFx(
    {
      spray(x: number, _y: number, _z: number, _color: Color, count: number, _overrides: Partial<BurstOptions>): void {
        for (let i: number = 0; i < count; i += 1) emittedAt.push(x);
      },
      ring(): void {
        return;
      },
      flashLight(): void {
        return;
      },
      colorOf: (hex: string): Color => new Color(hex),
    },
    (): number => 0.5,
  );

  fx.update(0.5, world);
  assert.equal(emittedAt.length, 6);
  assert.ok(emittedAt.every((x: number): boolean => Math.abs(x - rival.pos.x) < 2));
});
