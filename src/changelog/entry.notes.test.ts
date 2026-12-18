import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChangelogEntry, ChangelogSection } from './entry.ts';
import { CHANGELOG, entryImages, readChangelogEntry } from './entry.ts';

const NOTES: Readonly<Record<string, unknown>> = {
  date: '2026-12-16',
  version: '1.0',
  stage: 'beta',
  title: 'The beta begins',
  summary: 'The game leaves alpha.',
  highlights: [
    { title: 'Stronger legendaries', text: 'They roll four affixes.', image: { src: '/changelog/beta-1-0/legendary.webp', alt: 'A legendary tooltip.' } },
    { title: 'Forums', text: 'Talk with other players.' },
  ],
  sections: [
    { heading: 'New', lines: ['Trade unidentified items.'] },
    { heading: 'Balance', lines: ['The hero moves a little slower.'] },
  ],
  tech: ['Run speed is 6.4 metres a second.'],
};

function read(raw: Readonly<Record<string, unknown>>): ChangelogEntry {
  return readChangelogEntry(raw, 'x');
}

void test('an entry can lead with a summary and highlights, group its lines under headings and end with tech notes', (): void => {
  const entry: ChangelogEntry = read(NOTES);
  assert.equal(entry.summary, 'The game leaves alpha.');
  assert.deepEqual(entry.highlights[1], { title: 'Forums', text: 'Talk with other players.', image: null });
  assert.deepEqual(
    entry.sections.map((section: ChangelogSection): string | null => section.heading),
    ['New', 'Balance'],
  );
  assert.deepEqual(entry.tech, ['Run speed is 6.4 metres a second.']);
  assert.deepEqual(entryImages(entry), [{ src: '/changelog/beta-1-0/legendary.webp', alt: 'A legendary tooltip.' }]);
});

void test('an entry of plain lines reads as one section with no heading', (): void => {
  const entry: ChangelogEntry = read({ date: '2026-12-15', version: '0.6', stage: 'alpha', title: 'Evenings', lines: ['Rain.'] });
  assert.deepEqual(entry.sections, [{ heading: null, lines: ['Rain.'] }]);
  assert.equal(entry.summary, null);
  assert.deepEqual(entry.highlights, []);
  assert.deepEqual(entry.tech, []);
});

void test('a read entry reads back the same, as the play page embeds it and the game reads it again', (): void => {
  for (const raw of [NOTES, { date: '2026-12-15', version: '0.6', stage: 'alpha', title: 'Evenings', lines: ['Rain.'] }]) {
    const entry: ChangelogEntry = read(raw);
    const again: unknown = JSON.parse(JSON.stringify(entry));
    assert.deepEqual(readChangelogEntry(again, 'again'), entry);
  }
});

void test('highlights stay short so a wall of text cannot come back', (): void => {
  const long: string = 'A'.repeat(CHANGELOG.maxHighlightText + 1);
  assert.throws((): ChangelogEntry => read({ ...NOTES, highlights: [{ title: 'T', text: long }] }), /longer than/);
  assert.throws((): ChangelogEntry => read({ ...NOTES, highlights: [{ title: 'T'.repeat(CHANGELOG.maxHighlightTitle + 1), text: 'Short.' }] }), /longer than/);
  const many: readonly unknown[] = Array.from({ length: CHANGELOG.maxHighlights + 1 }, (): unknown => ({ title: 'T', text: 'Short.' }));
  assert.throws((): ChangelogEntry => read({ ...NOTES, highlights: many }), /more than/);
  assert.throws((): ChangelogEntry => read({ ...NOTES, summary: 'S'.repeat(CHANGELOG.maxSummary + 1) }), /longer than/);
});

void test('a picture lives under /changelog/ as a webp and carries a description', (): void => {
  for (const src of ['/landing/tree.webp', '/changelog/beta-1-0/shot.png', 'https://example.com/changelog/a/b.webp', '/changelog/../x.webp']) {
    assert.throws((): ChangelogEntry => read({ ...NOTES, highlights: [{ title: 'T', text: 'Short.', image: { src, alt: 'A shot.' } }] }), /expected a path/, src);
  }
  assert.throws((): ChangelogEntry => read({ ...NOTES, highlights: [{ title: 'T', text: 'Short.', image: { src: '/changelog/a/b.webp', alt: '' } }] }), /empty/);
  assert.throws((): ChangelogEntry => read({ ...NOTES, highlights: [{ title: 'T', text: 'Short.', image: { src: '/changelog/a/b.webp', alt: 'A.', width: 3 } }] }), /unknown fields width/);
});

void test('lines and sections never mix, and highlights, a summary or tech notes need sections', (): void => {
  assert.throws((): ChangelogEntry => read({ ...NOTES, lines: ['Rain.'] }), /both lines and sections/);
  const plain: Readonly<Record<string, unknown>> = { date: '2026-12-15', version: '0.6', stage: 'alpha', title: 'Evenings', lines: ['Rain.'] };
  assert.throws((): ChangelogEntry => read({ ...plain, summary: 'More.' }), /needs sections/);
  assert.throws((): ChangelogEntry => read({ ...plain, tech: ['More.'] }), /needs sections/);
  assert.throws((): ChangelogEntry => read({ ...NOTES, sections: [] }), /is empty/);
  assert.throws((): ChangelogEntry => read({ ...NOTES, sections: [{ heading: 'New', lines: [] }] }), /no lines/);
  assert.throws((): ChangelogEntry => read({ ...NOTES, sections: [{ heading: 'New', lines: ['A.'], note: 1 }] }), /unknown fields note/);
});

void test('an entry holds at most twelve lines across all its sections', (): void => {
  const lines: readonly string[] = Array.from({ length: 7 }, (_: unknown, index: number): string => `Line ${index + 1}.`);
  const sections: readonly { readonly heading: string; readonly lines: readonly string[] }[] = [
    { heading: 'New', lines },
    { heading: 'Balance', lines },
  ];
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...NOTES, sections }, 'too-long'), /more than 12 lines across its sections/);
});
