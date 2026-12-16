import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChangelogEntry } from '../changelog/entry.ts';
import { noticeLines, WHATS_NEW } from './whats-new.ts';

const ENTRY: ChangelogEntry = {
  date: '2026-12-16',
  version: '1.0',
  stage: 'beta',
  title: 'The beta begins',
  lines: ['One.', 'Two.', 'Three.', 'Four.', 'Five.'],
};

void test('the notice shows only the first few lines and leaves the rest to the patch notes', (): void => {
  assert.deepEqual(noticeLines(ENTRY), ENTRY.lines.slice(0, WHATS_NEW.shownLines));
  assert.ok(WHATS_NEW.shownLines < ENTRY.lines.length);
  assert.deepEqual(noticeLines({ ...ENTRY, lines: ['Only.'] }), ['Only.']);
});
