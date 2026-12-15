import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContentError, fields, items, text } from '../../sim/content/read.ts';
import type { Fields } from '../../sim/content/read.ts';

export interface ChangelogEntry {
  readonly date: string;
  readonly title: string;
  readonly lines: readonly string[];
}

export interface ChangelogFile {
  readonly name: string;
  readonly raw: unknown;
}

export const CHANGELOG: { readonly dir: string; readonly maxLines: number; readonly maxTitle: number; readonly maxLine: number } = { dir: 'data/changelog', maxLines: 12, maxTitle: 60, maxLine: 220 };

const DATE: RegExp = /^(\d{4})-(\d{2})-(\d{2})$/;
const FILE: RegExp = /^(\d{4}-\d{2}-\d{2})\.json$/;
const BANNED: readonly string[] = ['—'];

export function isCalendarDate(value: string): boolean {
  const match: RegExpExecArray | null = DATE.exec(value);
  if (match === null) return false;
  const year: number = Number(match[1]);
  const month: number = Number(match[2]);
  const day: number = Number(match[3]);
  const parsed: Date = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

function plain(value: string, where: string, limit: number): string {
  const trimmed: string = value.trim();
  if (trimmed === '') throw new ContentError(where, 'is empty');
  if (trimmed !== value) throw new ContentError(where, 'has spaces at an end');
  if (value.length > limit) throw new ContentError(where, `is longer than ${limit} characters`);
  for (const banned of BANNED) if (value.includes(banned)) throw new ContentError(where, 'uses an em dash');
  if (/[<>]/.test(value)) throw new ContentError(where, 'holds markup');
  return value;
}

export function readChangelogEntry(raw: unknown, where: string): ChangelogEntry {
  const source: Fields = fields(raw, where);
  const extra: readonly string[] = Object.keys(source).filter((key: string): boolean => key !== 'date' && key !== 'title' && key !== 'lines');
  if (extra.length > 0) throw new ContentError(where, `has unknown fields ${extra.join(', ')}`);
  const date: string = text(source, 'date', where);
  if (!isCalendarDate(date)) throw new ContentError(`${where}.date`, 'expected a YYYY-MM-DD calendar date');
  const title: string = plain(text(source, 'title', where), `${where}.title`, CHANGELOG.maxTitle);
  const list: readonly unknown[] = items(source['lines'], `${where}.lines`);
  if (list.length === 0) throw new ContentError(`${where}.lines`, 'has no lines');
  if (list.length > CHANGELOG.maxLines) throw new ContentError(`${where}.lines`, `has more than ${CHANGELOG.maxLines} lines`);
  const lines: readonly string[] = list.map((line: unknown, index: number): string => {
    const at: string = `${where}.lines[${index}]`;
    if (typeof line !== 'string') throw new ContentError(at, 'expected a string');
    return plain(line, at, CHANGELOG.maxLine);
  });
  return { date, title, lines };
}

export function readChangelog(files: readonly ChangelogFile[]): readonly ChangelogEntry[] {
  const entries: ChangelogEntry[] = files.map((file: ChangelogFile): ChangelogEntry => {
    const named: RegExpExecArray | null = FILE.exec(file.name);
    if (named === null) throw new ContentError(file.name, 'expected a file named YYYY-MM-DD.json');
    const entry: ChangelogEntry = readChangelogEntry(file.raw, file.name);
    if (entry.date !== named[1]) throw new ContentError(file.name, `holds the date ${entry.date}, not the one in its name`);
    return entry;
  });
  const sorted: ChangelogEntry[] = entries.toSorted((a: ChangelogEntry, b: ChangelogEntry): number => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  sorted.forEach((entry: ChangelogEntry, index: number): void => {
    const next: ChangelogEntry | undefined = sorted[index + 1];
    if (next !== undefined && next.date === entry.date) throw new ContentError(entry.date, 'has two entries');
  });
  if (sorted.length === 0) throw new ContentError(CHANGELOG.dir, 'has no entries');
  return sorted;
}

export function loadChangelog(dir: string): readonly ChangelogEntry[] {
  const names: readonly string[] = readdirSync(dir).filter((name: string): boolean => !name.startsWith('.')).toSorted();
  return readChangelog(names.map((name: string): ChangelogFile => {
    const raw: unknown = JSON.parse(readFileSync(join(dir, name), 'utf8'));
    return { name, raw };
  }));
}

export function latestEntry(entries: readonly ChangelogEntry[]): ChangelogEntry {
  const first: ChangelogEntry | undefined = entries[0];
  if (first === undefined) throw new ContentError(CHANGELOG.dir, 'has no entries');
  return first;
}
