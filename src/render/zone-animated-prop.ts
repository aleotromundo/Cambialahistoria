import { AnimationClip, AnimationMixer, Box3, BoxGeometry, CanvasTexture, Group, LoopRepeat, Mesh, MeshBasicMaterial, MeshStandardMaterial, QuaternionKeyframeTrack, Raycaster, SRGBColorSpace, Sprite, SpriteMaterial, Texture, TextureLoader, Vector2, Vector3 } from 'three';
import type { Camera, Object3D } from 'three';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { ZonePropAnimation } from '../../sim/content/types.ts';
import { loadModel } from './character-loader.ts';
import { assetUrl } from './asset-url.ts';

const UPPER_BODY_JOINTS: ReadonlySet<string> = new Set<string>([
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

export interface ZoneAnimatedPropPlacement {
  readonly model: string;
  readonly animation: ZonePropAnimation;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotationDegrees: number;
  readonly scale: number;
  readonly castShadow: boolean;
}

export interface ZoneAnimatedProp {
  readonly object: Group;
  update(dt: number): void;
  dispose(): void;
}

function jointKey(name: string): string {
  return name.replace(/_/g, '').toLowerCase();
}

const UPPER_BODY_KEYS: ReadonlySet<string> = new Set<string>([...UPPER_BODY_JOINTS].map(jointKey));

export function upperBodyInPlace(clip: AnimationClip): AnimationClip {
  const tracks = clip.tracks.filter((track): boolean => {
    if (!(track instanceof QuaternionKeyframeTrack) || !track.name.endsWith('.quaternion')) return false;
    return UPPER_BODY_KEYS.has(jointKey(track.name.slice(0, -'.quaternion'.length)));
  });
  return new AnimationClip('upper-body-in-place', clip.duration, tracks, clip.blendMode);
}

export function dancing(clip: AnimationClip): AnimationClip {
  return clip.clone().resetDuration().trim();
}

interface SatanTextures {
  readonly map: Texture;
  readonly normalMap: Texture;
  readonly metallicRoughness: Texture;
}

let satanTextures: Promise<SatanTextures> | null = null;

function loadSatanTextures(): Promise<SatanTextures> {
  satanTextures ??= (async (): Promise<SatanTextures> => {
    const loader = new TextureLoader();
    const paths = {
      map: 'models/creatures/satan-textures/albedo.jpg',
      normalMap: 'models/creatures/satan-textures/normal.png',
      metallicRoughness: 'models/creatures/satan-textures/metallic-roughness.jpg',
    } as const;
    const [map, normalMap, metallicRoughness] = await Promise.all([
      loader.loadAsync(assetUrl(paths.map)),
      loader.loadAsync(assetUrl(paths.normalMap)),
      loader.loadAsync(assetUrl(paths.metallicRoughness)),
    ]);
    map.colorSpace = SRGBColorSpace;
    for (const texture of [map, normalMap, metallicRoughness]) texture.flipY = false;
    return { map, normalMap, metallicRoughness };
  })();
  return satanTextures;
}

function makeSatanLabel(): { readonly sprite: Sprite; readonly texture: CanvasTexture; readonly material: SpriteMaterial } {
  const canvas: HTMLCanvasElement = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx: CanvasRenderingContext2D | null = canvas.getContext('2d');
  if (ctx !== null) {
    ctx.fillStyle = 'rgba(8, 8, 12, 0.72)';
    ctx.beginPath();
    ctx.roundRect(112, 18, 800, 124, 62);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 239, 226, 0.55)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.font = '700 92px Cinzel, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
    ctx.lineWidth = 16;
    ctx.strokeText('SATÁN', 512, 86);
    ctx.fillStyle = '#f5efe2';
    ctx.fillText('SATÁN', 512, 86);
  }
  const texture: CanvasTexture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material: SpriteMaterial = new SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite: Sprite = new Sprite(material);
  sprite.scale.set(0.62, 0.097, 1);
  sprite.position.set(0, 1.16, 0);
  sprite.renderOrder = 20;
  sprite.visible = false;
  return { sprite, texture, material };
}

export async function createZoneAnimatedProp(loader: GLTFLoader, placement: ZoneAnimatedPropPlacement, canvas: HTMLElement | null = null, camera: Camera | null = null): Promise<ZoneAnimatedProp> {
  const asset: { readonly scene: Object3D; readonly animations: readonly AnimationClip[] } = await (placement.model.toLowerCase().endsWith('.fbx')
    ? (() => {
      const fbx = new FBXLoader();
      return fbx.loadAsync(assetUrl(placement.model)).then((scene): { readonly scene: Object3D; readonly animations: readonly AnimationClip[] } => ({ scene, animations: scene.animations }));
    })()
    : loadModel(loader, placement.model));
  const visual: Object3D = cloneSkeleton(asset.scene);
  visual.updateMatrixWorld(true);
  const bounds: Box3 = new Box3().setFromObject(visual);
  if (Number.isFinite(bounds.min.y)) visual.position.y = -bounds.min.y;
  const boundsSize: Vector3 = bounds.getSize(new Vector3());
  if (!(boundsSize.y > 0)) visual.position.y = 0;
  visual.traverse((object: Object3D): void => {
    if (!(object instanceof Mesh)) return;
    object.castShadow = placement.castShadow;
    object.receiveShadow = true;
    object.frustumCulled = false;
  });
  const texturedMaterials: MeshStandardMaterial[] = [];
  if (placement.model.toLowerCase().includes('satanbailando')) {
    const textures: SatanTextures = await loadSatanTextures();
    const standard = (): MeshStandardMaterial => {
      const material = new MeshStandardMaterial({ map: textures.map, normalMap: textures.normalMap, metalnessMap: textures.metallicRoughness, roughnessMap: textures.metallicRoughness, metalness: 1, roughness: 1 });
      texturedMaterials.push(material);
      return material;
    };
    visual.traverse((object: Object3D): void => {
      if (!(object instanceof Mesh)) return;
      object.material = Array.isArray(object.material) ? object.material.map(standard) : standard();
    });
  }
  let label: ReturnType<typeof makeSatanLabel> | null = null;
  let hitbox: Mesh | null = null;
  let labelTimer: number | null = null;
  const hideLabel = (): void => {
    if (labelTimer !== null) {
      window.clearTimeout(labelTimer);
      labelTimer = null;
    }
    if (label !== null) label.sprite.visible = false;
  };
  const onPointerDown = (event: PointerEvent): void => {
    if (label === null || hitbox === null || camera === null || canvas === null) return;
    const rect: DOMRect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const pointer: Vector2 = new Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -(((event.clientY - rect.top) / rect.height) * 2 - 1));
    const raycaster: Raycaster = new Raycaster();
    raycaster.setFromCamera(pointer, camera);
    if (raycaster.intersectObject(hitbox, false).length === 0) return;
    if (label.sprite.visible) {
      hideLabel();
      return;
    }
    label.sprite.visible = true;
    labelTimer = window.setTimeout(hideLabel, 3000);
  };
  if (placement.model.toLowerCase().includes('satanbailando') && canvas !== null && camera !== null) {
    label = makeSatanLabel();
    hitbox = new Mesh(new BoxGeometry(0.95, 1.15, 0.7), new MeshBasicMaterial({ visible: false }));
    hitbox.position.set(0, 0.55, 0);
    canvas.addEventListener('pointerdown', onPointerDown);
  }
  const object: Group = new Group();
  object.add(visual);
  if (hitbox !== null) object.add(hitbox);
  if (label !== null) object.add(label.sprite);
  object.position.set(placement.x, placement.y, placement.z);
  object.rotation.y = placement.rotationDegrees * (Math.PI / 180);
  object.scale.setScalar(placement.scale);
  const sourceClip: AnimationClip | undefined = asset.animations[0];
  const clip: AnimationClip | null = sourceClip === undefined ? null : placement.animation === 'dance' ? dancing(sourceClip) : upperBodyInPlace(sourceClip);
  const mixer: AnimationMixer | null = clip === null || clip.tracks.length === 0 ? null : new AnimationMixer(visual);
  if (clip !== null && mixer !== null) {
    const action = mixer.clipAction(clip);
    action.setLoop(LoopRepeat, Infinity);
    if (placement.animation === 'upper-body-in-place') action.timeScale = 0.5;
    action.play();
  }
  return {
    object,
    update(dt: number): void {
      mixer?.update(dt);
    },
    dispose(): void {
      hideLabel();
      if (canvas !== null) canvas.removeEventListener('pointerdown', onPointerDown);
      if (hitbox !== null) {
        hitbox.geometry.dispose();
        (hitbox.material as MeshBasicMaterial).dispose();
      }
      if (label !== null) {
        label.texture.dispose();
        label.material.dispose();
      }
      for (const material of texturedMaterials) material.dispose();
      mixer?.stopAllAction();
      if (mixer !== null) mixer.uncacheRoot(visual);
      object.removeFromParent();
    },
  };
}
