import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anchorOf, CHANGELOG_COPY, fillChangelog, LANDING_PICKS, LATEST_MARK, PAGE_MARK } from './page.ts';
import { CHANGELOG } from '../../src/changelog/entry.ts';
import type { ChangelogEntry, ChangelogHighlight } from '../../src/changelog/entry.ts';

const PICKS: readonly ChangelogHighlight[] = [
  { title: 'Stronger legendaries', text: 'They roll four affixes & more.', image: { src: '/changelog/beta-1-0/legendary.webp', alt: 'A "legendary" tooltip.' } },
  { title: 'New monsters', text: 'Act II gets its own.', image: null },
  { title: 'Relit zones', text: 'Mist and firelight.', image: null },
  { title: 'Forums', text: 'Talk with other players.', image: null },
];

const BETA: ChangelogEntry = {
  date: '2026-12-16',
  version: '1.0',
  stage: 'beta',
  title: 'The beta begins',
  summary: 'The game leaves alpha.',
  highlights: PICKS,
  sections: [
    { heading: 'New', lines: ['Trade unidentified items.'] },
    { heading: 'Balance', lines: ['The hero moves a little slower.'] },
  ],
  tech: ['Run speed is 6.4 metres a second.'],
};

const SHELL: string = `<html><head><title>x</title></head><body>${LATEST_MARK}${PAGE_MARK}</body></html>`;

function between(html: string, start: string, end: string): string {
  const from: number = html.indexOf(start);
  const to: number = html.indexOf(end, from);
  assert.ok(from >= 0 && to > from, start);
  return html.slice(from, to);
}

void test('the changelog page leads with the summary and the highlights, then the headed sections, then the tech notes', (): void => {
  const page: string = between(fillChangelog(SHELL, [BETA]), '<main', '</main>');
  const order: readonly number[] = ['class="update-summary"', 'class="update-picks"', '>New</h3>', '>Balance</h3>', `>${CHANGELOG_COPY.tech}</h3>`].map((part: string): number => page.indexOf(part));
  assert.ok(order.every((at: number): boolean => at > 0));
  assert.deepEqual(order, order.toSorted((a: number, b: number): number => a - b));
  assert.equal((page.match(/class="update-pick[ "]/g) ?? []).length, PICKS.length);
  assert.ok(page.includes('They roll four affixes &amp; more.'));
});

void test('a highlight picture carries its size and description and loads lazily', (): void => {
  const html: string = fillChangelog(SHELL, [BETA]);
  assert.ok(html.includes(`<img class="update-pick-image" src="/changelog/beta-1-0/legendary.webp" width="${CHANGELOG.image.width}" height="${CHANGELOG.image.height}" loading="lazy" decoding="async" alt="A &quot;legendary&quot; tooltip." />`));
  assert.equal((html.match(/update-pick-pictured/g) ?? []).length, 1);
});

void test('the home page shows the summary and the first highlights, and links to the full notes of that update', (): void => {
  const landing: string = between(fillChangelog(SHELL, [BETA]), 'class="changelog-latest"', '<main');
  assert.ok(landing.includes('class="changelog-summary"'));
  assert.equal((landing.match(/class="changelog-pick[ "]/g) ?? []).length, 1);
  assert.ok(landing.includes('Stronger legendaries'));
  assert.ok(!landing.includes('New monsters'));
  assert.ok(!landing.includes('Trade unidentified items.'));
  assert.ok(!landing.includes('Run speed'));
  assert.ok(landing.includes(`href="/changelog/#${anchorOf(BETA)}">${CHANGELOG_COPY.read}</a>`));
});

void test('an entry of plain lines shows them as before on both pages', (): void => {
  const plain: ChangelogEntry = { ...BETA, summary: null, highlights: [], sections: [{ heading: null, lines: ['Rain.'] }], tech: [] };
  const html: string = fillChangelog(SHELL, [plain]);
  assert.ok(html.includes('<ul class="changelog-lines"><li>Rain.</li></ul>'));
  assert.ok(html.includes('<section class="update-section"><ul class="update-lines"><li>Rain.</li></ul></section>'));
  assert.ok(!html.includes('update-heading'));
  assert.ok(!html.includes('pick'));
});

void test('the home page shows the pictured highlights, and the first ones when none has a picture', (): void => {
  const plain: ChangelogEntry = { ...BETA, highlights: PICKS.map((one: ChangelogHighlight): ChangelogHighlight => ({ title: one.title, text: one.text, image: null })) };
  const landing: string = between(fillChangelog(SHELL, [plain]), 'class="changelog-latest"', '<main');
  assert.equal((landing.match(/class="changelog-pick[ "]/g) ?? []).length, LANDING_PICKS);
  assert.ok(!landing.includes('changelog-pick-pictured'));
});
