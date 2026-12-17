import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content } from '../../sim/content/types.ts';
import { createWorld } from '../../sim/world/create.ts';
import { enterZone } from '../../sim/world/zones.ts';
import type { Command, ItemInstance, World } from '../../sim/world/types.ts';
import type { LiveEvent, LiveListener } from '../backend/live.ts';
import { createHideoutDrops } from './drops.ts';
import type { HideoutDropBody } from './drops-protocol.ts';

const content: Content = loadContent();

function dropBody(overrides: Partial<HideoutDropBody> = {}): HideoutDropBody {
  return {
    id: 'drp_1',
    item: { id: 'itm_leg', base: 'rusted_blade', rarity: 'legendary', level: 5, affixes: [] },
    x: 10,
    z: 10,
    fromX: 10,
    fromZ: 10,
    by: 'Bo',
    own: false,
    droppedAt: 1000,
    expiresAt: 60_000,
    ...overrides,
  };
}

void test('hideout drops intercepts verified identified drops, walks to pick up shared items, and syncs purse on claim and return', (): void => {
  const world: World = createWorld(content, { seed: 3, save: null });
  const hideout = content.zones.get('hideout');
  assert.ok(hideout !== undefined);
  enterZone(world, hideout, { type: 'start' });

  const listeners: Set<LiveListener> = new Set();
  const sentFrames: string[] = [];
  const commands: Command[] = [];
  const notices: string[] = [];
  const details: (string | undefined)[] = [];
  let syncs: number = 0;

  const drops = createHideoutDrops({
    live: {
      canDrop: (): boolean => true,
      drop: (frame: string): boolean => {
        sentFrames.push(frame);
        return true;
      },
      subscribe: (listener: LiveListener): (() => void) => {
        listeners.add(listener);
        return (): void => {
          listeners.delete(listener);
        };
      },
    },
    content,
    send: (command: Command): void => {
      commands.push(command);
    },
    sync: (): Promise<void> => {
      syncs += 1;
      return Promise.resolve();
    },
    notify: (_tone, title, detail): void => {
      notices.push(title);
      details.push(detail);
    },
    remote: (): boolean => false,
  });

  const emit = (event: LiveEvent): void => {
    for (const listener of listeners) listener(event);
  };

  const verified: ItemInstance = { uid: 1, base: 'rusted_blade', rarity: 'legendary', level: 5, affixes: [], ledger: 'itm_leg' };
  const unid: ItemInstance = { uid: 2, base: 'rusted_blade', rarity: 'legendary', level: 5, affixes: [], ledger: 'itm_unid', unidentified: true };
  const localOnly: ItemInstance = { uid: 3, base: 'rusted_blade', rarity: 'common', level: 1, affixes: [], ledger: null };
  world.player.inventory[0] = verified;
  world.player.inventory[1] = unid;
  world.player.inventory[2] = localOnly;

  assert.equal(drops.dropItem(world, 0), true);
  assert.equal(sentFrames.length, 1);
  assert.equal(world.player.inventory[0], verified);

  assert.equal(drops.dropItem(world, 1), true);
  assert.equal(sentFrames.length, 1);
  assert.equal(notices.length, 1);

  assert.equal(drops.dropItem(world, 2), false);

  const farX: number = world.player.pos.x + 8;
  const farZ: number = world.player.pos.z;
  emit({ type: 'drops', frame: { type: 'hideout_dropped', drop: dropBody({ x: farX, z: farZ, fromX: farX, fromZ: farZ, own: true }) } });
  assert.equal(syncs, 1);
  drops.frame(0.1, world, true);
  const shown = drops.ground();
  assert.equal(shown.length, 1);
  const groundId: number = shown[0]?.id ?? 0;
  assert.ok(groundId < 0);

  assert.equal(drops.pickupDrop(world, groundId), true);
  assert.equal(commands.at(-1)?.type, 'move');
  world.player.pos = { x: farX - 1, z: farZ };
  drops.frame(0.1, world, true);
  assert.equal(commands.at(-1)?.type, 'stop');
  assert.deepEqual(JSON.parse(sentFrames.at(-1) ?? '{}'), { type: 'hideout_pickup', id: 'drp_1' });

  emit({ type: 'drops', frame: { type: 'hideout_drop_claimed', id: 'drp_1', item: dropBody().item, own: false } });
  assert.equal(drops.ground().length, 0);
  assert.equal(syncs, 2);

  emit({ type: 'drops', frame: { type: 'hideout_dropped', drop: dropBody({ id: 'drp_2', own: true }) } });
  emit({ type: 'drops', frame: { type: 'hideout_drop_gone', id: 'drp_2', reason: 'expired' } });
  assert.equal(drops.ground().length, 0);
  assert.equal(syncs, 4);
  assert.ok(details.at(-1)?.includes('timed out') === true);

  emit({ type: 'drops', frame: { type: 'hideout_dropped', drop: dropBody({ id: 'drp_3', own: true }) } });
  emit({ type: 'drops', frame: { type: 'hideout_drop_gone', id: 'drp_3', reason: 'returned' } });
  assert.ok(details.at(-1)?.includes('was returned') === true);

  const inFlight: ItemInstance = { uid: 9, base: 'rusted_blade', rarity: 'legendary', level: 5, affixes: [], ledger: 'itm_inflight' };
  world.player.inventory[0] = inFlight;
  const beforeCount: number = sentFrames.length;
  assert.equal(drops.dropItem(world, 0), true);
  assert.equal(sentFrames.length, beforeCount + 1);
  emit({ type: 'drops', frame: { type: 'hideout_drops', drops: [] } });
  assert.equal(drops.dropItem(world, 0), true);
  assert.equal(sentFrames.length, beforeCount + 1);
});
