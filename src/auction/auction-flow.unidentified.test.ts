import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content } from '../../sim/content/types.ts';
import type { PurseEntry } from '../../sim/world/ledger.ts';
import type { Command, ItemInstance, World } from '../../sim/world/types.ts';
import { worldIn } from '../../test/support.ts';
import type { AuctionAnswer, AuctionRules, Listed, ListingPage, MyAuction, Offer, PriceSuggestion, PublicSale, Sale } from '../backend/auction-api.ts';
import type { AuctionHouse } from '../backend/auction.ts';
import { createAuctionFlow } from './auction-flow.ts';
import type { AuctionFlow } from './auction-flow.ts';
import { AUCTION_LINES, pickLine } from './auction-model.ts';

const content: Content = loadContent();
const LEDGER: string = 'itm_AAAAAAAAAAAAAAAAAAAAAA';
const ITEM = { id: LEDGER, base: 'rusted_blade', rarity: 'rare', level: 3, affixes: [] };
const RULES: AuctionRules = { minPrice: 1, maxPrice: 1000, maxListings: 10, cut: 0.1, lifeHours: 48, sellLevel: 3, unidentified: false };
const LISTED: Listed = {
  listing: { id: 'lst_BBBBBBBBBBBBBBBBBBBBBB', item: { ...ITEM, unidentified: true }, price: 40, seller: 'Ash', listedAt: '2026-11-14T10:00:00.000Z', endsAt: null, yours: true },
  entries: [{ id: 8, kind: 'list', gold: 0, item: { ...ITEM, unidentified: true }, direction: 'out' }],
};

interface Rig {
  readonly flow: AuctionFlow;
  readonly world: World;
  readonly offers: Offer[];
}

const FAILED: { readonly kind: 'failed' } = { kind: 'failed' };

function settle(): Promise<void> {
  return new Promise<void>((resolve: () => void): void => {
    setImmediate(resolve);
  });
}

async function opened(rules: AuctionRules): Promise<Rig> {
  const world: World = worldIn(content, content.world.town, 3);
  world.player.inventory = world.player.inventory.map((): ItemInstance | null => null);
  world.player.level = 5;
  world.player.inventory[0] = { uid: 60, base: ITEM.base, rarity: ITEM.rarity, level: ITEM.level, affixes: [], ledger: LEDGER, unidentified: true };
  const offers: Offer[] = [];
  const mine: AuctionAnswer<MyAuction> = { kind: 'ok', value: { listings: [], waiting: { gold: 0, items: [] }, rules, entries: [] } };
  const house: AuctionHouse = {
    browse: (): Promise<AuctionAnswer<ListingPage>> => Promise.resolve({ kind: 'ok', value: { listings: [], page: 1, more: false } }),
    mine: (): Promise<AuctionAnswer<MyAuction>> => Promise.resolve(mine),
    list: (sale: Offer): Promise<AuctionAnswer<Listed>> => {
      offers.push(sale);
      return Promise.resolve({ kind: 'ok', value: LISTED });
    },
    buy: (): Promise<AuctionAnswer<readonly PurseEntry[]>> => Promise.resolve(FAILED),
    cancel: (): Promise<AuctionAnswer<readonly PurseEntry[]>> => Promise.resolve(FAILED),
    collect: (): Promise<AuctionAnswer<readonly PurseEntry[]>> => Promise.resolve(FAILED),
    history: (): Promise<AuctionAnswer<readonly Sale[]>> => Promise.resolve(FAILED),
    sales: (): Promise<AuctionAnswer<readonly PublicSale[]>> => Promise.resolve(FAILED),
    price: (): Promise<AuctionAnswer<PriceSuggestion>> => Promise.resolve(FAILED),
  };
  const flow: AuctionFlow = createAuctionFlow({ house, world: (): World => world, send: (command: Command): void => void command, sync: (): Promise<void> => Promise.resolve(), unverified: (): boolean => true });
  flow.open();
  await settle();
  return { flow, world, offers };
}

void test('a house that does not take unidentified items refuses one and says to identify it', async (): Promise<void> => {
  const state: Rig = await opened(RULES);
  state.flow.pick({ place: 'bag', index: 0 });
  assert.equal(state.flow.state().picked, null);
  assert.deepEqual(state.flow.state().line, pickLine('unidentified'));
});

void test('a house that takes unidentified items lists one and is told it is unidentified', async (): Promise<void> => {
  const state: Rig = await opened({ ...RULES, unidentified: true });
  state.flow.pick({ place: 'bag', index: 0 });
  assert.equal(state.flow.state().picked, LEDGER);
  state.flow.setPrice('40');
  await state.flow.list();
  assert.deepEqual(state.offers, [{ ledger: LEDGER, price: 40, unidentified: true }]);
  assert.deepEqual(state.flow.state().line, AUCTION_LINES.listed);
});
