import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

void test('the mobile title stacks both words and lets them fit the viewport', (): void => {
  const css: string = readFileSync(new URL('./title-screen.css', import.meta.url), 'utf8');
  const markup: string = readFileSync(new URL('../play/index.html', import.meta.url), 'utf8');

  assert.match(markup, /<h1><span>Tormenta<\/span><span>Perdida<\/span><\/h1>/);
  assert.match(css, /@media \(max-width: 600px\), \(max-height: 520px\)[\s\S]*?\.title-card h1\s*\{[^}]*white-space:\s*normal;/);
  assert.match(css, /\.title-card h1 span\s*\{\s*display:\s*block;/);
});
