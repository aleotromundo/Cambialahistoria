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
  let heraldoHero: string | null = null;
  let loco: MaljutRiggedActor | null = null;
  let satan: MaljutRiggedActor | null = null;

  const dispose = (): void => {
    heraldo?.dispose();
    heraldo = null;
    heraldoHero = null;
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
      const collected: boolean = ['portal_crown_found', 'portal_groundbreaker_found', 'portal_rainmaker_found', 'portal_quietshot_found', 'portal_mist_treader_found'].every((flag: string): boolean => current.player.flags?.[flag] === 'yes');
      if (collected) {
        heraldo?.dispose();
        heraldo = null;
        heraldoHero = null;
      } else {
        if (heraldo === null || heraldoHero !== current.player.hero) {
          heraldo?.dispose();
          heraldo = createMaljutHeraldo(scene, library, content, feather, hero, current.player.hero);
          heraldoHero = current.player.hero;
        }
        heraldo?.update(dt, hero);
      }
      if (loco === null) {
        loco = createMaljutRiggedActor(
          scene,
          library,
          { rig: 'loco', mode: 'loco', tint: '#ffffff', glow: '#f0c070', homeOffset: { x: 9, z: -7 }, radius: MALJUT_RIGGED.radius },
          hero,
        );
      }
      loco?.update(dt, hero);
      if (satan === null) {
        satan = createMaljutRiggedActor(
          scene,
          library,
          { rig: 'satan', mode: 'satan', tint: '#ffffff', glow: '#c870f0', homeOffset: { x: -11, z: 10 }, radius: MALJUT_RIGGED.radius, speed: 2.4 },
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
