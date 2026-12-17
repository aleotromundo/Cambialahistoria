import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChangelogEntry } from '../changelog/entry.ts';
import { noticeItems, WHATS_NEW } from './whats-new.ts';
import type { NoticeItem } from './whats-new.ts';

const PLAIN: ChangelogEntry = {
  date: '2026-12-16',
  version: '1.0',
  stage: 'beta',
  title: 'The beta begins',
  summary: null,
  highlights: [],
  sections: [
    { heading: null, lines: ['One.', 'Two.'] },
    { heading: 'Balance', lines: ['Three.', 'Four.', 'Five.'] },
  ],
  tech: [],
};

const PICKED: ChangelogEntry = {
  ...PLAIN,
  summary: 'The game leaves alpha.',
  highlights: [
    { title: 'Stronger legendaries', text: 'They roll four affixes.', image: null },
    { title: 'New monsters', text: 'Act II gets its own.', image: { src: '/changelog/beta-1-0/act2.webp', alt: 'A monster.' } },
    { title: 'Relit zones', text: 'Mist and firelight.', image: null },
    { title: 'Forums', text: 'Talk with other players.', image: null },
  ],
};

void test('without highlights the notice shows only the first few lines and leaves the rest to the patch notes', (): void => {
  assert.deepEqual(
    noticeItems(PLAIN).map((item: NoticeItem): string => item.text),
    ['One.', 'Two.', 'Three.'].slice(0, WHATS_NEW.shownLines),
  );
  assert.ok(noticeItems(PLAIN).every((item: NoticeItem): boolean => item.title === null));
  assert.deepEqual(noticeItems({ ...PLAIN, sections: [{ heading: null, lines: ['Only.'] }] }), [{ title: null, text: 'Only.' }]);
});

void test('with highlights the notice shows their titles and sentences, never the long lines', (): void => {
  const items: readonly NoticeItem[] = noticeItems(PICKED);
  assert.equal(items.length, Math.min(WHATS_NEW.shownLines, PICKED.highlights.length));
  assert.deepEqual(items[0], { title: 'Stronger legendaries', text: 'They roll four affixes.' });
  assert.ok(items.every((item: NoticeItem): boolean => !['One.', 'Two.', 'Three.'].includes(item.text)));
});
