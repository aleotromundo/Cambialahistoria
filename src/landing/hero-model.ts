import type { AnimationClip, Group, Object3D, PerspectiveCamera, WebGLRenderer } from 'three';
import { AmbientLight, AnimationMixer, Color, DirectionalLight, PerspectiveCamera as ThreePerspectiveCamera, Scene, WebGLRenderer as ThreeWebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl } from '../render/asset-url.ts';

export type HeroModelPick = 'man' | 'woman';

interface HeroModelEntry {
  readonly root: Group;
  readonly mixer: AnimationMixer | null;
}

interface HeroModelOptions {
  readonly stage: HTMLElement;
  readonly canvas: HTMLCanvasElement;
}

export interface HeroModelController {
  choose(pick: HeroModelPick): void;
}

const HERO_MODELS: Readonly<Record<HeroModelPick, string>> = {
  man: 'models/characters/man.glb',
  woman: 'models/characters/woman.glb',
};

const MODEL = {
  cameraFov: 25,
  cameraNear: 0.1,
  cameraFar: 20,
  cameraZ: 5.2,
  cameraY: 1.05,
  modelY: -0.03,
  modelScale: 1.03,
  ambientIntensity: 2.1,
  keyIntensity: 3.2,
  keyX: -2.5,
  keyY: 4,
  keyZ: 4,
  pixelRatioMax: 2,
  idleSpeed: 0.0012,
  idleAmount: 0.018,
} as const;

function idleClip(clips: readonly AnimationClip[], mixer: AnimationMixer, root: Object3D): AnimationMixer | null {
  const clip: AnimationClip | undefined = clips.find((entry: AnimationClip): boolean => /idle|stand/i.test(entry.name));
  if (clip === undefined) return null;
  mixer.clipAction(clip, root).play();
  return mixer;
}

function prepareModel(gltf: GLTF): HeroModelEntry {
  const root: Group = gltf.scene;
  root.position.y = MODEL.modelY;
  root.scale.setScalar(MODEL.modelScale);
  root.visible = false;
  root.traverse((object: Object3D): void => {
    object.frustumCulled = false;
  });
  const mixer: AnimationMixer = new AnimationMixer(root);
  return { root, mixer: idleClip(gltf.animations, mixer, root) };
}

function createRenderer(canvas: HTMLCanvasElement): WebGLRenderer {
  const renderer: WebGLRenderer = new ThreeWebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MODEL.pixelRatioMax));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = 'srgb';
  return renderer;
}

function resize(renderer: WebGLRenderer, camera: PerspectiveCamera, canvas: HTMLCanvasElement): void {
  const width: number = canvas.clientWidth;
  const height: number = canvas.clientHeight;
  if (width === 0 || height === 0) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

export function mountHeroModel(options: HeroModelOptions, initial: HeroModelPick, onReady: (pick: HeroModelPick) => void): HeroModelController {
  let current: HeroModelPick = initial;
  let frame: number | null = null;
  let lastTime: number | null = null;
  const renderer: WebGLRenderer = createRenderer(options.canvas);
  const scene: Scene = new Scene();
  const camera: PerspectiveCamera = new ThreePerspectiveCamera(MODEL.cameraFov, 1, MODEL.cameraNear, MODEL.cameraFar);
  camera.position.set(0, MODEL.cameraY, MODEL.cameraZ);
  camera.lookAt(0, 1.05, 0);
  scene.add(new AmbientLight(new Color('#d9e0ff'), MODEL.ambientIntensity));
  const key: DirectionalLight = new DirectionalLight(new Color('#ffe6bd'), MODEL.keyIntensity);
  key.position.set(MODEL.keyX, MODEL.keyY, MODEL.keyZ);
  scene.add(key);
  const loader: GLTFLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const entries: Partial<Record<HeroModelPick, HeroModelEntry>> = {};
  const loading: Partial<Record<HeroModelPick, Promise<HeroModelEntry>>> = {};

  const load = (pick: HeroModelPick): Promise<HeroModelEntry> => {
    const existing: HeroModelEntry | undefined = entries[pick];
    if (existing !== undefined) return Promise.resolve(existing);
    const pending: Promise<HeroModelEntry> | undefined = loading[pick];
    if (pending !== undefined) return pending;
    const request: Promise<HeroModelEntry> = loader.loadAsync(assetUrl(HERO_MODELS[pick])).then((gltf: GLTF): HeroModelEntry => {
      const entry: HeroModelEntry = prepareModel(gltf);
      entries[pick] = entry;
      scene.add(entry.root);
      return entry;
    });
    loading[pick] = request;
    return request;
  };

  const draw = (time: number): void => {
    const elapsed: number = lastTime === null ? 0 : time - lastTime;
    lastTime = time;
    const entry: HeroModelEntry | undefined = entries[current];
    if (entry !== undefined) {
      entry.root.rotation.y = Math.sin(time * MODEL.idleSpeed) * 0.025;
      entry.root.position.y = MODEL.modelY + Math.sin(time * MODEL.idleSpeed * 1.7) * MODEL.idleAmount;
      entry.mixer?.update(elapsed / 1000);
    }
    renderer.render(scene, camera);
    frame = window.requestAnimationFrame(draw);
  };

  const choose = (pick: HeroModelPick): void => {
    void load(pick).then((entry: HeroModelEntry): HeroModelEntry => {
      const previous: HeroModelEntry | undefined = entries[current];
      if (previous !== undefined) previous.root.visible = false;
      current = pick;
      entry.root.visible = true;
      onReady(pick);
      return entry;
    }).catch((): void => undefined);
  };

  const observer: ResizeObserver = new ResizeObserver((): void => resize(renderer, camera, options.canvas));
  observer.observe(options.stage);
  resize(renderer, camera, options.canvas);
  choose(initial);
  frame = window.requestAnimationFrame(draw);
  document.addEventListener('visibilitychange', (): void => {
    if (document.hidden) {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null;
      return;
    }
    lastTime = null;
    frame ??= window.requestAnimationFrame(draw);
  });
  return { choose };
}
