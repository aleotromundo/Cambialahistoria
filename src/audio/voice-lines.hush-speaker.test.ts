import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SpokenClip, VoiceLines } from './voice-lines.ts';
import { createVoiceLines } from './voice-lines.ts';

interface FakeClip extends SpokenClip {
  readonly path: string;
  readonly fades: number[];
}

const IGNORE: () => void = (): void => undefined;
const RELEASE_NOTHING: (path: string | null) => void = (): void => undefined;

function clip(path: string): FakeClip {
  let quiet: () => void = IGNORE;
  let done: () => void = IGNORE;
  const spoken: Promise<void> = new Promise<void>((resolve: (value: void) => void): void => {
    quiet = (): void => resolve();
  });
  const ended: Promise<void> = new Promise<void>((resolve: (value: void) => void): void => {
    done = (): void => resolve();
  });
  const fades: number[] = [];
  return {
    path,
    fades,
    spoken,
    ended,
    fadeOut(seconds: number): void {
      fades.push(seconds);
      quiet();
      done();
    },
  };
}

function settle(turns: number = 10): Promise<void> {
  return turns === 0 ? Promise.resolve() : Promise.resolve().then((): Promise<void> => settle(turns - 1));
}

function rig(): { readonly lines: VoiceLines; readonly playing: FakeClip[] } {
  const playing: FakeClip[] = [];
  const manifest: Readonly<Record<string, string>> = {
    guide: 'voice/guide.mp3',
    trader: 'voice/trader.mp3',
  };
  const lines: VoiceLines = createVoiceLines<string>({
    find: (clipId: string): Promise<string | null> => Promise.resolve(manifest[clipId] ?? null),
    load: (path: string): Promise<string | null> => Promise.resolve(path),
    play: (path: string): SpokenClip => {
      const fresh: FakeClip = clip(path);
      playing.push(fresh);
      return fresh;
    },
    wait: (): Promise<void> => new Promise<void>((): void => undefined),
  });
  return { lines, playing };
}

void test('hushing one speaker fades only that speaker and leaves the others talking', async (): Promise<void> => {
  const { lines, playing } = rig();
  void lines.say('guide', 'guide');
  void lines.say('trader', 'trader');
  await settle();
  assert.deepEqual(lines.speaking(), ['guide', 'trader']);
  lines.hushSpeaker('guide');
  assert.deepEqual(playing.map((entry: FakeClip): number => entry.fades.length), [1, 0]);
  assert.deepEqual(lines.speaking(), ['trader']);
  assert.equal(lines.anySpeaking(), true);
  lines.hushSpeaker('guide');
  assert.deepEqual(playing.map((entry: FakeClip): number => entry.fades.length), [1, 0]);
  lines.hushSpeaker('trader');
  assert.deepEqual(lines.speaking(), []);
  assert.equal(lines.anySpeaking(), false);
});

void test('hushing a speaker still loading drops its line before it plays', async (): Promise<void> => {
  const playing: FakeClip[] = [];
  let release: (path: string | null) => void = RELEASE_NOTHING;
  const lines: VoiceLines = createVoiceLines<string>({
    find: (): Promise<string | null> => Promise.resolve('voice/guide.mp3'),
    load: (): Promise<string | null> => new Promise<string | null>((resolve: (value: string | null) => void): void => {
      release = resolve;
    }),
    play: (path: string): SpokenClip => {
      const fresh: FakeClip = clip(path);
      playing.push(fresh);
      return fresh;
    },
    wait: (): Promise<void> => new Promise<void>((): void => undefined),
  });
  void lines.say('guide', 'guide');
  await settle();
  lines.hushSpeaker('guide');
  release('voice/guide.mp3');
  await settle();
  assert.deepEqual(playing, []);
  assert.deepEqual(lines.speaking(), []);
});
