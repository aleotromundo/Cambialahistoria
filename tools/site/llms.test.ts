import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GUIDE_PAGES } from '../guide/site.ts';
import { ANSWERS, answersFor } from './answers.ts';
import { absolute, SITE } from './head.ts';
import { llmsTxt } from './llms.ts';

void test('llms.txt opens in Spanish and links only the game, guide and source code', (): void => {
  const text: string = llmsTxt(true);
  const lines: readonly string[] = text.split('\n');
  assert.equal(lines[0], `# ${SITE.name}`);
  assert.equal(lines[2], `> ${SITE.description}`);
  assert.ok(text.includes(`(${absolute(SITE.playPath)})`));
  for (const page of GUIDE_PAGES) assert.ok(text.includes(`(${absolute(page.href)})`), page.href);
  assert.ok(text.includes('## Jugar'));
  for (const path of ['/heroes/', '/forums/', '/support/', '/changelog/']) assert.ok(!text.includes(absolute(path)), path);
  assert.match(text, /\(https:\/\/github\.com\/[^)]+\): licencia MIT/);
  for (const entry of ANSWERS) assert.ok(text.includes(entry.answer), entry.question);
});

void test('llms.txt claims co-op only when the server is there', (): void => {
  assert.match(llmsTxt(true), /cooperativo/i);
  assert.doesNotMatch(llmsTxt(false), /cooperativo/i);
  for (const entry of answersFor(false)) assert.ok(llmsTxt(false).includes(entry.question));
});

void test('llms.txt links only absolute addresses', (): void => {
  for (const match of llmsTxt(true).matchAll(/\]\(([^)]*)\)/g)) assert.match(match[1] ?? '', /^https:\/\//);
});
