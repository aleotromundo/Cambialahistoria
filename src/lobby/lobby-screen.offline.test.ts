import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

void test('the offline classification notice is hidden without changing its connected state', (): void => {
  const css: string = readFileSync(new URL('./lobby-screen.css', import.meta.url), 'utf8');
  const screen: string = readFileSync(new URL('./lobby-screen.ts', import.meta.url), 'utf8');

  assert.match(css, /\.lobby-ladder\.offline\s*\{[^}]*display:\s*none;/);
  assert.match(screen, /if \(lobby === null\) \{\s*ladder\.classList\.add\('offline'\);/);
  assert.match(screen, /mountTitleLobby\(ladder, lobby\);/);
});
