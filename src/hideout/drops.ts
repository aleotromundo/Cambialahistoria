import type { Content } from '../../sim/content/types.ts';
import { isUnidentified } from '../../sim/identify.ts';
import { isStoryItem, itemName } from '../../sim/items.ts';
import { distance } from '../../sim/math.ts';
import type { Vec2 } from '../../sim/math.ts';
import { nearestWalkable } from '../../sim/nav/grid.ts';
import { t } from '../../sim/text/translate.ts';
import type { Command, GroundItem, ItemInstance, World } from '../../sim/world/types.ts';
import type { Live, LiveEvent } from '../backend/live.ts';
import { LIVE_ZONE } from '../backend/live-protocol.ts';
import type { HideoutDropBody, HideoutDropRefusal, HideoutDropsFrame } from './drops-protocol.ts';
import { hideoutDropFrame, hideoutPickupFrame } from './drops-protocol.ts';

export const HIDEOUT_DROP_CLIENT = {
  dropForward: 1.15,
  dropSearch: 2.5,
  pickupMinReach: 2.6,
  landedAge: 1,
} as const;

export interface HideoutDropsOptions {
  readonly live: Pick<Live, 'canDrop' | 'drop' | 'subscribe'>;
  readonly content: Content;
  readonly send: (command: Command) => void;
  readonly sync: () => Promise<void>;
  readonly notify: (tone: 'friend' | 'teleport' | 'warn', title: string, detail?: string) => void;
  readonly remote: () => boolean;
}

export interface HideoutDrops {
  frame(dt: number, world: World, inHideout: boolean): void;
  ground(): readonly GroundItem[];
  dropAt(groundId: number): GroundItem | null;
  dropItem(world: World, inventoryIndex: number): boolean;
  pickupDrop(world: World, groundId: number): boolean;
  clear(): void;
}

interface DropEntry {
  readonly drop: HideoutDropBody;
  readonly ground: GroundItem;
}

export function dropRefusalText(reason: HideoutDropRefusal): string {
  switch (reason) {
    case 'unsupported':
      return t('Shared Hideout drops are not available here.');
    case 'not_here':
      return t('You must be in the Hideout to drop shared items.');
    case 'in_trade':
      return t('Finish your trade before dropping or picking up items.');
    case 'in_copy':
      return t('Leave your party copy first.');
    case 'not_yours':
      return t('That item could not be verified on the server yet.');
    case 'story':
      return t('Story items cannot be dropped.');
    case 'off_floor':
      return t('Move onto open ground to drop that item.');
    case 'too_far':
      return t('Move closer to drop or pick up that item.');
    case 'too_many':
      return t('Too many dropped items are already on the Hideout floor.');
    case 'slow_down':
      return t('Too fast. Wait a moment.');
    case 'gone':
      return t('Someone else already picked that item up.');
    case 'too_soon':
      return t('Wait a moment as the item lands.');
    case 'no_room':
      return t('Your pack and shared stash are full.');
    case 'not_allowed':
      return t('You cannot pick up that item.');
    case 'no_character':
      return t('Your character save is not ready yet.');
  }
  return t('That action could not be completed.');
}

function itemInstanceOf(drop: HideoutDropBody, uid: number): ItemInstance {
  return {
    uid,
    base: drop.item.base,
    rarity: drop.item.rarity,
    level: drop.item.level,
    affixes: drop.item.affixes,
    ledger: drop.item.id,
  };
}

function pickupReach(world: World): number {
  return Math.max(world.content.player.pickupRadius, HIDEOUT_DROP_CLIENT.pickupMinReach);
}

export function createHideoutDrops(options: HideoutDropsOptions): HideoutDrops {
  const { live, content } = options;
  const byDropId: Map<string, DropEntry> = new Map();
  const byGroundId: Map<number, DropEntry> = new Map();
  const pendingDrops: Set<string> = new Set();
  const pendingPickups: Set<string> = new Set();
  let nextGroundId: number = -1;
  let walkingTo: string | null = null;
  let visible: boolean = false;
  let cached: GroundItem[] = [];

  const rebuild = (): void => {
    cached = visible ? [...byDropId.values()].map((entry: DropEntry): GroundItem => entry.ground) : [];
  };

  const add = (drop: HideoutDropBody, age: number): void => {
    const existing: DropEntry | undefined = byDropId.get(drop.id);
    if (existing !== undefined) return;
    const id: number = nextGroundId;
    nextGroundId -= 1;
    const ground: GroundItem = {
      id,
      pos: { x: drop.x, z: drop.z },
      from: { x: drop.fromX, z: drop.fromZ },
      age,
      content: { kind: 'item', item: itemInstanceOf(drop, id) },
      find: null,
      kept: false,
    };
    const entry: DropEntry = { drop, ground };
    byDropId.set(drop.id, entry);
    byGroundId.set(id, entry);
    rebuild();
  };

  const remove = (dropId: string): DropEntry | null => {
    const entry: DropEntry | undefined = byDropId.get(dropId);
    if (entry === undefined) return null;
    byDropId.delete(dropId);
    byGroundId.delete(entry.ground.id);
    pendingPickups.delete(dropId);
    if (walkingTo === dropId) walkingTo = null;
    rebuild();
    return entry;
  };

  const clearFloor = (): void => {
    byDropId.clear();
    byGroundId.clear();
    walkingTo = null;
    rebuild();
  };

  const clear = (): void => {
    pendingDrops.clear();
    pendingPickups.clear();
    clearFloor();
  };

  const replaceSnapshot = (drops: readonly HideoutDropBody[]): void => {
    clearFloor();
    for (const drop of drops) {
      add(drop, HIDEOUT_DROP_CLIENT.landedAge);
      if (drop.own) pendingDrops.delete(drop.item.id);
    }
    for (const dropId of pendingPickups) {
      if (!byDropId.has(dropId)) pendingPickups.delete(dropId);
    }
  };

  const triggerSync = (): void => {
    void options.sync().catch((): void => undefined);
  };

  const receive = (frame: HideoutDropsFrame): void => {
    switch (frame.type) {
      case 'hideout_drops':
        replaceSnapshot(frame.drops);
        return;
      case 'hideout_dropped':
        add(frame.drop, 0);
        if (frame.drop.own) {
          pendingDrops.delete(frame.drop.item.id);
          triggerSync();
        }
        return;
      case 'hideout_picked':
        remove(frame.id);
        return;
      case 'hideout_drop_gone': {
        const gone: DropEntry | null = remove(frame.id);
        if (gone?.drop.own === true) {
          triggerSync();
          const label: string = gone.ground.content.kind === 'item' ? itemName(content, gone.ground.content.item) : t('Item');
          const detail: string = frame.reason === 'expired' ? t('Your Hideout drop timed out') : t('Your Hideout drop was returned');
          options.notify('friend', t('{item} returned to your pack', { item: label }), detail);
        }
        return;
      }
      case 'hideout_drop_claimed': {
        remove(frame.id);
        triggerSync();
        if (!frame.own) {
          const fake: ItemInstance = { uid: 0, base: frame.item.base, rarity: frame.item.rarity, level: frame.item.level, affixes: frame.item.affixes, ledger: frame.item.id };
          options.notify('friend', t('Picked up {item}', { item: itemName(content, fake) }));
        }
        return;
      }
      case 'hideout_drop_refused':
        pendingDrops.clear();
        pendingPickups.clear();
        options.notify('warn', dropRefusalText(frame.reason));
        return;
    }
  };

  live.subscribe((event: LiveEvent): void => {
    if (event.type === 'drops') receive(event.frame);
    if (event.type === 'away' || event.type === 'gone') clear();
  });

  const sendPickup = (dropId: string): void => {
    if (pendingPickups.has(dropId)) return;
    pendingPickups.add(dropId);
    if (!live.drop(hideoutPickupFrame(dropId))) {
      pendingPickups.delete(dropId);
      options.notify('warn', t('Not connected. Try again in a moment.'));
    }
  };

  return {
    frame(dt: number, world: World, inHideout: boolean): void {
      if (visible !== inHideout) {
        visible = inHideout;
        if (!inHideout) walkingTo = null;
        rebuild();
      }
      if (!inHideout) return;
      for (const entry of byDropId.values()) entry.ground.age += dt;
      if (walkingTo === null) return;
      const target: DropEntry | undefined = byDropId.get(walkingTo);
      if (target === undefined) {
        walkingTo = null;
        return;
      }
      if (distance(world.player.pos, target.ground.pos) <= pickupReach(world)) {
        const id: string = target.drop.id;
        walkingTo = null;
        options.send({ type: 'stop' });
        sendPickup(id);
        return;
      }
      if (world.player.intent.type === 'idle' && world.player.path.length === 0) {
        walkingTo = null;
      }
    },
    ground: (): readonly GroundItem[] => cached,
    dropAt: (groundId: number): GroundItem | null => byGroundId.get(groundId)?.ground ?? null,
    dropItem(world: World, inventoryIndex: number): boolean {
      if (world.zone.id !== LIVE_ZONE || options.remote() || !live.canDrop()) return false;
      const item: ItemInstance | null = world.player.inventory[inventoryIndex] ?? null;
      if (item === null) return true;
      if (isStoryItem(world.content, item)) return true;
      if (isUnidentified(item)) {
        options.notify('warn', t('Identify this item before dropping it in the Hideout'));
        return true;
      }
      if (item.ledger === null) return false;
      if (pendingDrops.has(item.ledger)) return true;
      const wanted: Vec2 = {
        x: world.player.pos.x + Math.sin(world.player.facing) * HIDEOUT_DROP_CLIENT.dropForward,
        z: world.player.pos.z + Math.cos(world.player.facing) * HIDEOUT_DROP_CLIENT.dropForward,
      };
      const spot: Vec2 = nearestWalkable(world.grid, wanted, HIDEOUT_DROP_CLIENT.dropSearch) ?? world.player.pos;
      pendingDrops.add(item.ledger);
      if (!live.drop(hideoutDropFrame(item.ledger, spot.x, spot.z))) {
        pendingDrops.delete(item.ledger);
        return false;
      }
      return true;
    },
    pickupDrop(world: World, groundId: number): boolean {
      if (groundId >= 0) return false;
      const entry: DropEntry | undefined = byGroundId.get(groundId);
      if (entry === undefined) return true;
      if (distance(world.player.pos, entry.ground.pos) <= pickupReach(world)) {
        walkingTo = null;
        sendPickup(entry.drop.id);
        return true;
      }
      walkingTo = entry.drop.id;
      options.send({ type: 'move', held: false, dest: { x: entry.ground.pos.x, z: entry.ground.pos.z } });
      return true;
    },
    clear,
  };
}
