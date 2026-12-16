import { esc } from '../guide/html.ts';
import type { Crumb } from '../site/head.ts';
import { article, breadcrumbList, ldScript, shareTags, SITE } from '../site/head.ts';
import type { ChangelogEntry } from '../../src/changelog/entry.ts';
import { latestEntry, versionLabel } from '../../src/changelog/entry.ts';

export const CHANGELOG_PATH: string = '/changelog/';
export const LATEST_MARK: string = '<div class="changelog-latest" data-changelog></div>';
export const PAGE_MARK: string = '<div id="changelog"></div>';

export const CHANGELOG_COPY: { readonly title: string; readonly heading: string; readonly kicker: string; readonly lede: string; readonly description: string; readonly more: string } = {
  title: `Changelog · ${SITE.name}`,
  heading: 'Every update',
  kicker: 'Changelog',
  lede: 'What changed in the game, newest first. A new entry lands with every major update.',
  description: `Every major update to ${SITE.name}, the free browser action RPG: new acts, skills, items, co-op and fixes, newest first.`,
  more: 'Every update',
};

const MONTHS: readonly string[] = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const TITLE: RegExp = /<title>[\s\S]*?<\/title>/;

export function formatDate(date: string): string {
  const [year, month, day] = date.split('-');
  const name: string | undefined = MONTHS[Number(month) - 1];
  if (year === undefined || name === undefined || day === undefined) throw new Error(`not a date: ${date}`);
  return `${Number(day)} ${name} ${year}`;
}

export function anchorOf(entry: ChangelogEntry): string {
  return `update-${entry.date}`;
}

function stamp(entry: ChangelogEntry): string {
  return `<time datetime="${esc(entry.date)}">${esc(formatDate(entry.date))}</time>`;
}

function versionTag(entry: ChangelogEntry, className: string): string {
  return `<span class="${className}">${esc(versionLabel(entry))}</span>`;
}

function lineItems(lines: readonly string[]): string {
  return lines.map((line: string): string => `<li>${esc(line)}</li>`).join('');
}

function lineList(entry: ChangelogEntry, className: string): string {
  return `<ul class="${className}">${lineItems(entry.lines)}</ul>`;
}

const LATEST_PREVIEW_LINES: number = 4;

export function latestHtml(entry: ChangelogEntry): string {
  const link: string = `${CHANGELOG_PATH}#${anchorOf(entry)}`;
  const shown: readonly string[] = entry.lines.slice(0, LATEST_PREVIEW_LINES);
  const rest: readonly string[] = entry.lines.slice(LATEST_PREVIEW_LINES);
  const extra: string =
    rest.length > 0
      ? `\n<details class="changelog-extra"><summary class="changelog-extra-toggle">Show ${rest.length} more changes</summary><ul class="changelog-lines changelog-lines-extra">${lineItems(rest)}</ul></details>`
      : '';
  return `<div class="changelog-latest" data-changelog>
<div class="changelog-head">
<p class="changelog-date">${versionTag(entry, 'changelog-version')}${stamp(entry)}</p>
<h3 class="changelog-name"><a href="${esc(link)}">${esc(entry.title)}</a></h3>
<a class="changelog-more" href="${esc(CHANGELOG_PATH)}">${esc(CHANGELOG_COPY.more)}</a>
</div>
<div class="changelog-body">
<ul class="changelog-lines">${lineItems(shown)}</ul>${extra}
</div>
</div>`;
}

export function fillLatest(html: string, entries: readonly ChangelogEntry[]): string {
  return html.replace(LATEST_MARK, (): string => latestHtml(latestEntry(entries)));
}

function updateHtml(entry: ChangelogEntry, index: number): string {
  const latest: string = index === 0 ? '<span class="update-latest">Latest</span>' : '';
  return `<li class="update" id="${esc(anchorOf(entry))}">
<p class="update-date">${versionTag(entry, 'update-version')}${stamp(entry)}${latest}</p>
<div class="update-body">
<h2><a href="#${esc(anchorOf(entry))}">${esc(entry.title)}</a></h2>
${lineList(entry, 'update-lines')}
</div>
</li>`;
}

export function pageBody(entries: readonly ChangelogEntry[]): string {
  return `<div class="site-header-mount" data-site-header></div>
<main class="page changelog-page">
<header class="intro">
<p class="kicker">${esc(CHANGELOG_COPY.kicker)}</p>
<h1>${esc(CHANGELOG_COPY.heading)}</h1>
<p class="lede">${esc(CHANGELOG_COPY.lede)}</p>
</header>
<ol class="updates">
${entries.map(updateHtml).join('\n')}
</ol>
</main>
<footer class="foot">
<p><a href="/">Home</a><span aria-hidden="true">·</span><a href="/heroes/">Heroes &amp; Tree</a><span aria-hidden="true">·</span><a href="/forums/">Forums</a><span aria-hidden="true">·</span><a href="/guide/">Player’s guide</a><span aria-hidden="true">·</span><a href="/support/">Support</a><span aria-hidden="true">·</span><a href="/privacy.html">Privacy</a><span aria-hidden="true">·</span><a href="/terms.html">Terms</a><span aria-hidden="true">·</span><a href="https://openwebarcade.com/games/the-lost-storm">Open Web Arcade</a><span aria-hidden="true">·</span><a href="https://mergestorm.ai">Built by Mergestorm</a></p>
</footer>`;
}

export function changelogCrumbs(): readonly Crumb[] {
  return [
    { name: SITE.name, path: '/' },
    { name: CHANGELOG_COPY.kicker, path: CHANGELOG_PATH },
  ];
}

export function pageHead(entries: readonly ChangelogEntry[]): readonly string[] {
  const latest: ChangelogEntry = latestEntry(entries);
  return [
    `<title>${esc(CHANGELOG_COPY.title)}</title>`,
    `<meta name="description" content="${esc(CHANGELOG_COPY.description)}" />`,
    `<link rel="canonical" href="${esc(SITE.origin + CHANGELOG_PATH)}" />`,
    ...shareTags({ path: CHANGELOG_PATH, title: CHANGELOG_COPY.title, description: CHANGELOG_COPY.description, kind: 'article' }),
    ldScript([breadcrumbList(changelogCrumbs()), { ...article({ path: CHANGELOG_PATH, headline: CHANGELOG_COPY.title, description: CHANGELOG_COPY.description }), dateModified: latest.date }]),
  ];
}

export function fillChangelogPage(html: string, entries: readonly ChangelogEntry[]): string {
  if (!html.includes(PAGE_MARK)) return html;
  return html.replace(TITLE, (): string => pageHead(entries).join('\n    ')).replace(PAGE_MARK, (): string => pageBody(entries));
}

export function fillChangelog(html: string, entries: readonly ChangelogEntry[]): string {
  return fillChangelogPage(fillLatest(html, entries), entries);
}
