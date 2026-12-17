import type { AffixDef, Content, ItemBaseDef, ItemSlot, RarityDef } from '../../sim/content/types.ts';
import { ITEM_SLOTS } from '../../sim/content/types.ts';
import { describeMod } from '../../sim/stat-text.ts';
import type { CharacterProfile, WornItem } from '../backend/api.ts';
import { createSupporterBadge } from '../site/supporter-badge.ts';

const SLOT_LABELS: Readonly<Record<ItemSlot, string>> = {
  weapon: 'Weapon',
  head: 'Head',
  chest: 'Chest',
  hands: 'Hands',
  legs: 'Legs',
  feet: 'Feet',
  charm: 'Charm',
};

function formatPlayed(ms: number): string {
  const totalMinutes: number = Math.floor(ms / 60_000);
  const hours: number = Math.floor(totalMinutes / 60);
  const minutes: number = totalMinutes % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function humanizeId(id: string): string {
  return id
    .split(/[_-]+/)
    .filter((part: string): boolean => part !== '')
    .map((part: string): string => `${part.slice(0, 1).toUpperCase()}${part.slice(1)}`)
    .join(' ');
}

function formatAffixLine(content: Content, affixId: string, value: number): string {
  const def: AffixDef | undefined = content.affixes.get(affixId);
  if (def === undefined) return `${humanizeId(affixId)}: ${value}`;
  return describeMod({ stat: def.stat, op: def.op, value });
}

function rarityOf(content: Content, id: string): RarityDef | null {
  return content.rarities.find((entry: RarityDef): boolean => entry.id === id) ?? null;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string = '', text: string = ''): HTMLElementTagNameMap[K] {
  const node: HTMLElementTagNameMap[K] = document.createElement(tag);
  if (className !== '') node.className = className;
  if (text !== '') node.textContent = text;
  return node;
}

export function renderCharacterProfile(host: HTMLElement, content: Content, profile: CharacterProfile): void {
  host.replaceChildren();

  const header: HTMLDivElement = el('div', 'hero-sheet-head');
  const titleWrap: HTMLDivElement = el('div', 'hero-sheet-title');
  const nameRow: HTMLDivElement = el('div', 'hero-sheet-namerow');
  nameRow.append(el('h2', '', profile.name));
  if (profile.supporterTier !== undefined && profile.supporterTier !== null) {
    nameRow.append(createSupporterBadge(profile.supporterTier));
  }
  if (profile.online) nameRow.append(el('span', 'hero-online-pill', 'Online now'));
  const heroLabel: string = profile.hero === 'woman' ? 'Mage' : profile.hero === 'man' ? 'Wayfarer' : 'Hero';
  const meta: HTMLParagraphElement = el(
    'p',
    'hero-sheet-meta',
    `Level ${profile.level} ${heroLabel}${profile.furthest !== '' ? ` · Reached ${profile.furthest}` : ''}`,
  );
  titleWrap.append(nameRow, meta);
  header.append(titleWrap);
  host.append(header);

  const statsGrid: HTMLDivElement = el('div', 'hero-stats-grid');
  const statPairs: readonly { readonly label: string; readonly value: string }[] = [
    { label: 'Time Played', value: formatPlayed(profile.stats.playedMs) },
    { label: 'Kills', value: profile.stats.kills.toLocaleString('en-US') },
    { label: 'Bosses Slain', value: profile.stats.bosses.toLocaleString('en-US') },
    { label: 'Biggest Hit', value: profile.stats.biggestHit.toLocaleString('en-US') },
    { label: 'Gold Looted', value: profile.stats.goldLooted.toLocaleString('en-US') },
    { label: 'Quests Done', value: profile.stats.quests.toLocaleString('en-US') },
    { label: 'Deaths', value: profile.stats.deaths.toLocaleString('en-US') },
    { label: 'Tree Places', value: String(profile.build?.places ?? 0) },
  ];
  for (const item of statPairs) {
    const card: HTMLDivElement = el('div', 'hero-stat-card');
    card.append(el('span', 'hero-stat-label', item.label), el('strong', 'hero-stat-value', item.value));
    statsGrid.append(card);
  }
  host.append(statsGrid);

  if (profile.build !== null) {
    const skillsSection: HTMLDivElement = el('div', 'hero-section');
    skillsSection.append(el('h3', 'hero-section-title', 'Active Skill Bar'));
    const skillRow: HTMLDivElement = el('div', 'hero-skill-bar');
    let shown: number = 0;
    for (const skillId of profile.build.bar) {
      if (skillId === null) continue;
      shown += 1;
      const skill = content.skills.get(skillId);
      const chip: HTMLSpanElement = el('span', 'hero-skill-chip', skill?.name ?? humanizeId(skillId));
      skillRow.append(chip);
    }
    if (shown === 0) skillRow.append(el('span', 'hero-muted', 'No active skills slotted yet.'));
    skillsSection.append(skillRow);
    host.append(skillsSection);
  }

  const gearSection: HTMLDivElement = el('div', 'hero-section');
  gearSection.append(el('h3', 'hero-section-title', 'Equipped Gear'));
  const gearGrid: HTMLDivElement = el('div', 'hero-gear-grid');
  const bySlot: Map<ItemSlot, WornItem> = new Map<ItemSlot, WornItem>(profile.worn.map((item: WornItem): [ItemSlot, WornItem] => [item.slot, item]));
  for (const slot of ITEM_SLOTS) {
    const item: WornItem | undefined = bySlot.get(slot);
    const card: HTMLElement = el('article', item === undefined ? 'hero-gear-card empty' : 'hero-gear-card');
    const slotTag: HTMLSpanElement = el('span', 'hero-gear-slot', SLOT_LABELS[slot]);
    if (item === undefined) {
      card.append(slotTag, el('p', 'hero-gear-empty', 'Empty slot'));
      gearGrid.append(card);
      continue;
    }
    const base: ItemBaseDef | undefined = content.itemBases.get(item.base);
    const rarity: RarityDef | null = rarityOf(content, item.rarity);
    if (rarity !== null) card.style.setProperty('--rarity-color', rarity.color);
    const head: HTMLDivElement = el('div', 'hero-gear-head');
    head.append(slotTag, el('span', 'hero-gear-lvl', `iLvl ${item.level}`));
    const title: HTMLParagraphElement = el('p', 'hero-gear-name', base?.name ?? item.base);
    const rarityLine: HTMLParagraphElement = el('p', 'hero-gear-rarity', rarity?.name ?? item.rarity);
    const affixes: HTMLUListElement = el('ul', 'hero-gear-affixes');
    for (const rolled of item.affixes) {
      affixes.append(el('li', '', formatAffixLine(content, rolled.affix, rolled.value)));
    }
    if (base?.power !== null && base?.power !== undefined) {
      affixes.append(el('li', 'hero-gear-power', base.power.text));
    }
    card.append(head, title, rarityLine, affixes);
    gearGrid.append(card);
  }
  gearSection.append(gearGrid);
  host.append(gearSection);
}
