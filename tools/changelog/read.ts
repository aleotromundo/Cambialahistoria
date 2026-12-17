import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContentError } from '../../sim/content/read.ts';
import { entryImages, orderChangelog, readChangelogEntry } from '../../src/changelog/entry.ts';
import type { ChangelogEntry, ChangelogImage } from '../../src/changelog/entry.ts';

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

export function missingImages(entries: readonly ChangelogEntry[], publicDir: string): readonly string[] {
  return entries.flatMap((entry: ChangelogEntry): readonly string[] =>
    entryImages(entry)
      .filter((image: ChangelogImage): boolean => !existsSync(join(publicDir, image.src)))
      .map((image: ChangelogImage): string => `${entry.date}: ${image.src}`),
  );
}

export function loadChangelog(dir: string, publicDir: string): readonly ChangelogEntry[] {
  const names: readonly string[] = readdirSync(dir).filter((name: string): boolean => !name.startsWith('.')).toSorted();
  const entries: readonly ChangelogEntry[] = readChangelog(
    names.map((name: string): ChangelogFile => {
      const raw: unknown = JSON.parse(readFileSync(join(dir, name), 'utf8'));
      return { name, raw };
    }),
  );
  const missing: readonly string[] = missingImages(entries, publicDir);
  if (missing.length > 0) throw new ContentError(dir, `names pictures that are not in ${publicDir}: ${missing.join(', ')}`);
  return entries;
}
