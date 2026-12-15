import { mountChangelog } from './changelog.ts';

const section: Element | null = document.querySelector('section.changelog');
if (section instanceof HTMLElement) mountChangelog(section);
