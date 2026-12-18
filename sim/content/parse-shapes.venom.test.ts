import assert from 'node:assert/strict';
import { test } from 'node:test';
import { skillPress } from './parse-shapes.ts';
import { ContentError } from './read.ts';

void test('a burn is fire unless it names venom, and an unknown kind is rejected', (): void => {
  assert.equal(skillPress({ burn: { duration: 1, tick: 0.5, share: 0.25 } }, 'x').burn?.kind, 'fire');
  assert.equal(skillPress({ burn: { kind: 'venom', duration: 1, tick: 0.5, share: 0.25 } }, 'x').burn?.kind, 'venom');
  assert.throws(() => skillPress({ burn: { kind: 'acid', duration: 1, tick: 0.5, share: 0.25 } }, 'x'), ContentError);
});
