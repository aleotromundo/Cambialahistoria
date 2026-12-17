import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { absolute, SITE } from '../site/head.ts';
import { anchorOf, CHANGELOG_PATH, fillChangelog, formatDate, LATEST_MARK, PAGE_MARK } from './page.ts';
import type { ChangelogEntry } from '../../src/changelog/entry.ts';

const ENTRIES: readonly ChangelogEntry[] = [
  { date: '2026-12-16', version: '1.0', stage: 'beta', title: 'Evenings at the Hideout', summary: null, highlights: [], tech: [], sections: [{ heading: null, lines: ['A light rain falls & you hear it.', 'Every hero carries an aura.'] }] },
  { date: '2026-11-15', version: '0.1', stage: 'alpha', title: 'The open alpha', summary: null, highlights: [], tech: [], sections: [{ heading: null, lines: ['The game opens to everyone.'] }] },
];

void test('a date reads as day, month and year, the same in every time zone', (): void => {
  assert.equal(formatDate('2026-12-01'), '1 December 2026');
  assert.equal(formatDate('2026-11-15'), '15 November 2026');
  assert.throws((): string => formatDate('2026-13-01'));
});

void test('the home page shows the newest entry, its lines escaped, and links to the full changelog', (): void => {
  const html: string = fillChangelog(`<main>${LATEST_MARK}</main>`, ENTRIES);
  assert.ok(!html.includes(LATEST_MARK));
  assert.match(html, /<span class="changelog-version">Beta 1\.0<\/span><time datetime="2026-12-16">16 December 2026<\/time>/);
  assert.ok(html.includes('Evenings at the Hideout'));
  assert.ok(html.includes('A light rain falls &amp; you hear it.'));
  assert.ok(!html.includes('The open alpha'));
  assert.ok(html.includes(`href="${CHANGELOG_PATH}"`));
  assert.ok(html.includes(`href="${CHANGELOG_PATH}#${anchorOf(ENTRIES[0] ?? { date: '', version: '', stage: 'beta', title: '', summary: null, highlights: [], tech: [], sections: [{ heading: null, lines: [] }] })}"`));
});

void test('the changelog page lists every entry newest first, each with its own anchor', (): void => {
  const html: string = fillChangelog(`<html><head><title>x</title></head><body>${PAGE_MARK}</body></html>`, ENTRIES);
  assert.ok(!html.includes(PAGE_MARK));
  const newest: number = html.indexOf('id="update-2026-12-16"');
  const oldest: number = html.indexOf('id="update-2026-11-15"');
  assert.ok(newest > 0 && oldest > newest);
  assert.equal((html.match(/class="update-latest"/g) ?? []).length, 1);
  assert.ok(html.indexOf('<span class="update-version">Beta 1.0</span>') > newest);
  assert.ok(html.indexOf('<span class="update-version">Alfa 0.1</span>') > oldest);
});

void test('the changelog page carries its own title, description, canonical address and structured data', (): void => {
  const html: string = fillChangelog(`<html><head><title>x</title></head><body>${PAGE_MARK}</body></html>`, ENTRIES);
  assert.ok(html.includes(`<title>Changelog · ${SITE.name}</title>`));
  assert.match(html, /<meta name="description" content="[^"]+" \/>/);
  assert.ok(html.includes(`<link rel="canonical" href="${absolute(CHANGELOG_PATH)}" />`));
  assert.ok(html.includes(`<meta property="og:url" content="${absolute(CHANGELOG_PATH)}" />`));
  assert.ok(html.includes('"dateModified":"2026-12-16"'));
  assert.ok(html.includes('"@type":"BreadcrumbList"'));
});

void test('a dollar sign in an entry is printed as written on both pages', (): void => {
  const priced: readonly ChangelogEntry[] = [{ date: '2026-12-15', version: '0.6', stage: 'alpha', title: "A $' title", summary: null, highlights: [], tech: [], sections: [{ heading: null, lines: ["Prices fell 10$$ off, $& and $' stay."] }] }];
  const html: string = fillChangelog(`<html><head><title>x</title></head><body>${LATEST_MARK}${PAGE_MARK}</body></html>`, priced);
  assert.equal((html.match(/Prices fell 10\$\$ off, \$&amp; and \$&#39; stay\./g) ?? []).length, 2);
  assert.ok(html.includes('A $&#39; title'));
});

void test('a page without either mark is left alone', (): void => {
  const html: string = '<html><head><title>Guide</title></head><body><div id="guide"></div></body></html>';
  assert.equal(fillChangelog(html, ENTRIES), html);
});

void test('the changelog shell carries the mark it is built from without adding a release panel to the custom landing page', (): void => {
  assert.ok(!readFileSync('index.html', 'utf8').includes(LATEST_MARK));
  assert.ok(readFileSync('changelog/index.html', 'utf8').includes(PAGE_MARK));
});
