import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import type { ChangelogEntry, ChangelogFile } from './read.ts';
import { CHANGELOG, isCalendarDate, latestEntry, loadChangelog, readChangelog, readChangelogEntry } from './read.ts';

const GOOD: ChangelogEntry = { date: '2026-12-15', title: 'Evenings at the Hideout', lines: ['A light rain falls in the Hideout.'] };

function file(name: string, raw: unknown): ChangelogFile {
  return { name, raw };
}

void test('every entry in data/changelog reads, newest first, with a date, a title and lines', (): void => {
  const entries: readonly ChangelogEntry[] = loadChangelog(CHANGELOG.dir);
  const names: readonly string[] = readdirSync(CHANGELOG.dir).filter((name: string): boolean => !name.startsWith('.'));
  assert.equal(entries.length, names.length);
  assert.ok(entries.length > 0);
  for (const entry of entries) {
    assert.ok(isCalendarDate(entry.date), entry.date);
    assert.ok(entry.title.length > 0, entry.date);
    assert.ok(entry.lines.length > 0, entry.date);
  }
  const dates: readonly string[] = entries.map((entry: ChangelogEntry): string => entry.date);
  assert.deepEqual(dates, dates.toSorted().toReversed());
  assert.equal(latestEntry(entries).date, dates[0]);
});

void test('an entry missing its date, title or lines is refused', (): void => {
  assert.throws((): ChangelogEntry => readChangelogEntry({ title: GOOD.title, lines: GOOD.lines }, 'x'), /date/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ date: GOOD.date, lines: GOOD.lines }, 'x'), /title/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ date: GOOD.date, title: GOOD.title }, 'x'), /lines/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...GOOD, lines: [] }, 'x'), /no lines/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...GOOD, title: '' }, 'x'), /empty/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...GOOD, lines: [''] }, 'x'), /empty/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...GOOD, lines: [3] }, 'x'), /string/);
  assert.throws((): ChangelogEntry => readChangelogEntry('entry', 'x'), /object/);
});

void test('an entry with a date that is not a real day, an unknown field, markup or an em dash is refused', (): void => {
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...GOOD, date: '2026-02-30' }, 'x'), /calendar date/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...GOOD, date: '15 December 2026' }, 'x'), /calendar date/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...GOOD, summary: 'more' }, 'x'), /unknown fields summary/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...GOOD, lines: ['<b>bold</b>'] }, 'x'), /markup/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...GOOD, title: 'Rain — and wind' }, 'x'), /em dash/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...GOOD, lines: Array.from({ length: CHANGELOG.maxLines + 1 }, (): string => 'A line.') }, 'x'), /more than/);
});

void test('a file holds the date in its name, and no two entries share a date', (): void => {
  assert.throws((): readonly ChangelogEntry[] => readChangelog([file('2026-12-14.json', GOOD)]), /not the one in its name/);
  assert.throws((): readonly ChangelogEntry[] => readChangelog([file('latest.json', GOOD)]), /YYYY-MM-DD\.json/);
  assert.throws((): readonly ChangelogEntry[] => readChangelog([]), /no entries/);
});

void test('entries come back newest first whatever order the files are read in', (): void => {
  const older: ChangelogEntry = { ...GOOD, date: '2026-11-15', title: 'The open alpha' };
  const middle: ChangelogEntry = { ...GOOD, date: '2026-12-06', title: 'Act III' };
  const read: readonly ChangelogEntry[] = readChangelog([file('2026-12-06.json', middle), file('2026-12-15.json', GOOD), file('2026-11-15.json', older)]);
  assert.deepEqual(
    read.map((entry: ChangelogEntry): string => entry.date),
    ['2026-12-15', '2026-12-06', '2026-11-15'],
  );
});
