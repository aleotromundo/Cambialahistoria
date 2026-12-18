import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BufferGeometry, Mesh, MeshStandardMaterial, Object3D, Texture } from 'three';
import { shrinkModelTextures } from './textures.ts';

void test('model textures take the budget anisotropy once, shared textures included', (): void => {
  const texture: Texture = new Texture();
  const material: MeshStandardMaterial = new MeshStandardMaterial({ map: texture });
  const other: MeshStandardMaterial = new MeshStandardMaterial({ map: texture, normalMap: texture });
  const root: Object3D = new Object3D();
  root.add(new Mesh(new BufferGeometry(), material));
  root.add(new Mesh(new BufferGeometry(), other));
  assert.equal(texture.anisotropy, 1);
  const version: number = texture.version;
  shrinkModelTextures(root, 4096, 8);
  assert.equal(texture.anisotropy, 8);
  assert.equal(texture.version, version + 1);
  shrinkModelTextures(root, 4096, 4);
  assert.equal(texture.anisotropy, 4);
});
