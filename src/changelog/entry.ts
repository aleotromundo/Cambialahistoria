import { ContentError, choice, fields, items, text } from '../../sim/content/read.ts';
import type { Fields } from '../../sim/content/read.ts';

export type ReleaseStage = 'alpha' | 'beta';

export interface ChangelogEntry {
  readonly date: string;
  readonly version: string;
  readonly stage: ReleaseStage;
  readonly title: string;
  readonly lines: readonly string[];
}

export interface ReleaseVersion {
  readonly major: number;
  readonly minor: number;
}

export const CHANGELOG: { readonly dir: string; readonly maxLines: number; readonly maxTitle: number; readonly maxLine: number } = { dir: 'data/changelog', maxLines: 12, maxTitle: 60, maxLine: 220 };

export const LATEST_UPDATE: { readonly scriptId: string; readonly tagSelector: string } = { scriptId: 'latest-update', tagSelector: '#title .alpha-tag' };

export const RELEASE_STAGES: readonly ReleaseStage[] = ['alpha', 'beta'];

const ENTRY_FIELDS: ReadonlySet<string> = new Set<string>(['date', 'version', 'stage', 'title', 'lines']);
const STAGE_NAMES: Readonly<Record<ReleaseStage, string>> = { alpha: 'Alpha', beta: 'Beta' };
const DATE: RegExp = /^(\d{4})-(\d{2})-(\d{2})$/;
const VERSION: RegExp = /^(\d+)\.(\d+)$/;
const BANNED: readonly string[] = ['\u2014'];

export function isCalendarDate(value: string): boolean {
  const match: RegExpExecArray | null = DATE.exec(value);
  if (match === null) return false;
  const year: number = Number(match[1]);
  const month: number = Number(match[2]);
  const day: number = Number(match[3]);
  const parsed: Date = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

export function parseVersion(value: string): ReleaseVersion | null {
  const match: RegExpExecArray | null = VERSION.exec(value);
  if (match === null) return null;
  const major: number = Number(match[1]);
  const minor: number = Number(match[2]);
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor)) return null;
  return { major, minor };
}

function versionOf(value: string, where: string): ReleaseVersion {
  const parsed: ReleaseVersion | null = parseVersion(value);
  if (parsed === null) throw new ContentError(where, 'expected a version such as 1.0');
  return parsed;
}

export function compareVersions(a: string, b: string): number {
  const left: ReleaseVersion = versionOf(a, a);
  const right: ReleaseVersion = versionOf(b, b);
  return left.major !== right.major ? left.major - right.major : left.minor - right.minor;
}

export function versionLabel(entry: Pick<ChangelogEntry, 'stage' | 'version'>): string {
  return `${STAGE_NAMES[entry.stage]} ${entry.version}`;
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
  const extra: readonly string[] = Object.keys(source).filter((key: string): boolean => !ENTRY_FIELDS.has(key));
  if (extra.length > 0) throw new ContentError(where, `has unknown fields ${extra.join(', ')}`);
  const date: string = text(source, 'date', where);
  if (!isCalendarDate(date)) throw new ContentError(`${where}.date`, 'expected a YYYY-MM-DD calendar date');
  const version: string = text(source, 'version', where);
  versionOf(version, `${where}.version`);
  const stage: ReleaseStage = choice(source, 'stage', RELEASE_STAGES, where);
  const title: string = plain(text(source, 'title', where), `${where}.title`, CHANGELOG.maxTitle);
  const list: readonly unknown[] = items(source['lines'], `${where}.lines`);
  if (list.length === 0) throw new ContentError(`${where}.lines`, 'has no lines');
  if (list.length > CHANGELOG.maxLines) throw new ContentError(`${where}.lines`, `has more than ${CHANGELOG.maxLines} lines`);
  const lines: readonly string[] = list.map((line: unknown, index: number): string => {
    const at: string = `${where}.lines[${index}]`;
    if (typeof line !== 'string') throw new ContentError(at, 'expected a string');
    return plain(line, at, CHANGELOG.maxLine);
  });
  return { date, version, stage, title, lines };
}

function byDateNewestFirst(a: ChangelogEntry, b: ChangelogEntry): number {
  return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
}

export function orderChangelog(entries: readonly ChangelogEntry[]): readonly ChangelogEntry[] {
  if (entries.length === 0) throw new ContentError(CHANGELOG.dir, 'has no entries');
  const sorted: readonly ChangelogEntry[] = entries.toSorted(byDateNewestFirst);
  sorted.forEach((entry: ChangelogEntry, index: number): void => {
    const twin: ChangelogEntry | undefined = sorted.find((other: ChangelogEntry, at: number): boolean => at > index && compareVersions(other.version, entry.version) === 0);
    if (twin !== undefined) throw new ContentError(entry.date, `repeats the version ${entry.version} of ${twin.date}`);
  });
  sorted.forEach((entry: ChangelogEntry, index: number): void => {
    const older: ChangelogEntry | undefined = sorted[index + 1];
    if (older === undefined) return;
    if (older.date === entry.date) throw new ContentError(entry.date, 'has two entries');
    if (compareVersions(entry.version, older.version) <= 0) throw new ContentError(entry.date, `has the version ${entry.version}, not above ${older.version} on ${older.date}`);
    if (entry.stage === 'alpha' && older.stage === 'beta') throw new ContentError(entry.date, `is an alpha after the beta of ${older.date}`);
  });
  return sorted;
}

export function latestEntry(entries: readonly ChangelogEntry[]): ChangelogEntry {
  const first: ChangelogEntry | undefined = entries[0];
  if (first === undefined) throw new ContentError(CHANGELOG.dir, 'has no entries');
  return first;
}
