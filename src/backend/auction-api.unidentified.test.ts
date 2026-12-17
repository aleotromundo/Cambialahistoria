import assert from 'node:assert/strict';
import { test } from 'node:test';
import { content } from '../../test/backend-support.ts';
import { must } from '../../test/support.ts';
import type { FetchFn } from './api.ts';
import { createAuctionApi, readListing, readRules } from './auction-api.ts';
import type { AuctionApi } from './auction-api.ts';
import { readEntries } from './purse-read.ts';

const SERVER: string = 'http://localhost:8787';
const SIGNAL: AbortSignal = new AbortController().signal;
const HIDDEN = { id: 'itm_AAAAAAAAAAAAAAAAAAAAAA', base: 'rusted_blade', rarity: 'rare', level: 3, affixes: [], unidentified: true };
const LISTING = { id: 'lst_BBBBBBBBBBBBBBBBBBBBBB', item: HIDDEN, price: 120, seller: 'Ash', listedAt: '2026-11-14T10:00:00.000Z', endsAt: '2026-11-16T10:00:00.000Z', yours: true };
const RULES = { minPrice: 1, maxPrice: 1_000_000, maxListings: 10, cut: 0.1, lifeHours: 48, sellLevel: 3 };

function client(status: number, body: unknown): { readonly api: AuctionApi; readonly bodies: unknown[] } {
  const bodies: unknown[] = [];
  const fetchFn: FetchFn = (_url: string, init: RequestInit): Promise<Response> => {
    bodies.push(typeof init.body === 'string' ? JSON.parse(init.body) : null);
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
  };
  return { api: createAuctionApi(SERVER, fetchFn, content), bodies };
}

void test('the house takes unidentified items only when its rules say so', (): void => {
  assert.equal(must(readRules(RULES), 'rules').unidentified, false);
  assert.equal(must(readRules({ ...RULES, unidentified: 'yes' }), 'rules').unidentified, false);
  assert.equal(must(readRules({ ...RULES, unidentified: true }), 'rules').unidentified, true);
});

void test('a listing and a purse entry keep an item unidentified, and nothing else marks one', (): void => {
  assert.deepEqual(readListing(content, LISTING), LISTING);
  assert.equal('unidentified' in must(readListing(content, { ...LISTING, item: { ...HIDDEN, unidentified: false } }), 'listing').item, false);
  const entries = must(readEntries(content, [{ id: 3, kind: 'cancel', gold: 0, item: HIDDEN, direction: 'in' }]), 'entries');
  assert.equal(must(entries[0], 'entry').item?.unidentified, true);
});

void test('listing an unidentified item tells the house it is unidentified', async (): Promise<void> => {
  const { api, bodies } = client(201, { listing: LISTING, entries: [] });
  const answer = await api.list('tok', { ledger: HIDDEN.id, price: 120, unidentified: true }, 6, SIGNAL);
  assert.equal(answer.kind, 'ok');
  assert.deepEqual(bodies, [{ item: HIDDEN.id, price: 120, purse: 6, unidentified: true }]);
});
