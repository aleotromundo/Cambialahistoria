import { ContentError, choice, fields, items, text } from '../../sim/content/read.ts';
import type { Fields } from '../../sim/content/read.ts';

export type ReleaseStage = 'alpha' | 'beta';

export interface ChangelogImage {
  readonly src: string;
  readonly alt: string;
}

export interface ChangelogHighlight {
  readonly title: string;
  readonly text: string;
  readonly image: ChangelogImage | null;
}

export interface ChangelogSection {
  readonly heading: string | null;
  readonly lines: readonly string[];
}

export interface ChangelogEntry {
  readonly date: string;
  readonly version: string;
  readonly stage: ReleaseStage;
  readonly title: string;
  readonly summary: string | null;
  readonly highlights: readonly ChangelogHighlight[];
  readonly sections: readonly ChangelogSection[];
  readonly tech: readonly string[];
}

export interface ReleaseVersion {
  readonly major: number;
  readonly minor: number;
}

export const CHANGELOG: {
  readonly dir: string;
  readonly maxLines: number;
  readonly maxTitle: number;
  readonly maxLine: number;
  readonly maxSummary: number;
  readonly maxHighlights: number;
  readonly maxHighlightTitle: number;
  readonly maxHighlightText: number;
  readonly maxSections: number;
  readonly maxHeading: number;
  readonly maxTech: number;
  readonly maxAlt: number;
  readonly image: { readonly width: number; readonly height: number };
} = {
  dir: 'data/changelog',
  maxLines: 12,
  maxTitle: 60,
  maxLine: 220,
  maxSummary: 200,
  maxHighlights: 4,
  maxHighlightTitle: 48,
  maxHighlightText: 160,
  maxSections: 6,
  maxHeading: 32,
  maxTech: 10,
  maxAlt: 200,
  image: { width: 1200, height: 675 },
};

export const LATEST_UPDATE: { readonly scriptId: string; readonly tagSelector: string } = { scriptId: 'latest-update', tagSelector: '#title .alpha-tag' };

export const RELEASE_STAGES: readonly ReleaseStage[] = ['alpha', 'beta'];

const ENTRY_FIELDS: ReadonlySet<string> = new Set<string>(['date', 'version', 'stage', 'title', 'lines', 'summary', 'highlights', 'sections', 'tech']);
const HIGHLIGHT_FIELDS: ReadonlySet<string> = new Set<string>(['title', 'text', 'image']);
const IMAGE_FIELDS: ReadonlySet<string> = new Set<string>(['src', 'alt']);
const SECTION_FIELDS: ReadonlySet<string> = new Set<string>(['heading', 'lines']);
const IMAGE_SRC: RegExp = /^\/changelog\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/;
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

function onlyFields(source: Fields, allowed: ReadonlySet<string>, where: string): void {
  const extra: readonly string[] = Object.keys(source).filter((key: string): boolean => !allowed.has(key));
  if (extra.length > 0) throw new ContentError(where, `has unknown fields ${extra.join(', ')}`);
}

function lineList(raw: unknown, where: string, limit: number): readonly string[] {
  const list: readonly unknown[] = items(raw, where);
  if (list.length === 0) throw new ContentError(where, 'has no lines');
  if (list.length > limit) throw new ContentError(where, `has more than ${limit} lines`);
  return list.map((line: unknown, index: number): string => {
    const at: string = `${where}[${index}]`;
    if (typeof line !== 'string') throw new ContentError(at, 'expected a string');
    return plain(line, at, CHANGELOG.maxLine);
  });
}

function readImage(raw: unknown, where: string): ChangelogImage {
  const source: Fields = fields(raw, where);
  onlyFields(source, IMAGE_FIELDS, where);
  const src: string = text(source, 'src', where);
  if (!IMAGE_SRC.test(src)) throw new ContentError(`${where}.src`, 'expected a path such as /changelog/beta-1-1/lava.webp');
  return { src, alt: plain(text(source, 'alt', where), `${where}.alt`, CHANGELOG.maxAlt) };
}

function readHighlight(raw: unknown, where: string): ChangelogHighlight {
  const source: Fields = fields(raw, where);
  onlyFields(source, HIGHLIGHT_FIELDS, where);
  return {
    title: plain(text(source, 'title', where), `${where}.title`, CHANGELOG.maxHighlightTitle),
    text: plain(text(source, 'text', where), `${where}.text`, CHANGELOG.maxHighlightText),
    image: source['image'] === undefined || source['image'] === null ? null : readImage(source['image'], `${where}.image`),
  };
}

function readSection(raw: unknown, where: string): ChangelogSection {
  const source: Fields = fields(raw, where);
  onlyFields(source, SECTION_FIELDS, where);
  const heading: string | null = source['heading'] === null ? null : plain(text(source, 'heading', where), `${where}.heading`, CHANGELOG.maxHeading);
  return { heading, lines: lineList(source['lines'], `${where}.lines`, CHANGELOG.maxLines) };
}

function readHighlights(raw: unknown, where: string): readonly ChangelogHighlight[] {
  if (raw === undefined) return [];
  const list: readonly unknown[] = items(raw, where);
  if (list.length > CHANGELOG.maxHighlights) throw new ContentError(where, `has more than ${CHANGELOG.maxHighlights} highlights`);
  return list.map((one: unknown, index: number): ChangelogHighlight => readHighlight(one, `${where}[${index}]`));
}

function techLines(raw: unknown, where: string): readonly string[] {
  if (raw === undefined) return [];
  if (Array.isArray(raw) && raw.length === 0) return [];
  return lineList(raw, where, CHANGELOG.maxTech);
}

function readSections(source: Fields, where: string): readonly ChangelogSection[] {
  const hasLines: boolean = source['lines'] !== undefined;
  const hasSections: boolean = source['sections'] !== undefined;
  if (hasLines && hasSections) throw new ContentError(where, 'has both lines and sections');
  if (hasLines) return [{ heading: null, lines: lineList(source['lines'], `${where}.lines`, CHANGELOG.maxLines) }];
  if (!hasSections) throw new ContentError(`${where}.lines`, 'expected lines or sections');
  const list: readonly unknown[] = items(source['sections'], `${where}.sections`);
  if (list.length === 0) throw new ContentError(`${where}.sections`, 'is empty');
  if (list.length > CHANGELOG.maxSections) throw new ContentError(`${where}.sections`, `has more than ${CHANGELOG.maxSections} sections`);
  const sections: readonly ChangelogSection[] = list.map((one: unknown, index: number): ChangelogSection => readSection(one, `${where}.sections[${index}]`));
  const total: number = sections.reduce((sum: number, section: ChangelogSection): number => sum + section.lines.length, 0);
  if (total > CHANGELOG.maxLines) throw new ContentError(`${where}.sections`, `has more than ${CHANGELOG.maxLines} lines across its sections`);
  return sections;
}

export function readChangelogEntry(raw: unknown, where: string): ChangelogEntry {
  const source: Fields = fields(raw, where);
  onlyFields(source, ENTRY_FIELDS, where);
  const date: string = text(source, 'date', where);
  if (!isCalendarDate(date)) throw new ContentError(`${where}.date`, 'expected a YYYY-MM-DD calendar date');
  const version: string = text(source, 'version', where);
  versionOf(version, `${where}.version`);
  const stage: ReleaseStage = choice(source, 'stage', RELEASE_STAGES, where);
  const title: string = plain(text(source, 'title', where), `${where}.title`, CHANGELOG.maxTitle);
  const sections: readonly ChangelogSection[] = readSections(source, where);
  const plainLines: boolean = source['lines'] !== undefined;
  for (const key of ['summary', 'highlights', 'tech']) {
    if (plainLines && source[key] !== undefined) throw new ContentError(`${where}.${key}`, 'needs sections instead of lines');
  }
  const summary: string | null = source['summary'] === undefined || source['summary'] === null ? null : plain(text(source, 'summary', where), `${where}.summary`, CHANGELOG.maxSummary);
  const highlights: readonly ChangelogHighlight[] = readHighlights(source['highlights'], `${where}.highlights`);
  const tech: readonly string[] = techLines(source['tech'], `${where}.tech`);
  return { date, version, stage, title, summary, highlights, sections, tech };
}

export function entryImages(entry: ChangelogEntry): readonly ChangelogImage[] {
  return entry.highlights.flatMap((one: ChangelogHighlight): readonly ChangelogImage[] => (one.image === null ? [] : [one.image]));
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
