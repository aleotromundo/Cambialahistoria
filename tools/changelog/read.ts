import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContentError } from '../../sim/content/read.ts';
import { orderChangelog, readChangelogEntry } from '../../src/changelog/entry.ts';
import type { ChangelogEntry } from '../../src/changelog/entry.ts';

export interface ChangelogFile {
  readonly name: string;
  readonly raw: unknown;
}

const FILE: RegExp = /^(\d{4}-\d{2}-\d{2})\.json$/;

export function readChangelog(files: readonly ChangelogFile[]): readonly ChangelogEntry[] {
  return orderChangelog(
    files.map((file: ChangelogFile): ChangelogEntry => {
      const named: RegExpExecArray | null = FILE.exec(file.name);
      if (named === null) throw new ContentError(file.name, 'expected a file named YYYY-MM-DD.json');
      const entry: ChangelogEntry = readChangelogEntry(file.raw, file.name);
      if (entry.date !== named[1]) throw new ContentError(file.name, `holds the date ${entry.date}, not the one in its name`);
      return entry;
    }),
  );
}

export function loadChangelog(dir: string): readonly ChangelogEntry[] {
  const names: readonly string[] = readdirSync(dir).filter((name: string): boolean => !name.startsWith('.')).toSorted();
  return readChangelog(
    names.map((name: string): ChangelogFile => {
      const raw: unknown = JSON.parse(readFileSync(join(dir, name), 'utf8'));
      return { name, raw };
    }),
  );
}
