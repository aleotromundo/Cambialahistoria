import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content } from '../../sim/content/types.ts';
import { startingPlaces } from '../../sim/progression.ts';
import { BUILD_SHARE, decodeBuild } from '../hud/build-share.ts';
import { buildTreeGraph, buildUrls, reachableIds, searchTreeNodes, summarizeAllocatedTree, togglePlannedNode } from './tree-planner.ts';

const content: Content = loadContent();

void test('tree graph loads every skill tree place from content and supports allocation, refund, search, and share URLs', (): void => {
  const graph = buildTreeGraph(content);
  assert.equal(graph.nodes.length, content.skillTree.length);
  assert.ok(graph.nodes.length > 1000);
  assert.ok(graph.edges.length > 1000);
  assert.ok(graph.labels.length > 0);

  const starts: readonly string[] = startingPlaces(content);
  const startId: string | undefined = starts[0];
  assert.ok(startId !== undefined);

  const step1 = togglePlannedNode(content, [], startId);
  assert.equal(step1.kind, 'ok');
  assert.deepEqual(step1.allocated, [startId]);

  const reach = reachableIds(content, step1.allocated);
  assert.ok(reach.size > 0);
  const nextId: string | undefined = [...reach][0];
  assert.ok(nextId !== undefined);

  const step2 = togglePlannedNode(content, step1.allocated, nextId);
  assert.equal(step2.kind, 'ok');
  assert.equal(step2.allocated.length, 2);

  const blockedRoot = togglePlannedNode(content, step2.allocated, startId);
  assert.equal(blockedRoot.kind, 'refused');

  const summary = summarizeAllocatedTree(content, step2.allocated);
  assert.equal(summary.points, 2);
  assert.equal(summary.maxPoints, BUILD_SHARE.maxNodes);

  const urls = buildUrls(content, { name: 'Storm Test', hero: 'woman', level: 10, allocated: step2.allocated, bar: [] }, 'https://theloststorm.com');
  const decoded = decodeBuild(content, urls.encoded);
  assert.ok(decoded !== null);
  assert.deepEqual([...decoded.allocated].toSorted(), [...step2.allocated].toSorted());

  const fireMatches = searchTreeNodes(graph, 'fire');
  assert.ok(fireMatches.size > 0);
});

void test('tree planner enforces BUILD_SHARE.maxNodes cap', (): void => {
  const fakeAllocated: readonly string[] = content.skillTree.slice(0, BUILD_SHARE.maxNodes).map((node): string => node.id);
  const extra = content.skillTree[BUILD_SHARE.maxNodes];
  assert.ok(extra !== undefined);
  const refused = togglePlannedNode(content, fakeAllocated, extra.id);
  assert.equal(refused.kind, 'refused');
  assert.equal(refused.reason, 'max_nodes');
});
