import type { Content } from '../../sim/content/types.ts';
import { heldGear, heroBase, hiddenBodyParts, lookOf, wearKey, type Look } from '../../sim/wear.ts';
import type { Equipment, PlayerState } from '../../sim/world/types.ts';
import { hasWear, type CharacterLibrary, type LoadedRig, type RigInstance } from './character-loader.ts';

export type GearedRig = Pick<RigInstance, 'setGear'>;

export function holdEquipped(content: Content, rig: GearedRig, equipped: Equipment): void {
  rig.setGear(heldGear(content, equipped));
}

export function heroClothesReady(content: Content, library: CharacterLibrary, rig: LoadedRig, hero: PlayerState): boolean {
  const id: string = rig.def.id;
  const look: Look = lookOf(content, id, heroBase(content, id, hero.appearance), hero.equipped);
  return hasWear(library, rig.def.frame, look.wearables, []);
}

export function dressRig(content: Content, rig: RigInstance, clothes: readonly string[], equipped: Equipment | null, partial?: CharacterLibrary): void {
  const loaded = (id: string): boolean => partial?.wearables.has(wearKey(rig.def.frame, id)) === true;
  const look: Look = lookOf(content, rig.def.id, partial === undefined ? clothes : clothes.filter(loaded), equipped);
  if (partial === undefined) {
    rig.setWear(look.wearables, look.hidden);
    return;
  }
  const drawn: readonly string[] = look.wearables.filter(loaded);
  rig.setWear(drawn, hiddenBodyParts(content, drawn));
}
