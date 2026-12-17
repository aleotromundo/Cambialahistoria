import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSupporterTier } from './api.ts';
import { createSupporterApi, FALLBACK_SUPPORTER_PACKS, formatPackPrice, isSafeCheckoutUrl, OFFLINE_PACKS_PAYLOAD } from './supporter-api.ts';

void test('parseSupporterTier accepts only valid tiers and formatPackPrice formats USD cleanly', (): void => {
  assert.equal(parseSupporterTier('wayfarer'), 'wayfarer');
  assert.equal(parseSupporterTier('stormkeeper'), 'stormkeeper');
  assert.equal(parseSupporterTier('warden'), 'warden');
  assert.equal(parseSupporterTier('vip'), null);
  assert.equal(parseSupporterTier(null), null);
  assert.equal(formatPackPrice(500, 'usd'), '$5');
  assert.equal(formatPackPrice(1500, 'usd'), '$15');
  assert.equal(formatPackPrice(3550, 'usd'), '$35.50');
  assert.equal(formatPackPrice(1500, ''), '$15');
  assert.equal(formatPackPrice(1500, 'INVALID'), '$15');
  assert.equal(isSafeCheckoutUrl('https://checkout.stripe.com/c/pay/cs_live_123'), true);
  assert.equal(isSafeCheckoutUrl('https://billing.stripe.com/c/pay/cs_live_123'), false);
  assert.equal(isSafeCheckoutUrl('https://user:pass@checkout.stripe.com/c/pay/cs_live_123'), false);
  assert.equal(isSafeCheckoutUrl('http://checkout.stripe.com/c/pay/cs_live_123'), false);
});

void test('supporter API parses live packs, wall, checkout, confirmation, and falls back when offline', async (): Promise<void> => {
  const api = createSupporterApi('https://theloststorm.com', (url: string, init: RequestInit): Promise<Response> => {
    if (url.endsWith('/v1/supporters/packs')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            enabled: true,
            testMode: false,
            supporterCount: 7,
            packs: FALLBACK_SUPPORTER_PACKS,
          }),
          { status: 200 },
        ),
      );
    }
    if (url.includes('/v1/supporters/wall')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            totalSupporters: 7,
            supporters: [{ displayName: 'Aurelia', tier: 'warden', avatarSeed: 'abc123', since: '2026-12-16T12:00:00.000Z' }],
          }),
          { status: 200 },
        ),
      );
    }
    if (url.endsWith('/v1/supporters/checkout')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            orderId: 'aaaaaaaaaaaaaaaaaaaaaaaa',
            sessionId: 'cs_live_1234567890',
            url: 'https://checkout.stripe.com/c/pay/cs_live_1234567890',
          }),
          { status: 201 },
        ),
      );
    }
    if (url.endsWith('/v1/supporters/confirm')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            highestTier: 'warden',
            order: {
              id: 'aaaaaaaaaaaaaaaaaaaaaaaa',
              packId: 'warden',
              status: 'paid',
              amountCents: 3500,
              currency: 'usd',
              createdAt: '2026-12-16T12:00:00.000Z',
              paidAt: '2026-12-16T12:01:00.000Z',
            },
          }),
          { status: 200 },
        ),
      );
    }
    if (url.endsWith('/v1/supporters/me') && init.method === 'PATCH') {
      return Promise.resolve(new Response(JSON.stringify({ highestTier: 'warden', showOnWall: true, wallName: 'Lady Aurelia' }), { status: 200 }));
    }
    return Promise.resolve(new Response(JSON.stringify({ error: { code: 'not_found', message: 'Not found.' } }), { status: 404 }));
  });

  const packs = await api.packs();
  assert.equal(packs.live, true);
  assert.equal(packs.enabled, true);
  assert.equal(packs.supporterCount, 7);
  assert.equal(packs.packs.length, 3);

  const wall = await api.wall(50);
  assert.equal(wall.live, true);
  assert.equal(wall.totalSupporters, 7);
  assert.equal(wall.supporters.length, 1);
  assert.equal(wall.supporters[0]?.tier, 'warden');

  const checkout = await api.startCheckout({ token: 'tok', packId: 'warden' });
  assert.equal(checkout.kind, 'ok');
  assert.equal(checkout.sessionId, 'cs_live_1234567890');

  const confirmed = await api.confirmSession({ token: 'tok', sessionId: 'cs_live_1234567890' });
  assert.equal(confirmed.kind, 'ok');
  assert.equal(confirmed.highestTier, 'warden');

  const prefs = await api.updatePreferences({ token: 'tok', showOnWall: true, wallName: 'Lady Aurelia' });
  assert.equal(prefs.kind, 'ok');
  assert.equal(prefs.wallName, 'Lady Aurelia');

  const offline = createSupporterApi('https://theloststorm.com', (): Promise<Response> => Promise.reject(new Error('offline')));
  assert.deepEqual(await offline.packs(), OFFLINE_PACKS_PAYLOAD);
  assert.deepEqual(await offline.wall(10), { supporters: [], totalSupporters: 0, live: false });
});

void test('supporter API rejects non-checkout Stripe hosts and drops packs with invalid currency', async (): Promise<void> => {
  const api = createSupporterApi('https://theloststorm.com', (url: string): Promise<Response> => {
    if (url.endsWith('/v1/supporters/packs')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            enabled: true,
            testMode: false,
            supporterCount: 2,
            packs: [
              { id: 'wayfarer', name: 'Wayfarer', priceCents: 500, currency: 'bad-code', summary: 'Invalid currency', perks: [] },
              { id: 'warden', name: 'Warden Patron', priceCents: 3500, currency: 'USD', summary: 'Valid currency', perks: ['Crest'] },
            ],
          }),
          { status: 200 },
        ),
      );
    }
    return Promise.resolve(
      new Response(
        JSON.stringify({
          orderId: 'aaaaaaaaaaaaaaaaaaaaaaaa',
          sessionId: 'cs_live_1234567890',
          url: 'https://dashboard.stripe.com/pay',
        }),
        { status: 201 },
      ),
    );
  });
  const packs = await api.packs();
  assert.equal(packs.packs.length, 1);
  const [firstPack] = packs.packs;
  if (firstPack === undefined) assert.fail('expected warden pack');
  assert.equal(firstPack.id, 'warden');
  assert.equal(firstPack.currency, 'usd');

  const checkout = await api.startCheckout({ token: 'tok', packId: 'wayfarer' });
  assert.equal(checkout.kind, 'error');
  assert.equal(checkout.code, 'invalid_checkout');

  const emptyPacksApi = createSupporterApi('https://theloststorm.com', (): Promise<Response> =>
    Promise.resolve(new Response(JSON.stringify({ enabled: true, testMode: false, supporterCount: 4, packs: [] }), { status: 200 })),
  );
  assert.deepEqual(await emptyPacksApi.packs(), OFFLINE_PACKS_PAYLOAD);
});
