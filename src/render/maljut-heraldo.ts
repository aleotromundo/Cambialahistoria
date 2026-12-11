import type { Object3D, Scene } from 'three';
import { Box3, Group, Mesh } from 'three';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFLoader as ThreeGLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { ReadonlyVec2, Vec2 } from '../../sim/math.ts';
import type { MistCompanion } from './mist-field.ts';
import { loadKeptModel } from './character-loader.ts';

export const MALJUT_HERALDO = {
  zone: 'portal_world',
  model: 'models/creatures/loco.glb',
  speed: 5.8,
  radius: 15,
  nearRadius: 2.4,
  reach: 0.75,
  height: 1.8,
  crossingShare: 0.22,
  maxStep: 0.1,
  runBob: 0.045,
  runTilt: 0.08,
} as const;

export interface MaljutHeraldo {
  update(dt: number, hero: ReadonlyVec2): void;
  companion(): MistCompanion;
  dispose(): void;
}

interface HeraldoState {
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  facing: number;
  age: number;
}

function pickTarget(state: HeraldoState, random: () => number): void {
  const angle: number = random() * Math.PI * 2;
  const radius: number = random() < MALJUT_HERALDO.crossingShare ? random() * MALJUT_HERALDO.nearRadius : MALJUT_HERALDO.nearRadius + random() * (MALJUT_HERALDO.radius - MALJUT_HERALDO.nearRadius);
  state.targetX = Math.cos(angle) * radius;
  state.targetZ = Math.sin(angle) * radius;
}

function makeState(random: () => number): HeraldoState {
  const state: HeraldoState = { x: MALJUT_HERALDO.radius * 0.45, z: 0, targetX: -MALJUT_HERALDO.radius * 0.35, targetZ: MALJUT_HERALDO.radius * 0.25, facing: Math.PI, age: 0 };
  pickTarget(state, random);
  return state;
}

function prepareModel(root: Object3D): void {
  root.traverse((object: Object3D): void => {
    if (!(object instanceof Mesh)) return;
    object.castShadow = true;
    object.receiveShadow = true;
    object.frustumCulled = false;
  });
}

// The Loco comes out of Tripo as one static mesh centred on the origin, so its
// feet sit half a body under y = 0. Lift and size it from its own bounds: the
// robe, leggings and boots are the clothes and every one of them has to stand
// on the floor instead of sinking into it.
function standOnFloor(visual: Object3D): void {
  const box: Box3 = new Box3().setFromObject(visual);
  const height: number = box.max.y - box.min.y;
  if (height > 1e-6) visual.scale.multiplyScalar(MALJUT_HERALDO.height / height);
  const fitted: Box3 = new Box3().setFromObject(visual);
  visual.position.x -= (fitted.min.x + fitted.max.x) / 2;
  visual.position.z -= (fitted.min.z + fitted.max.z) / 2;
  visual.position.y -= fitted.min.y;
}

function loadModel(root: Group, current: () => boolean): void {
  const loader: GLTFLoader = new ThreeGLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  void loadKeptModel(loader, MALJUT_HERALDO.model).then((gltf: GLTF): GLTF => {
    if (!current()) return gltf;
    const visual: Object3D = gltf.scene.clone(true);
    prepareModel(visual);
    standOnFloor(visual);
    root.add(visual);
    return gltf;
  }).catch((error: unknown): void => {
    console.warn('[Maljut] no se pudo cargar el Loco corredor', error);
  });
}

export function createMaljutHeraldo(scene: Scene, random: () => number = Math.random): MaljutHeraldo {
  const root: Group = new Group();
  scene.add(root);
  let disposed: boolean = false;
  loadModel(root, (): boolean => !disposed);
  const state: HeraldoState = makeState(random);

  return {
    update(dt: number, hero: ReadonlyVec2): void {
      const step: number = Math.min(MALJUT_HERALDO.maxStep, Math.max(0, dt));
      state.age += step;
      let dx: number = state.targetX - state.x;
      let dz: number = state.targetZ - state.z;
      let distance: number = Math.hypot(dx, dz);
      if (distance <= MALJUT_HERALDO.reach) {
        pickTarget(state, random);
        dx = state.targetX - state.x;
        dz = state.targetZ - state.z;
        distance = Math.hypot(dx, dz);
      }
      let movedX: number = 0;
      let movedZ: number = 0;
      if (distance > 1e-6) {
        const travel: number = Math.min(MALJUT_HERALDO.speed * step, distance);
        movedX = (dx / distance) * travel;
        movedZ = (dz / distance) * travel;
        state.x += movedX;
        state.z += movedZ;
        state.facing = Math.atan2(movedX, movedZ);
      }
      const moving: boolean = step > 0 && Math.hypot(movedX, movedZ) > 1e-5;
      const cadence: number = moving ? state.age * 18 : 0;
      root.position.set(hero.x + state.x, moving ? Math.abs(Math.sin(cadence)) * MALJUT_HERALDO.runBob : 0, hero.z + state.z);
      root.rotation.set(moving ? Math.sin(cadence) * MALJUT_HERALDO.runTilt : 0, state.facing + Math.PI, moving ? Math.cos(cadence) * MALJUT_HERALDO.runTilt : 0);
    },
    companion(): MistCompanion {
      const dir: Vec2 = { x: Math.sin(state.facing), z: Math.cos(state.facing) };
      return { at: { x: state.x, z: state.z }, dir, momentum: 1 };
    },
    dispose(): void {
      disposed = true;
      root.removeFromParent();
    },
  };
}
