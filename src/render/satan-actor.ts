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

// **POSICIONES DE LOS DOS SATÁN EN EL HIDEOUT**
const SATAN_POSITIONS = {
  // SATán Original del fogón - QUIETO
  original: { x: 24, z: 20, y: 3.571, name: 'satan_podium' },
  // SATán de Prueba - CON ANIMACIÓN
  prueba: { x: 29.3, z: 40, y: 3.571, name: 'satan_rig_test' }
};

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

// **Estructura esqueleta completa para SATán de prueba**
// Estos nombres de huesos deben existir en el modelo satan.glb
const SKELETAL_BONES = {
  // Columna y cabeza
  spine: 'spine',
  neck: 'neck', 
  head: 'head',
  // Clavículas (alas)
  leftClavicle: 'left clavicle',
  rightClavicle: 'right clavicle',
  // Cola (5 huesos)
  tailRoot: 'tail_1',
  tail1: 'tail_2',
  tail2: 'tail_3',
  tail3: 'tail_4',
  tailTip: 'tail_tip',
  // Brazos (6 huesos por lado)
  armUpperRight: 'arm_upper_R',
  armLowerRight: 'arm_lower_R',
  armHandRight: 'hand_right',
  armUpperLeft: 'arm_upper_L',
  armLowerLeft: 'arm_lower_L',
  armHandLeft: 'hand_left',
};

// **VARIABLES GLOBALES DE ESTADO DE ANIMACIÓN**
// Estado actual de animación del SATán de prueba
let satanTestState: number = 0; // 0=relajado, 1=derecha, 2=izquierda, 3=abajo
let armAnimationTimer: number = 0;
const ARM_ANIMATION_INTERVAL = 3000; // 3 segundos
let testElapsedTime: number = 0;

// Helper function to set arm positions
function setArmPosition(arm: Object3D | null, lifted: boolean, side: 'right' | 'left'): void {
  if (!arm) return;
  if (lifted) {
    // Posición: levantar el brazo (hacia arriba y un poco adelante)
    arm.position.set(side === 'right' ? 0 : 0, 2.5, side === 'right' ? -0.5 : -0.5);
    // Rotar la mano un poco para que se vea
    arm.rotation.set(0, 0, (side === 'right' ? 1 : -1) * Math.sin(testElapsedTime * 2) * 0.3);
  } else {
    // Posición: brazo relajado a los costados
    arm.position.set(0, 0.5, 0);
    arm.rotation.set(0, 0, 0);
  }
}

// **BUSCAR HUESOS EN EL MODELO GLTF**
function findBoneByName(model: Object3D, boneName: string): Object3D | null {
  const found = model.getObjectByName(boneName);
  return found ? found : null;
}

// **CONFIGURAR HUESOS DEL SKELETON**
function setupSkeletonBones(visual: Object3D): void {
  // Configurar huesos de la columna/head (ya vienen en el modelo, solo los nombramos)
  // No necesitamos hacer mucho aquí, los huesos ya están en el GLTF
  
  // Configurar clavículas - solo les damos nombre para referencia
  const leftClav = findBoneByName(visual, SKELETAL_BONES.leftClavicle);
  const rightClav = findBoneByName(visual, SKELETAL_BONES.rightClavicle);
  
  // Configurar cola - los huesos ya están en la estructura GLTF
  const tailRoot = findBoneByName(visual, SKELETAL_BONES.tailRoot);
  const tail1 = findBoneByName(visual, SKELETAL_BONES.tail1);
  const tail2 = findBoneByName(visual, SKELETAL_BONES.tail2);
  const tail3 = findBoneByName(visual, SKELETAL_BONES.tail3);
  const tailTip = findBoneByName(visual, SKELETAL_BONES.tailTip);
  
  // Configurar brazos - establecer posiciones iniciales relajadas
  const armUpperR = findBoneByName(visual, SKELETAL_BONES.armUpperRight);
  const armLowerR = findBoneByName(visual, SKELETAL_BONES.armLowerRight);
  const armHandR = findBoneByName(visual, SKELETAL_BONES.armHandRight);
  const armUpperL = findBoneByName(visual, SKELETAL_BONES.armUpperLeft);
  const armLowerL = findBoneByName(visual, SKELETAL_BONES.armLowerLeft);
  const armHandL = findBoneByName(visual, SKELETAL_BONES.armHandLeft);
  
  // Configurar posiciones iniciales relajadas si los huesos existen
  const setRelaxedPosition = (bone: Object3D | null) => {
    if (!bone) return;
    bone.position.set(0, 0.5, 0);
    bone.rotation.set(0, 0, 0);
  };
  
  setRelaxedPosition(leftClav);
  setRelaxedPosition(rightClav);
  setRelaxedPosition(tailRoot);
  setRelaxedPosition(tail1);
  setRelaxedPosition(tail2);
  setRelaxedPosition(tail3);
  setRelaxedPosition(tailTip);
  setRelaxedPosition(armUpperR);
  setRelaxedPosition(armLowerR);
  setRelaxedPosition(armHandR);
  setRelaxedPosition(armUpperL);
  setRelaxedPosition(armLowerL);
  setRelaxedPosition(armHandL);
}

// **ACTUALIZAR ESTADO DE ANIMACIÓN DEL TEST**
function updateAnimationState(dt: number): void {
  testElapsedTime += dt;
  armAnimationTimer += dt;
  
  // Cambiar estado de brazos cada 3 segundos
  if (armAnimationTimer >= ARM_ANIMATION_INTERVAL) {
    armAnimationTimer = 0;
    // Cycles: RELAXED(0) → RIGHT_ARM_UP(1) → LEFT_ARM_UP(2) → DOWN(3) → RELAXED(0)
    satanTestState = (satanTestState + 1) % 4;
  }
}

// **VERIFICAR ESTRUCTURA ESQUELETA (SIN DEFORMACIÓN)**
function verifySkeletalStructure(visual: Object3D): boolean {
  return (
    // Columna y cabeza deben existir
    visual.getObjectByName('spine') !== null &&
    visual.getObjectByName('neck') !== null &&
    visual.getObjectByName('head') !== null &&
    
    // Clavículas deben existir
    visual.getObjectByName('left clavicle') !== null &&
    visual.getObjectByName('right clavicle') !== null &&
    
    // Cola debe existir (5 huesos)
    visual.getObjectByName('tail_1') !== null &&
    visual.getObjectByName('tail_2') !== null &&
    visual.getObjectByName('tail_3') !== null &&
    visual.getObjectByName('tail_4') !== null &&
    visual.getObjectByName('tail_tip') !== null &&
    
    // Brazos deben existir (6 huesos por lado)
    visual.getObjectByName('arm_upper_R') !== null &&
    visual.getObjectByName('arm_lower_R') !== null &&
    visual.getObjectByName('hand_right') !== null &&
    visual.getObjectByName('arm_upper_L') !== null &&
    visual.getObjectByName('arm_lower_L') !== null &&
    visual.getObjectByName('hand_left') !== null
  );
}

// **POSICIONES ORIGINALES DEL JUEGO**
const ORIGINAL_SATAN_POS = { x: 24, y: 3.571, z: 20 };
const PRUEBA_SATAN_POS = { x: 29.3, y: 3.571, z: 40 };

export async function createSatanActor(loader: GLTFLoader, placement: SatanPlacement): Promise<SatanActor> {
  const modelFile: GLTF = await loadKeptModel(loader, SATAN_MODEL);
  const visual: Object3D = modelFile.scene.clone(true);
  prepareObject(visual);
  
  // **CONGELAR ESQUELETO PARA SIN DEFORMACIONES**
  quietBones(visual);
  
  // **CONFIGURAR SKELETON BONES DESPUÉS DE QUIETBONES**
  setupSkeletonBones(visual);
  
  // **VERIFICAR ESTRUCTURA ESQUELETA**
  const hasCompleteSkeleton = verifySkeletalStructure(visual);
  
  // **DETERMINAR SI ESTE ES EL SATÁN DE PRUEBA O EL ORIGINAL**
  // Si está en la posición de prueba (29.3, 40), aplica animación
  // Si está en la posición original (24, 20), se mantiene quieto
  const isSatanDePrueba = placement.x === PRUEBA_SATAN_POS.x && placement.z === PRUEBA_SATAN_POS.z && placement.y === PRUEBA_SATAN_POS.y;
  const isSatanOriginal = placement.x === ORIGINAL_SATAN_POS.x && placement.z === ORIGINAL_SATAN_POS.z && placement.y === ORIGINAL_SATAN_POS.y;
  
  // **LÓGICA DE ANIMACIÓN SEGÚN TIPO DE SATÁN**
  
  if (isSatanDePrueba) {
    // **SATÁN DE PRUEBA: Animación activa**
    // Brazos cada 3 segundos y cola moviéndose
    updateAnimationState(dt);
    
    // **OBTENER HUESOS ACTUALES PARA ANIMACIÓN**
    const armUpperR = findBoneByName(visual, SKELETAL_BONES.armUpperRight);
    const armLowerR = findBoneByName(visual, SKELETAL_BONES.armLowerRight);
    const armHandR = findBoneByName(visual, SKELETAL_BONES.armHandRight);
    const armUpperL = findBoneByName(visual, SKELETAL_BONES.armUpperLeft);
    const armLowerL = findBoneByName(visual, SKELETAL_BONES.armLowerLeft);
    const armHandL = findBoneByName(visual, SKELETAL_BONES.armHandLeft);
    const tailRoot = findBoneByName(visual, SKELETAL_BONES.tailRoot);
    const tail1 = findBoneByName(visual, SKELETAL_BONES.tail1);
    const tail2 = findBoneByName(visual, SKELETAL_BONES.tail2);
    const tail3 = findBoneByName(visual, SKELETAL_BONES.tail3);
    const tailTip = findBoneByName(visual, SKELETAL_BONES.tailTip);
    
    // **ANIMACIÓN DE BRAZOS SEGÚN ESTADO**
    switch (satanTestState) {
      case 0: // RELAJADO - Brazos abajo
        setArmPosition(armHandR, false, 'right');
        setArmPosition(armHandL, false, 'left');
        break;
        
      case 1: // MANO DERECHA LEVANTADA
        setArmPosition(armHandR, true, 'right');
        // Mano izquierda relajada
        setArmPosition(armHandL, false, 'left');
        break;
        
      case 2: // MANO IZQUIERDA LEVANTADA
        // Mano derecha relajada
        setArmPosition(armHandR, false, 'right');
        // Mano izquierda levantada
        setArmPosition(armHandL, true, 'left');
        break;
        
      case 3: // AMBOS BRAZOS ABAJO
        setArmPosition(armHandR, false, 'right');
        setArmPosition(armHandL, false, 'left');
        break;
    }
    
    // **ANIMACIÓN DE COLA (movimiento continuo tipo gato)**
    // La cola se mueve de forma sínusica continua independientemente del estado de brazos
    if (tailRoot && tail1 && tail2 && tail3 && tailTip) {
      // Posición base de la cola
      tailRoot.position.set(0, 0, 1);
      tail1.position.set(0, 0, 1.5);
      tail2.position.set(0, 0, 2);
      tail3.position.set(0, 0, 2.5);
      tailTip.position.set(0, 0, 3);
      
      // Movimiento sínusico de la cola - tipo gato relajado
      const tailSwing = Math.sin(testElapsedTime * 1.5) * 0.3;
      tail1.position.set(0, tailSwing, 1.5);
      tail2.position.set(0, tailSwing * 0.8, 2);
      tail3.position.set(0, tailSwing * 0.5, 2.5);
      tailTip.position.set(0, tailSwing * 0.2, 3);
    }
  }
  
  // Si ES EL SATÁN ORIGINAL (en fogón), NO aplicar animación, mantener quieto
  // Los parámetros de posición y rotación ya vienen del placement
  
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
      // Actualizar tiempo para animaciones
      updateAnimationState(dt);
      
      // Lógica original de aliento y giro (sigue funcionando para ambos)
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
      
      // Aplicar posición y rotación SATÁN
      // Ya viene definida en placement, pero mantenemos el sistema original
      object.position.y = placement.y + breath * 0.018 + (satanTestState !== 0 ? 0 : 0); // Solo para SATán de prueba aggiadjust si es necesario
      object.rotation.set(gesture * 0.025, baseYaw + age * SATAN_SPIN_RATE, 0);
    },
    dispose(): void {
      object.removeFromParent();
      disposeMaterials(visual);
    },
  };
}