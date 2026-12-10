import type { Object3D } from 'three';
import { Group, Material, Mesh } from 'three';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadKeptModel } from './character-loader.ts';
import { quietBones } from './three-kit/quiet-bones.ts';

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
  // **CONGELAR ESQUELETO PARA SIN DEFORMACIONES**
  quietBones(visual);
  // **AÑADIR ESTRUCTURA ESQUELETA HUMANOIDE**
  // 1. Añadir clavículas (punto de anclaje para alas)
  // Clavícula derecha
  const rightClavicle = visual.getObjectByName('right clavicle');
  if (rightClavicle) {
    const clavicleR = new THREE.Object3D();
    clavicleR.name = 'right_clavicle_ref';
   clavicleR.position.set(0, 0, 0);
    rightClavicle.add(clavicleR);
  }
  // Clavícula izquierda
  const leftClavicle = visual.getObjectByName('left clavicle');
  if (leftClavicle) {
    const clavicleL = new THREE.Object3D();
    clavicleL.name = 'left_clavicle_ref';
   clavicleL.position.set(0, 0, 0);
    leftClavicle.add(clavicleL);
  }
  // 2. Añadir estructura de columna y cola (desde spine1)
  const spine1 = visual.getObjectByName('spine1');
  if (spine1) {
    const tail_root = new THREE.Object3D();
    tail_root.name = 'tail_root';
    tail_root.position.set(0, 0, 1);
    spine1.add(tail_root);
    const tail_1 = new THREE.Object3D();
    tail_1.name = 'tail_1';
    tail_1.position.set(0, 0, 1.5);
    tail_root.add(tail_1);
    const tail_2 = new THREE.Object3D();
    tail_2.name = 'tail_2';
    tail_2.position.set(0, 0, 2);
    tail_1.add(tail_2);
    const tail_3 = new THREE.Object3D();
    tail_3.name = 'tail_3';
    tail_3.position.set(0, 0, 2.5);
    tail_2.add(tail_3);
    const tail_tip = new THREE.Object3D();
    tail_tip.name = 'tail_tip';
    tail_tip.position.set(0, 0, 3);
    tail_3.add(tail_tip);
  }
  // 3. Añadir estructura de brazos (huesos para animación futura)
  // Brazo derecho - buscar huesos por nombre en el modelo GLTF
  const rightHandRef = visual.getObjectByName('right hand');
  const arm_upper_R = visual.getObjectByName('arm upper') || visual.getObjectByName('upper_arm_r') || visual.getObjectByName('right arm');
  const arm_lower_R = visual.getObjectByName('arm lower') || visual.getObjectByName('lower_arm_r') || visual.getObjectByName('forearm_r');
  const arm_hand_R = rightHandRef || visual.getObjectByName('right hand') || visual.getObjectByName('hand_r') || visual.getObjectByName('hand_right');
  // Brazo izquierdo - buscar huesos por nombre en el modelo GLTF
  const leftHandRef = visual.getObjectByName('left hand');
  const arm_upper_L = visual.getObjectByName('arm upper') || visual.getObjectByName('upper_arm_l') || visual.getObjectByName('left arm');
  const arm_lower_L = visual.getObjectByName('arm lower') || visual.getObjectByName('lower_arm_l') || visual.getObjectByName('forearm_l');
  const arm_hand_L = leftHandRef || visual.getObjectByName('left hand') || visual.getObjectByName('hand_l') || visual.getObjectByName('hand_left');
  // 4. Variables de animación de brazos
  let armState: number = 0; // 0 = relajado, 1 = derecha levantada, 2 = izquierda levantada
  let armTimer: number = 0;
  const ARM_SWITCH_INTERVAL = 2; // segundos
  // Helper function to set arm positions
  function setArmPosition(arm: Object3D | null, lifted: boolean): void {
    if (!arm) return;
    if (lifted) {
      // Posición: levantar el brazo (hacia arriba y un poco adelante)
      arm.position.set(0, 2, -1);
    } else {
      // Posición: brazo relajado a los costados
      arm.position.set(0, 0.5, 0);
    }
  }
  // Bucle para buscar y configurar huesos si existen
  function setupBones(): void {
    // Brazos derechos
    if (arm_upper_R) {
      arm_upper_R.name = 'arm_upper_R';
      arm_upper_R.position.set(0, 0.5, 0);
    }
    if (arm_lower_R) {
      arm_lower_R.name = 'arm_lower_R';
      arm_lower_R.position.set(0, 0.5, 0);
    }
    if (arm_hand_R) {
      arm_hand_R.name = 'arm_hand_R';
      arm_hand_R.position.set(0, 0.5, 0);
    }
    // Brazos izquierdos
    if (arm_upper_L) {
      arm_upper_L.name = 'arm_upper_L';
      arm_upper_L.position.set(0, 0.5, 0);
    }
    if (arm_lower_L) {
      arm_lower_L.name = 'arm_lower_L';
      arm_lower_L.position.set(0, 0.5, 0);
    }
    if (arm_hand_L) {
      arm_hand_L.name = 'arm_hand_L';
      arm_hand_L.position.set(0, 0.5, 0);
    }
  }
  setupBones();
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
      // **ANIMACIÓN DE BRAZOS: alternar cada 2 segundos**
      armTimer += dt;
      if (armTimer >= ARM_SWITCH_INTERVAL) {
        armTimer = 0;
        armState = (armState + 1) % 3; // 0=relajado, 1=derecha, 2=izquierda
      }
      // Determinar estado actual del brazo
      const isLifted = armState !== 0;
      // Mover brazos según estado
      // Brazo derecho: levantado cuando armState===1, sino relajado
      if (arm_hand_R) {
        if (armState === 1) {
          // Levantar mano derecha
          arm_hand_R.position.set(0, 2.5, -0.5);
          // Rotar un poco la mano para que se vea
          arm_hand_R.rotation.set(0, 0, Math.sin(age * 3) * 0.3);
        } else {
          // Brazos relajados o izquierdo activo
          arm_hand_R.position.set(0, 0.5, 0);
          arm_hand_R.rotation.set(0, 0, 0);
        }
      }
      // Brazo izquierdo: levantado cuando armState===2, sino relajado
      if (arm_hand_L) {
        if (armState === 2) {
          // Levantar mano izquierda
          arm_hand_L.position.set(0, 2.5, -0.5);
          // Rotar la mano
          arm_hand_L.rotation.set(0, 0, Math.sin(age * 3 + Math.PI) * 0.3);
        } else {
          // Brazos relajados o derecho activo
          arm_hand_L.position.set(0, 0.5, 0);
          arm_hand_L.rotation.set(0, 0, 0);
        }
      }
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
