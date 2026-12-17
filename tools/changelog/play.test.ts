import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { ChangelogEntry } from '../../src/changelog/entry.ts';
import { LATEST_UPDATE, readChangelogEntry } from '../../src/changelog/entry.ts';
import { fillPlayPage, PLAY_MARK, scriptJson } from './play.ts';

const ENTRIES: readonly ChangelogEntry[] = [
  { date: '2026-12-16', version: '1.0', stage: 'beta', title: 'The beta begins', summary: null, highlights: [], tech: [], sections: [{ heading: null, lines: ['Every update is numbered.', 'Prices fell 10$$ off, $& stays.'] }] },
  { date: '2026-12-15', version: '0.6', stage: 'alpha', title: 'Evenings at the Hideout', summary: null, highlights: [], tech: [], sections: [{ heading: null, lines: ['A light rain falls.'] }] },
];

const PAGE: string = `<div id="title"><div class="title-card"><h1>The Lost Storm</h1>${PLAY_MARK}<button id="title-enter"></button></div></div>`;

function injected(html: string): unknown {
  const open: string = `<script type="application/json" id="${LATEST_UPDATE.scriptId}">`;
  const start: number = html.indexOf(open);
  assert.ok(start >= 0);
  const end: number = html.indexOf('</script>', start);
  const raw: unknown = JSON.parse(html.slice(start + open.length, end));
  return raw;
}

void test('the play page shows the newest version on the title and carries that entry for the notice', (): void => {
  const html: string = fillPlayPage(PAGE, ENTRIES, 'with-notes');
  assert.ok(!html.includes(PLAY_MARK));
  assert.ok(html.includes('<span class="alpha-tag" data-stage="beta" data-version="1.0">Beta 1.0</span>'));
  assert.deepEqual(readChangelogEntry(injected(html), 'page'), ENTRIES[0]);
});

void test('a portal page gets the version but no notes', (): void => {
  const html: string = fillPlayPage(PAGE, ENTRIES, 'tag-only');
  assert.ok(html.includes('>Beta 1.0</span>'));
  assert.ok(!html.includes(LATEST_UPDATE.scriptId));
});

void test('the carried entry can never close its script early', (): void => {
  const text: string = scriptJson({ line: '</script><script>alert(1)</script>' });
  assert.ok(!text.includes('<'));
  assert.deepEqual(JSON.parse(text), { line: '</script><script>alert(1)</script>' });
});

void test('a page without the title line is left alone, and a title line without the mark fails the build', (): void => {
  const other: string = '<html><body><main></main></body></html>';
  assert.equal(fillPlayPage(other, ENTRIES, 'with-notes'), other);
  assert.throws((): string => fillPlayPage('<p class="title-alpha"><span class="alpha-tag">Alpha</span></p>', ENTRIES, 'with-notes'), /version mark/);
});

void test('the play page carries the version mark the build fills', (): void => {
  const page: string = readFileSync('play/index.html', 'utf8');
  assert.equal(page.split(PLAY_MARK).length, 2);
});
