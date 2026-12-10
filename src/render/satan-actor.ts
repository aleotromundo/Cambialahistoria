import type { Material, Object3D } from 'three';
import { Group, Mesh } from 'three';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadKeptModel } from './character-loader.ts';
import { quietBones } from '../three-kit/quiet-bones.ts';

const SATAN_YAW_OFFSET = Math.PI / 2;
const SATAN_SPIN_RATE = -0.16;

export interface SatanPlacement {
  readonly model: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly scale: number;
}

export interface SatanActor {
  readonly object: Object3D;
  update(dt: number): void;
  dispose(): void;
}

function prepareObject(root: Object3D): void {
  root.traverse((object: Object3D): void => {
    if (!(object instanceof Mesh)) return;
    object.castShadow = true;
    object.receiveShadow = true;
    object.frustumCulled = false;
  });
}

function disposeMaterials(root: Object3D): void {
  const materials: Set<Material> = new Set<Material>();
  root.traverse((object: Object3D): void => {
    if (!(object instanceof Mesh)) return;
    const entries: readonly Material[] = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of entries) materials.add(material);
  });
  for (const material of materials) material.dispose();
}

export async function createSatanActor(loader: GLTFLoader, placement: SatanPlacement): Promise<SatanActor> {
  const modelFile: GLTF = await loadKeptModel(loader, placement.model);
  const visual: Object3D = modelFile.scene.clone(true);
  prepareObject(visual);
  quietBones(visual);

  const object: Group = new Group();
  object.add(visual);
  object.position.set(placement.x, placement.y, placement.z);
  const baseYaw: number = placement.yaw + SATAN_YAW_OFFSET;
  object.rotation.y = baseYaw;
  object.scale.setScalar(placement.scale);
  let age: number = 0;

  return {
    object,
    update(dt: number): void {
      age += dt;
      object.position.y = placement.y + Math.sin(age * 2.1) * 0.018;
      object.rotation.set(0, baseYaw + age * SATAN_SPIN_RATE, 0);
    },
    dispose(): void {
      object.removeFromParent();
      disposeMaterials(visual);
    },
  };
}
