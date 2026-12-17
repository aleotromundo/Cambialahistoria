import { esc } from '../guide/html.ts';
import { LATEST_UPDATE, latestEntry, versionLabel } from '../../src/changelog/entry.ts';
import type { ChangelogEntry } from '../../src/changelog/entry.ts';

export type PlayNotes = 'with-notes' | 'tag-only';

export const PLAY_MARK: string = '<p class="title-alpha"><span class="alpha-tag" data-version-tag></span></p>';

const PLAY_HINT: string = 'class="title-alpha"';

export function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

export function versionTagHtml(entry: ChangelogEntry): string {
  return `<p class="title-alpha"><span class="alpha-tag" data-stage="${esc(entry.stage)}" data-version="${esc(entry.version)}">${esc(versionLabel(entry))}</span></p>`;
}

export function latestUpdateScript(entry: ChangelogEntry): string {
  return `<script type="application/json" id="${esc(LATEST_UPDATE.scriptId)}">${scriptJson(entry)}</script>`;
}

export function fillPlayPage(html: string, entries: readonly ChangelogEntry[], notes: PlayNotes): string {
  if (!html.includes(PLAY_HINT)) return html;
  if (!html.includes(PLAY_MARK)) throw new Error(`the play page has a title-alpha line without the version mark ${PLAY_MARK}`);
  const latest: ChangelogEntry = latestEntry(entries);
  const filled: string = notes === 'with-notes' ? `${versionTagHtml(latest)}\n          ${latestUpdateScript(latest)}` : versionTagHtml(latest);
  return html.replace(PLAY_MARK, (): string => filled);
}
