import type { KeyValueStore } from '../backend/backend.ts';
import { PLAYED_KEY, readPlayed } from '../launch/played.ts';
import { compareVersions, parseVersion, readChangelogEntry, RELEASE_STAGES } from '../changelog/entry.ts';
import type { ChangelogEntry, ChangelogHighlight, ChangelogSection, ReleaseStage } from '../changelog/entry.ts';
import { t } from '../../sim/text/translate.ts';

export const WHATS_NEW: { readonly seenKey: string; readonly changelogPath: string; readonly shownClass: string; readonly shownLines: number } = {
  seenKey: 'the-lost-storm.seen-version.v1',
  changelogPath: '/changelog/',
  shownClass: 'shown',
  shownLines: 3,
};

export interface NoticeItem {
  readonly title: string | null;
  readonly text: string;
}

export type WhatsNewDecision = { readonly kind: 'none' } | { readonly kind: 'mark'; readonly version: string } | { readonly kind: 'show'; readonly entry: ChangelogEntry };

const NOTHING: WhatsNewDecision = { kind: 'none' };

function seenAtLeast(seen: string | null, latest: string): boolean {
  if (seen === null || parseVersion(seen) === null) return false;
  return compareVersions(seen, latest) >= 0;
}

export function decideWhatsNew(latest: ChangelogEntry | null, seen: string | null, playedSeconds: number): WhatsNewDecision {
  if (latest === null || seenAtLeast(seen, latest.version)) return NOTHING;
  if (playedSeconds <= 0) return { kind: 'mark', version: latest.version };
  return { kind: 'show', entry: latest };
}

export function readLatestUpdate(text: string | null): ChangelogEntry | null {
  if (text === null || text.trim() === '') return null;
  try {
    const raw: unknown = JSON.parse(text);
    return readChangelogEntry(raw, 'latest-update');
  } catch {
    return null;
  }
}

export function whatsNewFor(store: KeyValueStore, latest: ChangelogEntry | null): WhatsNewDecision {
  return decideWhatsNew(latest, store.read(WHATS_NEW.seenKey), readPlayed(store.read(PLAYED_KEY)));
}

export function markSeen(store: KeyValueStore, version: string): void {
  store.write(WHATS_NEW.seenKey, version);
}

export function settleWhatsNew(store: KeyValueStore, latest: ChangelogEntry | null): ChangelogEntry | null {
  const decision: WhatsNewDecision = whatsNewFor(store, latest);
  if (decision.kind === 'show') return decision.entry;
  if (decision.kind === 'mark') markSeen(store, decision.version);
  return null;
}

const STAGE_LABELS: Readonly<Record<ReleaseStage, (version: string) => string>> = {
  alpha: (version: string): string => t('Alpha {version}', { version }),
  beta: (version: string): string => t('Beta {version}', { version }),
};

export function stageLabel(stage: ReleaseStage, version: string): string {
  return STAGE_LABELS[stage](version);
}

export function tagLabel(stage: string | undefined, version: string | undefined): string | null {
  const known: ReleaseStage | undefined = RELEASE_STAGES.find((candidate: ReleaseStage): boolean => candidate === stage);
  if (known === undefined || version === undefined || parseVersion(version) === null) return null;
  return stageLabel(known, version);
}

export function noticeItems(entry: ChangelogEntry): readonly NoticeItem[] {
  if (entry.highlights.length > 0) return entry.highlights.slice(0, WHATS_NEW.shownLines).map((one: ChangelogHighlight): NoticeItem => ({ title: one.title, text: one.text }));
  return entry.sections
    .flatMap((section: ChangelogSection): readonly string[] => section.lines)
    .slice(0, WHATS_NEW.shownLines)
    .map((line: string): NoticeItem => ({ title: null, text: line }));
}

export function updatedHeading(entry: ChangelogEntry): string {
  return t('Updated to {version}', { version: stageLabel(entry.stage, entry.version) });
}
