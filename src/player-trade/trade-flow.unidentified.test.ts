import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content } from '../../sim/content/types.ts';
import type { World } from '../../sim/world/types.ts';
import { createFakeClock, createFakeTimers } from '../../test/backend-support.ts';
import type { FakeClock } from '../../test/backend-support.ts';
import { worldIn } from '../../test/support.ts';
import type { LiveListener } from '../backend/live.ts';
import { createTradeFlow } from './trade-flow.ts';
import type { BagEntry, PlayerTrade } from './trade-flow.ts';
import type { TradeSide } from './trade-protocol.ts';

const content: Content = loadContent();
const PLAIN: string = 'itm_AAAAAAAAAAAAAAAAAAAAAA';
const HIDDEN: string = 'itm_HHHHHHHHHHHHHHHHHHHHHH';
const EMPTY: TradeSide = { items: [], gold: 0, confirmed: false };

interface Rig {
  readonly flow: PlayerTrade;
  readonly sent: unknown[];
}

function rig(unidentified: boolean): Rig {
  const clock: FakeClock = createFakeClock();
  const sent: unknown[] = [];
  const listeners: LiveListener[] = [];
  const world: World = worldIn(content, content.world.town, 3);
  world.player.inventory[0] = { uid: 50, base: 'rusted_blade', rarity: 'magic', level: 3, affixes: [], ledger: PLAIN };
  world.player.inventory[1] = { uid: 51, base: 'rusted_blade', rarity: 'rare', level: 3, affixes: [], ledger: HIDDEN, unidentified: true };
  const flow: PlayerTrade = createTradeFlow({
    live: {
      canTrade: (): boolean => true,
      canTradeUnidentified: (): boolean => unidentified,
      trade: (frame: string): boolean => {
        sent.push(JSON.parse(frame));
        return true;
      },
      subscribe: (listener: LiveListener): (() => void) => {
        listeners.push(listener);
        return (): void => undefined;
      },
    },
    world: (): World => world,
    sync: (): Promise<void> => Promise.resolve(),
    clock: clock.read,
    timers: createFakeTimers(clock).timers,
  });
  for (const listener of listeners) {
    listener({ type: 'trade', frame: { type: 'trade_open', with: 'h1', name: 'Ash' } });
    listener({ type: 'trade', frame: { type: 'trade_state', revision: 0, mine: EMPTY, theirs: EMPTY, countdownEndsAt: null } });
  }
  return { flow, sent };
}

function blockOf(flow: PlayerTrade, ledger: string): BagEntry['block'] | undefined {
  return flow.bag().find((entry: BagEntry): boolean => entry.ledger === ledger)?.block;
}

void test('an unidentified item can be offered to a server that keeps it unidentified, and the offer marks it', (): void => {
  const r: Rig = rig(true);
  assert.equal(blockOf(r.flow, HIDDEN), null);
  r.flow.toggle(PLAIN);
  r.flow.toggle(HIDDEN);
  assert.deepEqual(r.sent.at(-1), { type: 'trade_offer', items: [PLAIN, HIDDEN], gold: 0, unidentified: [HIDDEN] });
});

void test('an older server still refuses unidentified items in a trade', (): void => {
  const r: Rig = rig(false);
  assert.equal(blockOf(r.flow, HIDDEN), 'unidentified');
  assert.equal(blockOf(r.flow, PLAIN), null);
});
