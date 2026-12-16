import { ShaderChunk } from 'three';

export const RAW_NORMAL: string = 'vec3 normal = normalize( vNormal );';
export const SAFE_NORMAL: string = [
  'float normalLenSq = dot( vNormal, vNormal );',
  'vec3 normal = normalLenSq > 1e-12 && normalLenSq < 1e24 ? vNormal * inversesqrt( normalLenSq ) : vec3( 0.0, 0.0, 1.0 );',
].join('\n');

export const RAW_PERTURBED_NORMAL: string = 'normal = normalize( tbn * mapN );';
export const SAFE_PERTURBED_NORMAL: string = [
  'vec3 perturbedNormal = tbn * mapN;',
  'float perturbedLenSq = dot( perturbedNormal, perturbedNormal );',
  'normal = perturbedLenSq > 1e-12 && perturbedLenSq < 1e24 ? perturbedNormal * inversesqrt( perturbedLenSq ) : normal;',
].join('\n');

export function guardNormalBegin(chunk: string): string {
  if (chunk.includes(SAFE_NORMAL)) return chunk;
  if (!chunk.includes(RAW_NORMAL)) throw new Error('The normal begin chunk has no normalize( vNormal ) to guard; degenerate normals cannot be caught');
  return chunk.replace(RAW_NORMAL, SAFE_NORMAL);
}

export function guardNormalMaps(chunk: string): string {
  if (chunk.includes(SAFE_PERTURBED_NORMAL)) return chunk;
  if (!chunk.includes(RAW_PERTURBED_NORMAL)) throw new Error('The normal maps chunk has no normalize( tbn * mapN ) to guard; degenerate tangent frames cannot be caught');
  return chunk.replace(RAW_PERTURBED_NORMAL, SAFE_PERTURBED_NORMAL);
}

export function installSafeNormals(): void {
  ShaderChunk.normal_fragment_begin = guardNormalBegin(ShaderChunk.normal_fragment_begin);
  ShaderChunk.normal_fragment_maps = guardNormalMaps(ShaderChunk.normal_fragment_maps);
}
