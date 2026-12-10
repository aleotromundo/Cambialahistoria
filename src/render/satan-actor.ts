import type { Object3D } from 'three';
import { Group, Material, Mesh } from 'three';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadKeptModel } from './character-loader.ts';

const SATAN_MODEL = 'models/creatures/satan.glb';
const SATAN_YAW_OFFSET = Math.PI / 2;
const FIRST_GESTURE_AT = 7.5;
const GESTURE_INTERVAL = 11.5;
const GESTURE_DURATION = 2.2;
const SATAN_SPIN_RATE = -0.16;

export interface SatanPlacement {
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

function prepareObject(model: Object3D): void {
  model.traverse((child: Object3D): void => {
    if (!(child instanceof Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;
    const materials: Material[] = (Array.isArray(child.material) ? child.material : [child.material]).map((material: Material): Material => material.clone());
    child.material = materials.length === 1 ? materials[0] : materials;
  });
}

function disposeMaterials(model: Object3D): void {
  model.traverse((child: Object3D): void => {
    if (!(child instanceof Mesh)) return;
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) if (material instanceof Material) material.dispose();
  });
}

export async function createSatanActor(loader: GLTFLoader, placement: SatanPlacement): Promise<SatanActor> {
  const modelFile: GLTF = await loadKeptModel(loader, SATAN_MODEL);
  const visual: Object3D = modelFile.scene.clone(true);
  prepareObject(visual);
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
      const breath: number = Math.sin(age * 2.1);
      const sinceFirstGesture: number = age - FIRST_GESTURE_AT;
      let gesture: number = 0;
      let direction: number = 1;
      if (sinceFirstGesture >= 0) {
        const cycle: number = Math.floor(sinceFirstGesture / GESTURE_INTERVAL);
        const phase: number = sinceFirstGesture % GESTURE_INTERVAL;
        direction = cycle % 2 === 0 ? 1 : -1;
        if (phase < GESTURE_DURATION) gesture = Math.sin((Math.PI * phase) / GESTURE_DURATION);
      }
      object.position.y = placement.y + breath * 0.018 + gesture * 0.022;
      object.rotation.set(gesture * 0.025, baseYaw + age * SATAN_SPIN_RATE + direction * gesture * 0.13, direction * gesture * 0.055);
    },
    dispose(): void {
      object.removeFromParent();
      disposeMaterials(visual);
    },
  };
}
