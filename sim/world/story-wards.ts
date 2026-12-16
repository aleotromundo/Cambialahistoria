import { objectivePaths } from '../content/road.ts';
import type { WardDef } from '../content/scene-types.ts';
import type { ObjectiveDef, PathObjective, QuestDef } from '../content/types.ts';
import { distance } from '../math.ts';
import { allHold } from './conditions.ts';
import { hasNews, isLeaving } from './dialogue.ts';
import { activeQuests, currentObjective } from './quests.ts';
import type { MonsterState, NpcState, World } from './types.ts';
import type { WardState } from './wards.ts';
import { keepOutOfWards, lowerWard, raiseWard, standing, wardStrength } from './wards.ts';

function combatZone(world: World): boolean {
  return world.zone.kind !== 'town' && world.zone.duel === null && (world.zone.packs.length > 0 || world.zone.moments !== null || world.monsters.length > 0);
}

function objectiveAsksNpc(world: World, objective: ObjectiveDef, npcId: string): boolean {
  if (!allHold(world, objective.when)) return false;
  return objectivePaths(objective).some((path: PathObjective): boolean => path.type === 'talk' && path.npc === npcId && allHold(world, path.when));
}

function questTalkFor(world: World, npcId: string): boolean {
  return activeQuests(world).some((quest: QuestDef): boolean => {
    const objective: ObjectiveDef | null = currentObjective(world, quest);
    return objective !== null && objectiveAsksNpc(world, objective, npcId);
  });
}

function bossNear(world: World, npc: NpcState, ward: WardDef): boolean {
  return world.monsters.some((monster: MonsterState): boolean => monster.alive && monster.def.boss !== null && (monster.aggro || distance(monster.pos, npc.pos) <= monster.def.aggroRadius + ward.radius));
}

export function storyWardFor(world: World, npc: NpcState): WardDef | null {
  if (!combatZone(world)) return null;
  if (npc === world.porter || npc.placement === world.scene?.placement || isLeaving(world, npc)) return null;
  if (npc.placement.ward === false) return null;
  const def: WardDef = npc.placement.ward ?? world.content.world.storyWard;
  if (hasNews(world, npc.def) || questTalkFor(world, npc.def.id)) return def;
  if (world.dialogue !== null && world.dialogue.npcId === npc.id && world.dialogue.replay && !bossNear(world, npc, def)) return def;
  return null;
}

function standingStoryWard(world: World, ownerId: number): WardState | null {
  return world.wards.find((ward: WardState): boolean => ward.origin === 'story' && ward.ownerId === ownerId && standing(ward)) ?? null;
}

function expired(ward: WardState): boolean {
  return ward.def.lifetime !== null && ward.age >= ward.def.lifetime;
}

export function syncStoryWards(world: World, immediate: boolean = false): void {
  for (const ward of world.wards) {
    if (ward.origin === 'story' && ward.lowering === null && !world.npcs.some((npc: NpcState): boolean => npc.id === ward.ownerId)) lowerWard(ward);
  }
  let raised: boolean = false;
  for (const npc of world.npcs) {
    const def: WardDef | null = storyWardFor(world, npc);
    const existing: WardState | null = standingStoryWard(world, npc.id);
    if (def === null) {
      if (existing !== null) lowerWard(existing);
      continue;
    }
    if (existing !== null) {
      if (existing.lowering !== null && !expired(existing)) {
        existing.age = wardStrength(existing) * existing.def.rise;
        existing.lowering = null;
        existing.calmed = null;
        raised = true;
      }
      continue;
    }
    const ward: WardState = raiseWard(world, def, npc, npc.pos, 'story');
    if (immediate) ward.age = def.rise;
    raised = true;
  }
  if (raised) keepOutOfWards(world);
}
