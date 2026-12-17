import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChangelogEntry } from './entry.ts';
import { CHANGELOG, compareVersions, latestEntry, orderChangelog, parseVersion, readChangelogEntry, versionLabel } from './entry.ts';

const RAW: Readonly<Record<string, unknown>> = { date: '2026-12-15', version: '0.6', stage: 'alpha', title: 'Evenings at the Hideout', lines: ['A light rain falls in the Hideout.'] };
const GOOD: ChangelogEntry = readChangelogEntry(RAW, 'good');

function without(name: string): Readonly<Record<string, unknown>> {
  return Object.fromEntries(Object.entries(RAW).filter(([key]: [string, unknown]): boolean => key !== name));
}

function entry(date: string, version: string, stage: ChangelogEntry['stage']): ChangelogEntry {
  return { ...GOOD, date, version, stage };
}

void test('an entry missing its date, version, stage, title or lines is refused', (): void => {
  for (const name of ['date', 'version', 'stage', 'title', 'lines']) {
    assert.throws((): ChangelogEntry => readChangelogEntry(without(name), 'x'), new RegExp(name), name);
  }
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...RAW, lines: [] }, 'x'), /no lines/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...RAW, title: '' }, 'x'), /empty/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...RAW, lines: [''] }, 'x'), /empty/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...RAW, lines: [3] }, 'x'), /string/);
  assert.throws((): ChangelogEntry => readChangelogEntry('entry', 'x'), /object/);
});

void test('an entry with a date that is not a real day, an unknown field, markup or an em dash is refused', (): void => {
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...RAW, date: '2026-02-30' }, 'x'), /calendar date/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...RAW, date: '15 December 2026' }, 'x'), /calendar date/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...RAW, notes: 'more' }, 'x'), /unknown fields notes/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...RAW, lines: ['<b>bold</b>'] }, 'x'), /markup/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...RAW, title: 'Rain \u2014 and wind' }, 'x'), /em dash/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...RAW, lines: Array.from({ length: CHANGELOG.maxLines + 1 }, (): string => 'A line.') }, 'x'), /more than/);
});

void test('a version is two whole numbers and a stage is alpha or beta', (): void => {
  for (const version of ['1', '1.0.0', 'v1.0', '1.x', ' 1.0', '1.0 ', '-1.0', '1,0', '']) {
    assert.throws((): ChangelogEntry => readChangelogEntry({ ...RAW, version }, 'x'), /version/, version);
  }
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...RAW, version: 1 }, 'x'), /version/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...RAW, stage: 'gamma' }, 'x'), /stage/);
  assert.throws((): ChangelogEntry => readChangelogEntry({ ...RAW, stage: 'Beta' }, 'x'), /stage/);
  assert.deepEqual(readChangelogEntry({ ...RAW, version: '1.12', stage: 'beta' }, 'x'), { ...GOOD, version: '1.12', stage: 'beta' });
  assert.deepEqual(parseVersion('10.04'), { major: 10, minor: 4 });
});

void test('versions compare by major then minor as numbers, so 1.10 is above 1.9', (): void => {
  assert.ok(compareVersions('1.10', '1.9') > 0);
  assert.ok(compareVersions('2.0', '1.99') > 0);
  assert.ok(compareVersions('0.6', '1.0') < 0);
  assert.equal(compareVersions('1.0', '1.00'), 0);
});

void test('the label names the stage and the version', (): void => {
  assert.equal(versionLabel(entry('2026-12-16', '1.0', 'beta')), 'Beta 1.0');
  assert.equal(versionLabel(entry('2026-12-15', '0.6', 'alpha')), 'Alpha 0.6');
});

void test('entries come back newest first with versions that rise with the date', (): void => {
  const ordered: readonly ChangelogEntry[] = orderChangelog([entry('2026-12-15', '0.6', 'alpha'), entry('2026-12-20', '1.10', 'beta'), entry('2026-12-16', '1.9', 'beta')]);
  assert.deepEqual(
    ordered.map((one: ChangelogEntry): string => one.version),
    ['1.10', '1.9', '0.6'],
  );
  assert.equal(latestEntry(ordered).version, '1.10');
});

void test('a repeated version, a version that falls, two entries on a day or an alpha after the beta is refused', (): void => {
  assert.throws((): readonly ChangelogEntry[] => orderChangelog([entry('2026-12-15', '1.0', 'beta'), entry('2026-12-16', '1.0', 'beta')]), /repeats the version 1\.0/);
  assert.throws((): readonly ChangelogEntry[] => orderChangelog([entry('2026-12-15', '1.0', 'beta'), entry('2026-12-16', '1.00', 'beta')]), /repeats the version/);
  assert.throws((): readonly ChangelogEntry[] => orderChangelog([entry('2026-12-15', '1.1', 'beta'), entry('2026-12-16', '1.0', 'beta')]), /not above 1\.1/);
  assert.throws((): readonly ChangelogEntry[] => orderChangelog([entry('2026-12-15', '0.6', 'alpha'), entry('2026-12-15', '0.7', 'alpha')]), /two entries/);
  assert.throws((): readonly ChangelogEntry[] => orderChangelog([entry('2026-12-15', '1.0', 'beta'), entry('2026-12-16', '1.1', 'alpha')]), /alpha after the beta/);
  assert.throws((): readonly ChangelogEntry[] => orderChangelog([]), /no entries/);
});
