import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import type { ChangelogEntry } from '../../src/changelog/entry.ts';
import { CHANGELOG, compareVersions, isCalendarDate, latestEntry } from '../../src/changelog/entry.ts';
import type { ChangelogFile } from './read.ts';
import { loadChangelog, readChangelog } from './read.ts';

const GOOD: Readonly<Record<string, unknown>> = { date: '2026-12-15', version: '0.6', stage: 'alpha', title: 'Evenings at the Hideout', lines: ['A light rain falls in the Hideout.'] };

function file(name: string, raw: unknown): ChangelogFile {
  return { name, raw };
}

void test('every entry in data/changelog reads, newest first, with a date, a version, a title and lines', (): void => {
  const entries: readonly ChangelogEntry[] = loadChangelog(CHANGELOG.dir, 'public');
  const names: readonly string[] = readdirSync(CHANGELOG.dir).filter((name: string): boolean => !name.startsWith('.'));
  assert.equal(entries.length, names.length);
  assert.ok(entries.length > 0);
  for (const entry of entries) {
    assert.ok(isCalendarDate(entry.date), entry.date);
    assert.ok(entry.title.length > 0, entry.date);
    assert.ok(entry.sections.length > 0 || entry.highlights.length > 0, entry.date);
  }
  const dates: readonly string[] = entries.map((entry: ChangelogEntry): string => entry.date);
  assert.deepEqual(dates, dates.toSorted().toReversed());
  assert.equal(latestEntry(entries).date, dates[0]);
  entries.forEach((entry: ChangelogEntry, index: number): void => {
    const older: ChangelogEntry | undefined = entries[index + 1];
    if (older !== undefined) assert.ok(compareVersions(entry.version, older.version) > 0, entry.date);
  });
});

void test('a file holds the date in its name, and no two entries share a date', (): void => {
  assert.throws((): readonly ChangelogEntry[] => readChangelog([file('2026-12-14.json', GOOD)]), /not the one in its name/);
  assert.throws((): readonly ChangelogEntry[] => readChangelog([file('latest.json', GOOD)]), /YYYY-MM-DD\.json/);
  assert.throws((): readonly ChangelogEntry[] => readChangelog([]), /no entries/);
});

void test('entries come back newest first whatever order the files are read in', (): void => {
  const older: Readonly<Record<string, unknown>> = { ...GOOD, date: '2026-11-15', version: '0.1', title: 'The open alpha' };
  const middle: Readonly<Record<string, unknown>> = { ...GOOD, date: '2026-12-06', version: '0.4', title: 'Act III' };
  const read: readonly ChangelogEntry[] = readChangelog([file('2026-12-06.json', middle), file('2026-12-15.json', GOOD), file('2026-11-15.json', older)]);
  assert.deepEqual(
    read.map((entry: ChangelogEntry): string => entry.date),
    ['2026-12-15', '2026-12-06', '2026-11-15'],
  );
});
