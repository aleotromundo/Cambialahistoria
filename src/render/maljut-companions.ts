import type { Scene } from 'three';
import type { Content } from '../../sim/content/types.ts';
import type { World } from '../../sim/world/types.ts';
import type { MaljutHeraldo } from './maljut-heraldo.ts';
import { createMaljutHeraldo, MALJUT_HERALDO } from './maljut-heraldo.ts';
import type { MaljutRiggedActor } from './maljut-rigged-actor.ts';
import { createMaljutRiggedActor, MALJUT_RIGGED } from './maljut-rigged-actor.ts';
import type { CharacterLibrary } from './character-loader.ts';
import type { MistCompanion } from './mist-field.ts';

export interface MaljutCompanions {
  sync(current: World, dt: number): void;
  list(): readonly MistCompanion[];
  dispose(): void;
}

export function createMaljutCompanions(scene: Scene, library: CharacterLibrary, content: Content, feather: boolean): MaljutCompanions {
  let heraldo: MaljutHeraldo | null = null;
  let loco: MaljutRiggedActor | null = null;
  let satan: MaljutRiggedActor | null = null;

  const dispose = (): void => {
    heraldo?.dispose();
    heraldo = null;
    loco?.dispose();
    loco = null;
    satan?.dispose();
    satan = null;
  };

  return {
    sync(current: World, dt: number): void {
      if (current.zone.id !== MALJUT_HERALDO.zone) {
        dispose();
        return;
      }
      const hero = current.player.pos;
      if (heraldo === null) heraldo = createMaljutHeraldo(scene, library, content, feather, hero);
      heraldo?.update(dt, hero);
      if (loco === null) {
        loco = createMaljutRiggedActor(
          scene,
          library,
          { rig: 'loco', mode: 'loco', tint: '#ffffff', glow: '#f0c070', homeOffset: { x: 9, z: -7 }, clearance: MALJUT_RIGGED.clearance, radius: MALJUT_RIGGED.radius, nearRadius: MALJUT_RIGGED.nearRadius },
          hero,
        );
      }
      loco?.update(dt, hero);
      if (satan === null) {
        satan = createMaljutRiggedActor(
          scene,
          library,
          { rig: 'satan', mode: 'satan', tint: '#ffffff', glow: '#c870f0', homeOffset: { x: -11, z: 10 }, clearance: MALJUT_RIGGED.clearance, radius: MALJUT_RIGGED.radius, nearRadius: MALJUT_RIGGED.nearRadius },
          hero,
        );
      }
      satan?.update(dt, hero);
    },
    list(): readonly MistCompanion[] {
      const companions: MistCompanion[] = [];
      if (heraldo !== null) companions.push(heraldo.companion());
      if (loco !== null) companions.push(loco.companion());
      if (satan !== null) companions.push(satan.companion());
      return companions;
    },
    dispose,
  };
}
