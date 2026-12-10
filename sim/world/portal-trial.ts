import { emptyEquipment } from '../items.ts';
import { refreshPlayer } from './character.ts';
import type { Equipment, ItemInstance, PortalTrialState, World } from './types.ts';

export const PORTAL_TRIAL_ZONE: string = 'portal_world';
export const PORTAL_TRIAL_HERO: string = 'man';

function copyExplored(explored: Readonly<Record<string, Uint8Array>>): Record<string, Uint8Array> {
  return Object.fromEntries(Object.entries(explored).map(([zone, cells]: [string, Uint8Array]): [string, Uint8Array] => [zone, cells.slice()]));
}

function copyEquipment(equipped: Equipment): Equipment {
  return { ...equipped };
}

export function enterPortalTrial(world: World): void {
  if (world.portalTrial !== null) return;
  const player = world.player;
  world.portalTrial = {
    hero: player.hero,
    zone: world.zone.id,
    inventory: [...player.inventory],
    equipped: copyEquipment(player.equipped),
    spilled: world.ground.flatMap((ground): ItemInstance[] => ground.kept && ground.content.kind === 'item' ? [ground.content.item] : []),
    life: player.life,
    mana: player.mana,
    respawn: world.respawn,
    flags: { ...world.flags },
    visited: [...world.visited],
    explored: copyExplored(world.explored),
    nextItemUid: world.nextItemUid,
  };
  player.hero = PORTAL_TRIAL_HERO;
  player.inventory = player.inventory.map((): null => null);
  player.equipped = emptyEquipment();
  refreshPlayer(world);
  player.life = player.maxLife;
  player.mana = player.stats.maxMana;
}

export function leavePortalTrial(world: World): void {
  const trial: PortalTrialState | null = world.portalTrial;
  if (trial === null) return;
  const player = world.player;
  player.hero = trial.hero;
  player.inventory = [...trial.inventory];
  player.equipped = copyEquipment(trial.equipped);
  world.respawn = trial.respawn;
  world.flags = { ...trial.flags };
  world.visited = [...trial.visited];
  world.explored = copyExplored(trial.explored);
  world.nextItemUid = trial.nextItemUid;
  refreshPlayer(world);
  player.life = Math.min(trial.life, player.maxLife);
  player.mana = Math.min(trial.mana, player.stats.maxMana);
  world.portalTrial = null;
}
