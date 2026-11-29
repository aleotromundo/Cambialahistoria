import type { Object3D } from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ActorPose, ActorView, SyncOptions } from './actor-view.ts';
import { loadModel } from './character-loader.ts';

const RIVAL_BEAR_MODEL: string = 'models/creatures/rival_grizzly.glb';
const RIVAL_BEAR_LIFT: number = 2.31;

export function withRivalBear(view: ActorView, loader: GLTFLoader): ActorView {
  const human: readonly Object3D[] = [...view.rig.root.children];
  human.forEach((part: Object3D): void => { part.visible = false; });
  let bear: Object3D | null = null;
  let defeated: boolean = false;
  void loadModel(loader, RIVAL_BEAR_MODEL).then((gltf): true => {
    const model: Object3D = gltf.scene.clone(true);
    model.scale.setScalar(3);
    model.position.y = RIVAL_BEAR_LIFT;
    model.traverse((object: Object3D): void => {
      object.castShadow = true;
      object.receiveShadow = true;
    });
    bear = model;
    model.visible = !defeated && view.rig.root.visible;
    view.rig.root.add(model);
    return true;
  }).catch((): void => {
    human.forEach((part: Object3D): void => { part.visible = true; });
  });
  return {
    ...view,
    sync(dt: number, actor: ActorPose, options: SyncOptions): void {
      view.sync(dt, actor, options);
      if (bear !== null) bear.visible = !defeated && view.rig.root.visible;
    },
    die(): void {
      defeated = true;
      if (bear !== null) bear.visible = false;
      view.die();
    },
    revive(): void {
      defeated = false;
      view.revive();
      if (bear !== null) bear.visible = view.rig.root.visible;
    },
    dispose(): void {
      bear?.removeFromParent();
      view.dispose();
    },
  };
}
