import type { Material, Object3D } from 'three';
import { AnimationClip, AnimationMixer, Bone, Group, LoopRepeat, Mesh, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { loadKeptModel } from './character-loader.ts';
import { quietBones } from '../three-kit/quiet-bones.ts';

const SATAN_YAW_OFFSET = Math.PI / 2;
const SATAN_SPIN_RATE = -0.16;
const SATAN_IDLE_WEIGHT = 0.42;
const SATAN_IDLE_TIME_SCALE = 0.48;
const POSITION_TRACK_SUFFIX = '.position';
const SATAN_IDLE_BONES: ReadonlySet<string> = new Set<string>([
  'mixamorig_Spine',
  'mixamorig_Spine1',
  'mixamorig_Spine2',
  'mixamorig_Neck',
  'mixamorig_Head',
  'mixamorig_LeftShoulder',
  'mixamorig_RightShoulder',
  'mixamorig_LeftArm',
  'mixamorig_RightArm',
  'mixamorig_LeftForeArm',
  'mixamorig_RightForeArm',
  'mixamorig_LeftHand',
  'mixamorig_RightHand',
]);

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

function rootBoneNames(root: Object3D): ReadonlySet<string> {
  const names: Set<string> = new Set<string>();
  root.traverse((object: Object3D): void => {
    if (object instanceof Bone && !(object.parent instanceof Bone)) names.add(object.name);
  });
  return names;
}

/** Remove accumulated travel from a root-bone position track so a moving clip can loop in place. */
export function keepRootMotionInPlace(clip: AnimationClip, roots: ReadonlySet<string>): AnimationClip {
  const tracks = clip.tracks.map((track) => {
    if (!(track instanceof VectorKeyframeTrack) || !track.name.endsWith(POSITION_TRACK_SUFFIX)) return track;
    const nodeName: string = track.name.slice(0, -POSITION_TRACK_SUFFIX.length);
    if (!roots.has(nodeName) || track.times.length < 2 || track.values.length !== track.times.length * 3) return track;

    const firstTime: number = track.times[0] ?? 0;
    const lastTime: number = track.times[track.times.length - 1] ?? firstTime;
    const duration: number = lastTime - firstTime;
    if (duration <= 0) return track;

    const values: Float32Array = track.values.slice();
    const firstOffset: number = 0;
    const lastOffset: number = values.length - 3;
    const drift: readonly [number, number, number] = [
      (values[lastOffset] ?? 0) - (values[firstOffset] ?? 0),
      (values[lastOffset + 1] ?? 0) - (values[firstOffset + 1] ?? 0),
      (values[lastOffset + 2] ?? 0) - (values[firstOffset + 2] ?? 0),
    ];
    if (drift.every((value: number): boolean => Math.abs(value) < 1e-6)) return track;

    for (let index: number = 0; index < track.times.length; index += 1) {
      const progress: number = ((track.times[index] ?? firstTime) - firstTime) / duration;
      const offset: number = index * 3;
      values[offset] = (values[offset] ?? 0) - drift[0] * progress;
      values[offset + 1] = (values[offset + 1] ?? 0) - drift[1] * progress;
      values[offset + 2] = (values[offset + 2] ?? 0) - drift[2] * progress;
    }

    return new VectorKeyframeTrack(track.name, track.times, values, track.getInterpolation());
  });
  return tracks.some((track, index): boolean => track !== clip.tracks[index]) ? new AnimationClip(clip.name, clip.duration, tracks, clip.blendMode) : clip;
}

/** Keep the upper-body gesture, but leave the pelvis, legs and feet planted on the podium. */
export function keepSatanIdleInPlace(clip: AnimationClip): AnimationClip {
  const tracks = clip.tracks.filter((track): boolean => {
    if (!(track instanceof QuaternionKeyframeTrack) || !track.name.endsWith('.quaternion')) return false;
    return SATAN_IDLE_BONES.has(track.name.slice(0, -'.quaternion'.length));
  });
  return new AnimationClip('satan_podium_idle', clip.duration, tracks, clip.blendMode);
}

export async function createSatanActor(loader: GLTFLoader, placement: SatanPlacement): Promise<SatanActor> {
  const modelFile: GLTF = await loadKeptModel(loader, placement.model);
  const visual: Object3D = cloneSkeleton(modelFile.scene);
  prepareObject(visual);
  quietBones(visual);

  const object: Group = new Group();
  object.add(visual);
  object.position.set(placement.x, placement.y, placement.z);
  const baseYaw: number = placement.yaw + SATAN_YAW_OFFSET;
  object.rotation.y = baseYaw;
  object.scale.setScalar(placement.scale);
  const sourceClip: AnimationClip | undefined = modelFile.animations[0];
  const mixer: AnimationMixer | null = sourceClip === undefined ? null : new AnimationMixer(visual);
  if (sourceClip !== undefined && mixer !== null) {
    const usesSatanIdle: boolean = placement.model === 'models/creatures/satan-meshy-animated.glb';
    const clip: AnimationClip = usesSatanIdle ? keepSatanIdleInPlace(sourceClip) : keepRootMotionInPlace(sourceClip, rootBoneNames(visual));
    const action = mixer.clipAction(clip).setLoop(LoopRepeat, Infinity);
    if (usesSatanIdle) {
      action.setEffectiveWeight(SATAN_IDLE_WEIGHT);
      action.setEffectiveTimeScale(SATAN_IDLE_TIME_SCALE);
    }
    action.play();
  }
  let age: number = 0;

  return {
    object,
    update(dt: number): void {
      age += dt;
      mixer?.update(dt);
      object.position.y = placement.y + Math.sin(age * 2.1) * 0.018;
      object.rotation.set(0, baseYaw + age * SATAN_SPIN_RATE, 0);
    },
    dispose(): void {
      mixer?.stopAllAction();
      if (mixer !== null) mixer.uncacheRoot(visual);
      object.removeFromParent();
      disposeMaterials(visual);
    },
  };
}
