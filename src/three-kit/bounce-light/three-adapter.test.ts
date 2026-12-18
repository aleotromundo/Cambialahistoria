import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, ShaderLib } from 'three';
import { missingLines, threeSource } from '../../../test/three-source-support.ts';
import { bakeBounceLight } from './bake.ts';
import {
  applyBounceLight,
  BOUNCE_THREE,
  clearBounceVolume,
  createBounceUniforms,
  installBounceVolume,
  patchBounceShader,
  patchStandardMaterial,
  setBounceStrength,
  setBounceWetness,
} from './three-adapter.ts';
import type { BounceGpuVolume, BounceShaderTarget, BounceUniforms } from './three-adapter.ts';
import type { BounceVolumeData } from './types.ts';

void test('three.js meshphysical shader and chunks still expose every anchor bounce-light splices into', (): void => {
  assert.deepEqual(
    missingLines(threeSource('renderers', 'shaders', 'ShaderLib', 'meshphysical.glsl.js'), [
      BOUNCE_THREE.vertexCommon,
      BOUNCE_THREE.vertexProject,
      BOUNCE_THREE.fragmentTotalDiffuse,
      'outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;',
    ]),
    [],
  );
  assert.deepEqual(
    missingLines(threeSource('renderers', 'shaders', 'ShaderChunk', 'lights_fragment_begin.glsl.js'), [
      'vec3 geometryNormal = normal;',
      'vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );',
    ]),
    [],
  );
  assert.deepEqual(
    missingLines(threeSource('renderers', 'shaders', 'ShaderChunk', 'lights_physical_fragment.glsl.js'), [
      'material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );',
      'material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );',
    ]),
    [],
  );
  assert.deepEqual(
    missingLines(threeSource('renderers', 'shaders', 'ShaderChunk', 'normal_fragment_begin.glsl.js'), ['vec3 nonPerturbedNormal = normal;']),
    [],
  );
});

void test('patchBounceShader splices once, binds uniforms, and fails fast on missing anchors', (): void => {
  const uniforms: BounceUniforms = createBounceUniforms();
  const shader: BounceShaderTarget = {
    vertexShader: ShaderLib.standard.vertexShader,
    fragmentShader: ShaderLib.standard.fragmentShader,
    uniforms: {},
  };
  patchBounceShader(shader, uniforms);
  const onceVertex: string = shader.vertexShader;
  const onceFragment: string = shader.fragmentShader;
  assert.ok(onceVertex.includes('vBounceWorld'));
  assert.ok(onceFragment.includes('sampleBounceVolumeGpu('));
  assert.equal(shader.uniforms['uBounceStrength'], uniforms.uBounceStrength);
  patchBounceShader(shader, uniforms);
  assert.equal(shader.vertexShader, onceVertex);
  assert.equal(shader.fragmentShader, onceFragment);

  assert.throws((): void => {
    patchBounceShader({ vertexShader: 'void main() {}', fragmentShader: ShaderLib.standard.fragmentShader, uniforms: {} }, uniforms);
  }, /vertex shader lacks/);
  assert.throws((): void => {
    patchBounceShader({ vertexShader: ShaderLib.standard.vertexShader, fragmentShader: 'void main() {}', uniforms: {} }, uniforms);
  }, /fragment shader lacks/);
});

void test('patchStandardMaterial keeps one stable program key and does not split on re-patch', (): void => {
  const uniforms: BounceUniforms = createBounceUniforms();
  const material: MeshStandardMaterial = new MeshStandardMaterial({ color: 0xffffff });
  material.customProgramCacheKey = (): string => 'custom-base';
  patchStandardMaterial(material, uniforms);
  assert.equal(material.customProgramCacheKey(), 'custom-base|bounce-light');
  patchStandardMaterial(material, uniforms);
  assert.equal(material.customProgramCacheKey(), 'custom-base|bounce-light');

  const group: Group = new Group();
  const plain: MeshStandardMaterial = new MeshStandardMaterial();
  const baseKey: string = plain.customProgramCacheKey();
  const mesh: Mesh = new Mesh(new BoxGeometry(1, 1, 1), plain);
  group.add(mesh);
  applyBounceLight(group, uniforms);
  assert.equal(plain.customProgramCacheKey(), `${baseKey}|bounce-light`);
  mesh.geometry.dispose();
  plain.dispose();
  material.dispose();
});

void test('installBounceVolume uploads Data3DTextures with aligned ground UV scale and resets strength to zero', (): void => {
  const uniforms: BounceUniforms = createBounceUniforms();
  const volume: BounceVolumeData = bakeBounceLight({
    blockers: [],
    lights: [{ kind: 'point', position: [5, 12, 5], color: [1, 0.5, 0.2], power: 14, reach: 16 }],
    settings: {
      ground: {
        minX: 0,
        minZ: 0,
        spanX: 10,
        spanZ: 20,
        cols: 3,
        rows: 5,
        heights: new Float32Array(15).fill(10),
      },
    },
  });
  setBounceStrength(uniforms, 0.8);
  setBounceWetness(uniforms, 0.6);
  const gpu: BounceGpuVolume = installBounceVolume(uniforms, volume);
  try {
    assert.equal(uniforms.uBounceStrength.value, 0);
    assert.equal(uniforms.uBounceWetness.value, 0.6);
    assert.equal(uniforms.uBounceIrradiance.value, gpu.irradiance);
    assert.equal(uniforms.uBounceDirection.value, gpu.direction);
    assert.equal(uniforms.uBouncePages.value, gpu.pages);
    assert.ok(uniforms.uBouncePageGrid.value.z > 0);
    assert.equal(uniforms.uBounceGroundOn.value, 1);
    assert.ok(Math.abs(uniforms.uBounceGroundScale.value.x - 2 / 3) < 1e-6);
    assert.ok(Math.abs(uniforms.uBounceGroundScale.value.y - 4 / 5) < 1e-6);
    assert.ok(Math.abs(uniforms.uBounceGroundScale.value.z - 0.5 / 3) < 1e-6);
    assert.ok(Math.abs(uniforms.uBounceGroundScale.value.w - 0.5 / 5) < 1e-6);
  } finally {
    clearBounceVolume(uniforms, gpu);
  }
  assert.equal(uniforms.uBouncePageGrid.value.z, 0);
  assert.equal(uniforms.uBounceGroundOn.value, 0);
  assert.equal(uniforms.uBounceStrength.value, 0);
});
