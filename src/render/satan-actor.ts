import type { AnimationAction, Object3D } from 'three';
import { AnimationClip, AnimationMixer, BufferGeometry, LoopOnce, LoopRepeat, Material, Mesh, MeshStandardMaterial, PropertyBinding } from 'three';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadKeptModel } from './character-loader.ts';
import { fitClip } from './clip-fit.ts';

const SATAN_MODEL = 'models/creatures/satan-rigged.glb';
const HUMAN_CLIPS = [
  'models/animations/universal/Idle_Loop.glb',
  'models/animations/universal/Idle_Torch_Loop.glb',
  'models/animations/universal/Punch_Jab.glb',
  'models/animations/universal/Jump_Land.glb',
] as const;

const HUMAN_TO_SATAN: Readonly<Record<string, string>> = {
  Head: 'Head',
  neck_01: 'NeckTwist01',
  upperarm_l: 'L_Upperarm',
  lowerarm_l: 'L_Forearm',
  hand_l: 'L_Hand',
  clavicle_l: 'L_Clavicle',
  upperarm_r: 'R_Upperarm',
  lowerarm_r: 'R_Forearm',
  hand_r: 'R_Hand',
  clavicle_r: 'R_Clavicle',
  spine_03: 'Spine02',
  spine_02: 'Spine01',
  spine_01: 'Waist',
  pelvis: 'Pelvis',
  root: 'Root',
  thigh_l: 'L_Thigh',
  calf_l: 'L_Calf',
  foot_l: 'L_Foot',
  ball_l: 'L_ToeBase',
  thigh_r: 'R_Thigh',
  calf_r: 'R_Calf',
  foot_r: 'R_Foot',
  ball_r: 'R_ToeBase',
};

const SATAN_GESTURES = [1, 2, 3] as const;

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

function mappedTrackName(name: string): string | null {
  const parsed = PropertyBinding.parseTrackName(name);
  const node = HUMAN_TO_SATAN[parsed.nodeName];
  return node === undefined ? null : `${PropertyBinding.sanitizeNodeName(node)}.${parsed.propertyName}`;
}

function retargetClip(source: AnimationClip, sourceRig: Object3D, targetRig: Object3D): AnimationClip {
  const alignedSource: Object3D = cloneSkinned(sourceRig);
  alignedSource.traverse((node: Object3D): void => {
    const mapped: string | undefined = HUMAN_TO_SATAN[node.name];
    if (mapped !== undefined) node.name = mapped;
  });
  const tracks = source.tracks.flatMap((track) => {
    const name = mappedTrackName(track.name);
    if (name === null) return [];
    const copy = track.clone();
    copy.name = name;
    return [copy];
  });
  const retargeted: AnimationClip = new AnimationClip(source.name, source.duration, tracks, source.blendMode);
  return fitClip(retargeted, alignedSource, targetRig);
}

function prepareObject(model: Object3D): void {
  model.traverse((child: Object3D): void => {
    if (!(child instanceof Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;
    const materials: MeshStandardMaterial[] = (Array.isArray(child.material) ? child.material : [child.material]).filter((material): material is MeshStandardMaterial => material instanceof MeshStandardMaterial).map((material) => material.clone());
    if (materials.length > 0) child.material = materials.length === 1 ? materials[0] : materials;
  });
}

export async function createSatanActor(loader: GLTFLoader, placement: SatanPlacement): Promise<SatanActor> {
  const [modelFile, ...clipFiles]: [GLTF, ...GLTF[]] = await Promise.all([
    loadKeptModel(loader, SATAN_MODEL),
    ...HUMAN_CLIPS.map((path: string): Promise<GLTF> => loadKeptModel(loader, path)),
  ]);
  const object: Object3D = cloneSkinned(modelFile.scene);
  object.position.set(placement.x, placement.y, placement.z);
  object.rotation.y = placement.yaw;
  object.scale.setScalar(placement.scale);
  prepareObject(object);

  const mixer: AnimationMixer = new AnimationMixer(object);
  const clips: AnimationClip[] = clipFiles.flatMap((file: GLTF): AnimationClip[] => file.animations.map((clip: AnimationClip): AnimationClip => retargetClip(clip, file.scene, modelFile.scene)));
  const idle: AnimationClip | undefined = clips.find((clip: AnimationClip): boolean => clip.name === 'Idle_Loop');
  if (idle === undefined) throw new Error('Satan idle clip is missing');
  const actions: AnimationAction[] = clips.map((clip: AnimationClip): AnimationAction => mixer.clipAction(clip));
  const idleAction: AnimationAction = mixer.clipAction(idle);
  idleAction.setLoop(LoopRepeat, Infinity).play();
  let age = 0;
  let gesture = 0;
  let active: AnimationAction = idleAction;

  const playGesture = (): void => {
    const index = SATAN_GESTURES[gesture % SATAN_GESTURES.length];
    gesture += 1;
    if (index === undefined) return;
    const clip = clips[index];
    if (clip === undefined) return;
    const next: AnimationAction = mixer.clipAction(clip);
    next.reset().setLoop(LoopOnce, 1).clampWhenFinished = true;
    next.setEffectiveTimeScale(0.65);
    next.fadeIn(0.35).play();
    active.fadeOut(0.35);
    active = next;
    mixer.addEventListener('finished', function finished(event): void {
      if (event.action !== next) return;
      mixer.removeEventListener('finished', finished);
      idleAction.reset().setLoop(LoopRepeat, Infinity).fadeIn(0.5).play();
      active = idleAction;
    });
  };

  return {
    object,
    update(dt: number): void {
      age += dt;
      if (age >= 7.5) {
        age = 0;
        playGesture();
      }
      mixer.update(dt);
    },
    dispose(): void {
      mixer.stopAllAction();
      object.removeFromParent();
      object.traverse((child: Object3D): void => {
        if (!(child instanceof Mesh)) return;
        if (child.geometry instanceof BufferGeometry) child.geometry.dispose();
        for (const material of Array.isArray(child.material) ? child.material : [child.material]) if (material instanceof Material) material.dispose();
      });
      for (const action of actions) action.stop();
    },
  };
}
