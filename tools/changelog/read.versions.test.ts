import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChangelogEntry } from '../../src/changelog/entry.ts';
import { CHANGELOG, versionLabel } from '../../src/changelog/entry.ts';
import type { ChangelogFile } from './read.ts';
import { loadChangelog, readChangelog } from './read.ts';

const GOOD: Readonly<Record<string, unknown>> = { date: '2026-12-15', version: '0.6', stage: 'alpha', title: 'Evenings at the Hideout', lines: ['A light rain falls in the Hideout.'] };

function file(name: string, raw: unknown): ChangelogFile {
  return { name, raw };
}

void test('the alpha ran from 0.1 to 0.6 and the beta opens at 1.0', (): void => {
  const entries: readonly ChangelogEntry[] = loadChangelog(CHANGELOG.dir, 'public');
  const labels: readonly string[] = entries.toReversed().map((entry: ChangelogEntry): string => versionLabel(entry));
  assert.deepEqual(labels.slice(0, 7), ['Alpha 0.1', 'Alpha 0.2', 'Alpha 0.3', 'Alpha 0.4', 'Alpha 0.5', 'Alpha 0.6', 'Beta 1.0']);
});

void test('files whose versions do not rise with their dates are refused', (): void => {
  const older: Readonly<Record<string, unknown>> = { ...GOOD, date: '2026-11-15', version: '0.7' };
  assert.throws((): readonly ChangelogEntry[] => readChangelog([file('2026-11-15.json', older), file('2026-12-15.json', GOOD)]), /not above 0\.7/);
});
