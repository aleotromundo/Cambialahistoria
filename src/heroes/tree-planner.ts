import type { ChartPath, Content, SkillTreeNodeDef, SpecialtyDef, StatMod, TreeNodeKind } from '../../sim/content/types.ts';
import { canAllocate, canRefund, placeLinks, startingPlaces } from '../../sim/progression.ts';
import { armTip } from '../../sim/specialty.ts';
import { BUILD_SHARE, encodeBuild } from '../hud/build-share.ts';
import type { SharedBuild } from '../hud/build-share.ts';

export interface TreeNodeView {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly kind: TreeNodeKind;
  readonly path: string;
  readonly pathName: string;
  readonly pathTint: string;
  readonly specialty: string | null;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly bonuses: readonly string[];
  readonly unlockSkill: string | null;
}

export interface TreeEdgeView {
  readonly key: string;
  readonly from: string;
  readonly to: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface TreePathLabel {
  readonly id: string;
  readonly name: string;
  readonly tint: string;
  readonly x: number;
  readonly y: number;
}

export interface TreeGraph {
  readonly nodes: readonly TreeNodeView[];
  readonly byId: ReadonlyMap<string, TreeNodeView>;
  readonly edges: readonly TreeEdgeView[];
  readonly labels: readonly TreePathLabel[];
  readonly bounds: { readonly left: number; readonly top: number; readonly width: number; readonly height: number };
}

export type ToggleOutcome =
  | { readonly kind: 'ok'; readonly allocated: readonly string[]; readonly added: boolean }
  | { readonly kind: 'refused'; readonly reason: 'max_nodes' | 'connect' | 'specialty' | 'root' | 'split' };

export interface TreeStatLine {
  readonly label: string;
  readonly value: string;
}

export interface TreeBuildTotals {
  readonly points: number;
  readonly maxPoints: number;
  readonly keystones: readonly string[];
  readonly notables: readonly string[];
  readonly unlockedSkills: readonly string[];
  readonly stats: readonly TreeStatLine[];
}

const SCALE: number = 12;
const MARGIN: number = 32;
const RADIUS: Readonly<Record<TreeNodeKind, number>> = { minor: 2.6, notable: 4.5, keystone: 6.4 };
const FALLBACK_TINT: string = '#8fd8ff';

const STAT_LABELS: Readonly<Record<string, string>> = {
  maxLife: 'Max Life',
  lifeRegen: 'Life Regen',
  maxMana: 'Max Mana',
  manaRegen: 'Mana Regen',
  armour: 'Armour',
  moveSpeed: 'Move Speed',
  attackSpeed: 'Attack Speed',
  damageMin: 'Min Damage',
  damageMax: 'Max Damage',
  damagePercent: 'Damage',
  critChance: 'Crit Chance',
  critMultiplier: 'Crit Damage',
  stormResist: 'Storm Resist',
  frostResist: 'Frost Resist',
  fireResist: 'Fire Resist',
  areaPercent: 'Area of Effect',
  cooldownPercent: 'Cooldown Speed',
  leech: 'Life Leech',
  lifeOnHit: 'Life on Hit',
  blockChance: 'Block Chance',
};

export function formatStatName(stat: string): string {
  const known: string | undefined = STAT_LABELS[stat];
  if (known !== undefined) return known;
  return stat.replaceAll(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (ch: string): string => ch.toUpperCase());
}

export function formatStatMod(mod: StatMod): string {
  const sign: string = mod.value >= 0 ? '+' : '';
  const name: string = formatStatName(mod.stat);
  if (mod.op === 'percent') {
    const pct: number = Math.round(mod.value * 100);
    return `${sign}${pct}% ${name}`;
  }
  const rounded: number = Math.round(mod.value * 10) / 10;
  return `${sign}${rounded} ${name}`;
}

function pathInfoOf(content: Content, node: SkillTreeNodeDef): { readonly name: string; readonly tint: string } {
  if (node.common !== null) return { name: 'Common', tint: content.chart.common.tint };
  const path: ChartPath | undefined = content.chart.paths.find((entry: ChartPath): boolean => entry.id === node.path);
  return { name: path?.name ?? 'Origin', tint: path?.tint ?? FALLBACK_TINT };
}

function specialtyNameOf(content: Content, id: string | null): string | null {
  if (id === null) return null;
  const spec: SpecialtyDef | undefined = content.chart.specialties.find((entry: SpecialtyDef): boolean => entry.id === id);
  return spec?.name ?? id;
}

function bonusesOf(content: Content, node: SkillTreeNodeDef): readonly string[] {
  const lines: string[] = node.statMods.map(formatStatMod);
  if (node.unlock !== null) {
    const skillName: string = content.skills.get(node.unlock)?.name ?? node.unlock;
    lines.push(`Unlocks skill: ${skillName}`);
  }
  for (const variant of node.variants) {
    const baseName: string = content.skills.get(variant.skill)?.name ?? variant.skill;
    const nextName: string = content.skills.get(variant.becomes)?.name ?? variant.becomes;
    lines.push(`Transforms ${baseName} into ${nextName}`);
  }
  if (lines.length === 0 && node.description.trim() !== '') lines.push(node.description.trim());
  return lines;
}

export function buildTreeGraph(content: Content): TreeGraph {
  const nodes: TreeNodeView[] = content.skillTree.map((node: SkillTreeNodeDef): TreeNodeView => {
    const pathInfo = pathInfoOf(content, node);
    return {
      id: node.id,
      name: node.name,
      description: node.description,
      kind: node.kind,
      path: node.path,
      pathName: pathInfo.name,
      pathTint: pathInfo.tint,
      specialty: specialtyNameOf(content, node.specialty),
      x: Math.round(node.column * SCALE * 10) / 10,
      y: Math.round(node.row * SCALE * 10) / 10,
      radius: RADIUS[node.kind],
      bonuses: bonusesOf(content, node),
      unlockSkill: node.unlock === null ? null : (content.skills.get(node.unlock)?.name ?? node.unlock),
    };
  });
  const byId: Map<string, TreeNodeView> = new Map<string, TreeNodeView>(nodes.map((node: TreeNodeView): [string, TreeNodeView] => [node.id, node]));
  const links: ReadonlyMap<string, readonly string[]> = placeLinks(content);
  const seenEdges: Set<string> = new Set<string>();
  const edges: TreeEdgeView[] = [];
  for (const node of nodes) {
    for (const neighborId of links.get(node.id) ?? []) {
      const key: string = node.id < neighborId ? `${node.id}|${neighborId}` : `${neighborId}|${node.id}`;
      if (seenEdges.has(key)) continue;
      seenEdges.add(key);
      const other: TreeNodeView | undefined = byId.get(neighborId);
      if (other === undefined) continue;
      edges.push({ key, from: node.id, to: other.id, x1: node.x, y1: node.y, x2: other.x, y2: other.y });
    }
  }
  const labels: TreePathLabel[] = [];
  for (const path of content.chart.paths) {
    const tip: SkillTreeNodeDef | null = armTip(content, path.id);
    if (tip === null) continue;
    const tipView: TreeNodeView | undefined = byId.get(tip.id);
    if (tipView === undefined) continue;
    const dist: number = Math.hypot(tipView.x, tipView.y);
    const factor: number = dist === 0 ? 1 : (dist + 22) / dist;
    labels.push({
      id: path.id,
      name: path.name,
      tint: path.tint,
      x: Math.round(tipView.x * factor * 10) / 10,
      y: Math.round(tipView.y * factor * 10) / 10,
    });
  }
  let minX: number = Infinity;
  let maxX: number = -Infinity;
  let minY: number = Infinity;
  let maxY: number = -Infinity;
  for (const node of nodes) {
    if (node.x < minX) minX = node.x;
    if (node.x > maxX) maxX = node.x;
    if (node.y < minY) minY = node.y;
    if (node.y > maxY) maxY = node.y;
  }
  for (const label of labels) {
    if (label.x - 40 < minX) minX = label.x - 40;
    if (label.x + 40 > maxX) maxX = label.x + 40;
    if (label.y - 16 < minY) minY = label.y - 16;
    if (label.y + 16 > maxY) maxY = label.y + 16;
  }
  const left: number = Math.round((minX - MARGIN) * 10) / 10;
  const top: number = Math.round((minY - MARGIN) * 10) / 10;
  const width: number = Math.round((maxX - minX + MARGIN * 2) * 10) / 10;
  const height: number = Math.round((maxY - minY + MARGIN * 2) * 10) / 10;
  return { nodes, byId, edges, labels, bounds: { left, top, width, height } };
}

export function reachableIds(content: Content, allocated: readonly string[]): ReadonlySet<string> {
  if (allocated.length >= BUILD_SHARE.maxNodes) return new Set<string>();
  const out: Set<string> = new Set<string>();
  if (allocated.length === 0) {
    for (const id of startingPlaces(content)) out.add(id);
    return out;
  }
  const held: ReadonlySet<string> = new Set<string>(allocated);
  const links: ReadonlyMap<string, readonly string[]> = placeLinks(content);
  for (const id of allocated) {
    for (const next of links.get(id) ?? []) {
      if (!held.has(next) && canAllocate(content, allocated, 1, next)) out.add(next);
    }
  }
  return out;
}

export function clampAllocated(allocated: readonly string[]): readonly string[] {
  return allocated.length > BUILD_SHARE.maxNodes ? allocated.slice(0, BUILD_SHARE.maxNodes) : allocated;
}

export function togglePlannedNode(content: Content, allocated: readonly string[], nodeId: string): ToggleOutcome {
  const bounded: readonly string[] = clampAllocated(allocated);
  if (bounded.includes(nodeId)) {
    if (canRefund(content, bounded, nodeId)) {
      return { kind: 'ok', allocated: bounded.filter((id: string): boolean => id !== nodeId), added: false };
    }
    const isRoot: boolean = startingPlaces(content).includes(nodeId);
    return { kind: 'refused', reason: isRoot ? 'root' : 'split' };
  }
  if (bounded.length >= BUILD_SHARE.maxNodes) {
    return { kind: 'refused', reason: 'max_nodes' };
  }
  if (!canAllocate(content, bounded, 1, nodeId)) {
    const node: SkillTreeNodeDef | undefined = content.skillTree.find((entry: SkillTreeNodeDef): boolean => entry.id === nodeId);
    if (node !== undefined && node.specialty !== null) return { kind: 'refused', reason: 'specialty' };
    return { kind: 'refused', reason: 'connect' };
  }
  return { kind: 'ok', allocated: [...bounded, nodeId], added: true };
}

export function searchTreeNodes(graph: TreeGraph, rawQuery: string): ReadonlySet<string> {
  const query: string = rawQuery.trim().toLowerCase();
  if (query === '') return new Set<string>();
  const matches: Set<string> = new Set<string>();
  for (const node of graph.nodes) {
    const haystack: string = `${node.name} ${node.pathName} ${node.specialty ?? ''} ${node.kind} ${node.description} ${node.bonuses.join(' ')}`.toLowerCase();
    if (haystack.includes(query)) matches.add(node.id);
  }
  return matches;
}

export function summarizeAllocatedTree(content: Content, allocated: readonly string[]): TreeBuildTotals {
  const held: ReadonlySet<string> = new Set<string>(allocated);
  const keystones: string[] = [];
  const notables: string[] = [];
  const unlockedSkills: string[] = [];
  const flatTotals: Map<string, number> = new Map<string, number>();
  const pctTotals: Map<string, number> = new Map<string, number>();
  for (const node of content.skillTree) {
    if (!held.has(node.id)) continue;
    if (node.kind === 'keystone') keystones.push(node.name);
    else if (node.kind === 'notable') notables.push(node.name);
    if (node.unlock !== null) {
      const skillName: string = content.skills.get(node.unlock)?.name ?? node.unlock;
      if (!unlockedSkills.includes(skillName)) unlockedSkills.push(skillName);
    }
    for (const mod of node.statMods) {
      if (mod.op === 'percent') {
        pctTotals.set(mod.stat, (pctTotals.get(mod.stat) ?? 0) + mod.value);
      } else {
        flatTotals.set(mod.stat, (flatTotals.get(mod.stat) ?? 0) + mod.value);
      }
    }
  }
  const stats: TreeStatLine[] = [];
  for (const [stat, value] of flatTotals.entries()) {
    if (Math.abs(value) < 0.001) continue;
    const rounded: number = Math.round(value * 10) / 10;
    stats.push({ label: formatStatName(stat), value: `${rounded >= 0 ? '+' : ''}${rounded}` });
  }
  for (const [stat, value] of pctTotals.entries()) {
    const pct: number = Math.round(value * 100);
    if (pct === 0) continue;
    stats.push({ label: formatStatName(stat), value: `${pct >= 0 ? '+' : ''}${pct}%` });
  }
  stats.sort((left: TreeStatLine, right: TreeStatLine): number => left.label.localeCompare(right.label));
  return {
    points: allocated.length,
    maxPoints: BUILD_SHARE.maxNodes,
    keystones,
    notables,
    unlockedSkills,
    stats,
  };
}

export function buildUrls(content: Content, build: SharedBuild, origin: string): { readonly webUrl: string; readonly playUrl: string; readonly encoded: string } {
  const encoded: string = encodeBuild(content, build);
  const param: string = `${BUILD_SHARE.param}=${encodeURIComponent(encoded)}`;
  return {
    encoded,
    webUrl: `${origin}/heroes/?${param}`,
    playUrl: `/play/?${param}`,
  };
}
