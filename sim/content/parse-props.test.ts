import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prop } from './parse-props.ts';
import type { PropDef } from './prop-types.ts';

const BASE: Readonly<Record<string, unknown>> = { id: 'tree', model: 'models/world/dead_tree_large.glb', scale: 1, blockRadius: 0, light: null, surfaces: {} };

void test('a prop fades out of the way only when its data says it is an occluder', (): void => {
  const plain: PropDef = prop(BASE, 'props[0]');
  assert.equal(plain.occluder, false);
  const fading: PropDef = prop({ ...BASE, occluder: true }, 'props[0]');
  assert.equal(fading.occluder, true);
  assert.throws((): PropDef => prop({ ...BASE, occluder: 'yes' }, 'props[0]'));
});
