import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from './content/content.ts';
import type { Content } from './content/types.ts';
import { heroRig } from './hero.ts';
import { frameOf, gearFrame, wearFrames } from './wear.ts';

const content: Content = loadContent();

void test('every hero pictures worn gear on a frame that has the gear models', (): void => {
  const frames: readonly string[] = wearFrames(content);
  for (const hero of content.player.heroes) assert.ok(frames.includes(gearFrame(content, hero.rig)), hero.id);
});

void test('a hero can use an explicitly authored picture frame for visible item art', (): void => {
  const man: string = heroRig(content, 'man');
  assert.equal(gearFrame(content, man), frameOf(content, man));
  const woman: string = heroRig(content, 'woman');
  assert.equal(frameOf(content, woman), 'mage');
  assert.equal(gearFrame(content, woman), frameOf(content, heroRig(content, 'wight_woman')));
});
