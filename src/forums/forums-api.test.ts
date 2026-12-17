import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createForumsApi, extractBuildCodes, formatRelativeTime } from './forums-api.ts';

void test('extractBuildCodes finds unique v1 and v2 build parameters in forum post text', (): void => {
  const codes = extractBuildCodes('Check out https://theloststorm.com/heroes/?build=v2.abc_123 and /play/?build=v2.abc_123 or ?build=v1.xyz999.');
  assert.deepEqual(codes, ['v2.abc_123', 'v1.xyz999']);
  assert.deepEqual(extractBuildCodes('No build links here.'), []);
});

void test('formatRelativeTime prints concise relative labels', (): void => {
  const now: number = Date.UTC(2026, 11, 16, 12, 0, 0);
  assert.equal(formatRelativeTime(new Date(now - 20_000).toISOString(), now), 'just now');
  assert.equal(formatRelativeTime(new Date(now - 5 * 60_000).toISOString(), now), '5m ago');
  assert.equal(formatRelativeTime(new Date(now - 3 * 3600_000).toISOString(), now), '3h ago');
  assert.equal(formatRelativeTime(new Date(now - 4 * 86_400_000).toISOString(), now), '4d ago');
});

void test('forums API parses thread lists and surfaces structured errors', async (): Promise<void> => {
  const api = createForumsApi('https://theloststorm.com', (url: string): Promise<Response> => {
    if (url.includes('/v1/forums/threads?')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            threads: [
              {
                id: 't-1',
                category: 'builds',
                title: 'Stormcaller guide',
                authorName: 'Ash',
                avatarSeed: '0123456789abcdef',
                createdAt: '2026-12-16T10:00:00.000Z',
                bumpedAt: '2026-12-16T11:00:00.000Z',
                replyCount: 3,
                pinned: true,
                locked: false,
                preview: 'Try forked lightning.',
                isAuthor: false,
              },
            ],
            total: 1,
            hasMore: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    }
    return Promise.resolve(new Response(JSON.stringify({ error: { code: 'sign_in_required', message: 'Sign in first.' } }), { status: 403 }));
  });

  const listed = await api.listThreads({ category: 'builds', query: '', limit: 20, offset: 0, token: null });
  assert.equal(listed.kind, 'ok');
  assert.equal(listed.threads.length, 1);
  assert.equal(listed.threads[0]?.pinned, true);

  const denied = await api.createThread({ category: 'general', title: 'Hi', body: 'Test', token: 'tok' });
  assert.equal(denied.kind, 'error');
  assert.equal(denied.code, 'sign_in_required');
});
