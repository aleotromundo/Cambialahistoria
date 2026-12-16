import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color } from 'three';
import { OutputShader } from 'three/addons/shaders/OutputShader.js';
import { DEFAULT_GRADE } from '../../sim/content/parse-look.ts';
import { applyGrade, createGradeUniforms, GRADE, GRADE_CALL, gradeFragment, gradedOutputPass, tintOf } from './grade.ts';
import type { GradeUniforms } from './grade.ts';

function luma(color: Color): number {
  return color.r * GRADE.luma[0] + color.g * GRADE.luma[1] + color.b * GRADE.luma[2];
}

void test('three still tone-maps the output pass with a custom tone-mapping call the grade wraps', (): void => {
  assert.ok(OutputShader.fragmentShader.includes(GRADE_CALL), 'the output shader no longer calls CustomToneMapping as the grade expects');
  assert.ok(OutputShader.fragmentShader.includes('void main() {'));
});

void test('the grade runs on the tone-mapped colour, once, in the output pass', (): void => {
  const graded: string = gradeFragment(OutputShader.fragmentShader);
  assert.ok(graded.includes('gl_FragColor.rgb = gradeLook( CustomToneMapping( gl_FragColor.rgb ) );'));
  assert.equal(graded.split('vec3 gradeLook(').length, 2);
  assert.throws((): string => gradeFragment('void main() {}'), /no custom tone-mapping call/);
});

void test('a tint changes hue, not brightness', (): void => {
  const tint: Color = tintOf(DEFAULT_GRADE.shadowTint, new Color());
  assert.ok(Math.abs(luma(tint) - 1) < 1e-6);
  assert.ok(tint.b > tint.r, 'the default shadows lean cold');
  const warm: Color = tintOf(DEFAULT_GRADE.highlightTint, new Color());
  assert.ok(warm.r > warm.b, 'the default highlights lean warm');
});

void test('a zone grade reaches the output pass through shared uniforms, so a zone change compiles nothing', (): void => {
  const uniforms: GradeUniforms = createGradeUniforms();
  const pass = gradedOutputPass(uniforms);
  assert.equal(pass.material.uniforms['gradeCurve'], uniforms.gradeCurve);
  const before: string = pass.material.fragmentShader;
  applyGrade(uniforms, { ...DEFAULT_GRADE, contrast: 1.5, saturation: 0.4, shadowAmount: 0.1 });
  assert.equal(pass.material.fragmentShader, before);
  assert.equal(uniforms.gradeCurve.value.x, 1.5);
  assert.equal(uniforms.gradeCurve.value.y, 0.4);
  assert.equal(uniforms.gradeSplit.value.x, 0.1);
  pass.dispose();
});
