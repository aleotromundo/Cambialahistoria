import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AnimationClip, Group } from 'three';
import { rig } from '../../sim/content/parse-rigs.ts';
import type { LoadedClipFile, PrivateAssets, PrivateClipDeps, PrivateClips } from './private-clips.ts';
import { actionClipIds, loadPrivateClips, readPrivateAssets } from './private-clips.ts';

const BASE: string = 'https://assets.example/storm/';

const MANIFEST: unknown = {
  sfx: {},
  clips: { mixamo_bolt: 'build/clips/mixamo_bolt.glb', mixamo_monster_brute_idle: 'build/clips/mixamo_monster_brute_idle.glb' },
  models: { brute: 'build/models/monsters/brute.glb' },
};

function depsAsking(asked: string[]): PrivateClipDeps {
  return {
    base: BASE,
    fetchJson: (url: string): Promise<unknown> => {
      asked.push(url);
      return Promise.resolve(MANIFEST);
    },
    loadFile: (url: string): Promise<LoadedClipFile> => {
      asked.push(url);
      return Promise.resolve({ animations: [new AnimationClip('mixamo.com', 1, [])], scene: new Group() });
    },
  };
}

void test('the hero clips are the private clips that rig actions name, in every stance', (): void => {
  const hero = rig(
    {
      id: 'hero',
      url: 'man.glb',
      clipFolder: 'clips',
      scale: 1,
      yawOffsetDegrees: 0,
      height: 1.8,
      rootMotionBone: null,
      gaits: [{ clip: 'Walk', groundSpeed: 1 }],
      clips: {
        idle: 'Idle',
        run: 'Run',
        actions: { cast: { clip: 'Cast', impactFraction: 0.3, private: { clip: 'mixamo_bolt', impactFraction: 0.3 } }, attack: { clip: 'Attack', impactFraction: 0.4 } },
        stances: { great: { idle: 'Idle', actions: { slam: { clip: 'Slam', impactFraction: 0.3, private: { clip: 'mixamo_gs_slam', impactFraction: 0.3 } } } } },
      },
      sockets: {},
      hiddenNodes: [],
      bodyParts: {},
    },
    'rig',
  );
  assert.deepEqual([...actionClipIds([hero])].toSorted(), ['mixamo_bolt', 'mixamo_gs_slam']);
});

void test('the hero clips load only the clips asked for, and share one manifest read with the bodies', async (): Promise<void> => {
  const asked: string[] = [];
  const deps: PrivateClipDeps = depsAsking(asked);
  const ready: Promise<PrivateAssets | null> = readPrivateAssets(deps);
  const clips: PrivateClips = await loadPrivateClips(deps, (key: string): boolean => key === 'mixamo_bolt', ready);
  const assets: PrivateAssets | null = await ready;
  assert.deepEqual([...clips.keys()], ['mixamo_bolt']);
  assert.equal(assets?.manifest.models.get('brute'), 'build/models/monsters/brute.glb');
  assert.deepEqual(asked, [`${BASE}manifest.json`, `${BASE}build/clips/mixamo_bolt.glb`]);
});

void test('with no asset base there are no private assets and nothing is fetched', async (): Promise<void> => {
  const asked: string[] = [];
  assert.equal(await readPrivateAssets({ ...depsAsking(asked), base: null }), null);
  assert.deepEqual(asked, []);
});
