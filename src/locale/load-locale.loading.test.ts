import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { KeyValueStore } from '../backend/backend.ts';
import { startLocale } from './load-locale.ts';
import { t } from '../../sim/text/translate.ts';

function memoryStore(): KeyValueStore {
  const values: Map<string, string> = new Map<string, string>();
  return {
    read: (key: string): string | null => values.get(key) ?? null,
    write: (key: string, value: string): boolean => {
      values.set(key, value);
      return true;
    },
    remove: (key: string): void => void values.delete(key),
  };
}

void test('the loading status is translated into Spanish after the locale starts', async (): Promise<void> => {
  await startLocale(memoryStore(), [], { lang: 'en' });
  assert.equal(t('Loading…'), 'Cargando…');
});
