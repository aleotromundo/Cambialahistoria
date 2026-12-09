import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BotPlan } from './bot-plan.ts';
import { botStep, createBot } from './bot.ts';
import { loadContent } from './content/content.ts';
import type { Content } from './content/types.ts';
import { generateItem } from './items.ts';
import { createRng } from './rng.ts';
import { createWorld } from './world/create.ts';
import type { Command, ItemInstance, World } from './world/types.ts';

const content: Content = loadContent();
const PLAN: BotPlan = { name: 'bag test', flaskAt: null, manaFlaskAt: null, rolls: false, loot: true, lineSeconds: 0, readSeconds: 0, paths: [], skills: [], route: [], weights: { dps: 0, toughness: 0, mobility: 0 }, focus: null, style: 'stand', keepGap: 0, weapons: 'any', avoid: [] };

void test('a bot keeps its items when the original backpack size is full', (): void => {
  const world: World = createWorld(content, { seed: 73, save: null });
  const sample: ItemInstance = must(generateItem(content, createRng(73), 7300, 1, 'rusted_blade', 'common'), 'item');
  world.player.inventory = Array.from({ length: content.player.inventorySize }, (_: unknown, index: number): ItemInstance => ({ ...sample, uid: 7300 + index }));
  const bot = createBot(world, undefined, null, PLAN);
  const orders: Command[][] = [];
  bot.orders = (commands: readonly Command[]): void => {
    orders.push([...commands]);
  };
  bot.bagChanged = true;

  botStep(bot, []);

  assert.equal(bot.world.player.inventory.length, content.player.inventorySize);
  assert.equal(bot.world.player.inventory.every((held: ItemInstance | null): held is ItemInstance => held !== null), true);
  assert.equal(bot.bagChanged, false);
  assert.equal(bot.discarded.size, 0);
  assert.equal(orders.flat().some((command: Command): boolean => command.type === 'drop'), false);
});

function must<T>(value: T | null, label: string): T {
  assert.ok(value !== null, label);
  return value;
}
