import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ShaderChunk } from 'three';
import { installTone, rimFor, STAGE, TONE, toneShader } from './stage.ts';
import type { ZoneAmbience } from '../../sim/content/types.ts';
import { DEFAULT_GRADE, DEFAULT_HAZE } from '../../sim/content/parse-look.ts';

const NIGHT: ZoneAmbience = { background: '#06080d', abyss: '#040508', fogNear: 20, fogFar: 70, skyColor: '#4a5c7c', groundColor: '#100d0b', skyIntensity: 1.1, keyColor: '#9fb3d6', keyIntensity: 0.7, grade: DEFAULT_GRADE, haze: { ...DEFAULT_HAZE, color: '#06080d' } };

void test('the shared tone curve is only the filmic map with its shoulder, so the zone grade lives in the output pass alone', (): void => {
  const shader: string = toneShader();
  assert.match(shader, /ACESFilmicToneMapping\( color \/ \( 1\.0 \+ /);
  assert.ok(shader.includes(String(TONE.shoulder)));
  assert.doesNotMatch(shader, /uniform/);
});

void test('figures get a rim in a dark zone and almost none in white mist', (): void => {
  const dark: number = rimFor(NIGHT).r;
  const white: number = rimFor({ ...NIGHT, background: '#d9dcdf', keyColor: '#f3f5f8', keyIntensity: 0.9 }).r;
  assert.ok(dark > 0.05);
  assert.ok(white < dark * 0.1);
});

void test('the tone curve is installed into the tone-mapping chunk on load, and installing again changes nothing', (): void => {
  assert.ok(ShaderChunk.tonemapping_pars_fragment.includes(toneShader()));
  const before: string = ShaderChunk.tonemapping_pars_fragment;
  installTone();
  assert.equal(ShaderChunk.tonemapping_pars_fragment, before);
});

void test('a bright key never turns the rim into a white outline', (): void => {
  const rim = rimFor({ ...NIGHT, keyColor: '#ffffff', keyIntensity: 8 });
  assert.ok(Math.max(rim.r, rim.g, rim.b) <= STAGE.rimMost + 1e-9);
});
