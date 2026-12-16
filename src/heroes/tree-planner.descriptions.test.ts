import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, SkillTreeNodeDef } from '../../sim/content/types.ts';
import { buildTreeGraph, formatStatMod, summarizeAllocatedTree } from './tree-planner.ts';

const content: Content = loadContent();

void test('every skill tree node keeps a non-empty description including keystones with stat mods', (): void => {
  const graph = buildTreeGraph(content);
  for (const node of graph.nodes) {
    assert.ok(node.description.length > 0, `node ${node.id} (${node.name}) has an empty description`);
  }
  const deadOfNight: SkillTreeNodeDef | undefined = content.skillTree.find((entry: SkillTreeNodeDef): boolean => entry.name === 'Dead of Night');
  if (deadOfNight !== undefined) {
    const view = graph.byId.get(deadOfNight.id);
    if (view === undefined) assert.fail('Dead of Night missing from tree graph');
    assert.equal(view.description, deadOfNight.description.trim());
    assert.ok(view.description.length > 20, 'Dead of Night description should explain the keystone effect');
  }
});

void test('ratio stats like crit chance, attack speed, and damage percent format with percent signs', (): void => {
  assert.equal(formatStatMod({ stat: 'attackSpeed', op: 'add', value: -0.1 }), '−10% Attack Speed');
  assert.equal(formatStatMod({ stat: 'critChance', op: 'add', value: 0.04 }), '+4% Critical Strike Chance');
  assert.equal(formatStatMod({ stat: 'damagePercent', op: 'add', value: 0.1 }), '+10% Damage');

  const critNodes: readonly string[] = content.skillTree
    .filter((node: SkillTreeNodeDef): boolean => node.statMods.some((mod): boolean => mod.stat === 'critChance' && mod.value > 0))
    .slice(0, 2)
    .map((node: SkillTreeNodeDef): string => node.id);
  assert.ok(critNodes.length > 0);
  const summary = summarizeAllocatedTree(content, critNodes);
  const critLine = summary.stats.find((line): boolean => line.label === 'Critical Strike Chance');
  if (critLine === undefined) assert.fail('expected Critical Strike Chance line');
  assert.match(critLine.value, /^\+[1-9]\d*(?:\.\d)?%$/);
});
