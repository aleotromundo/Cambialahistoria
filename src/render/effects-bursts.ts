import { Color } from 'three';
import type { FlaskResource } from '../../sim/content/flasks.ts';
import type { SkillDef } from '../../sim/content/types.ts';
import type { MonsterState, PlayerState, World, WorldEvent } from '../../sim/world/types.ts';
import type { BurstOptions } from './particles.ts';
import type { Telegraphs } from './telegraphs.ts';

export const EFFECT_BURSTS = {
  levelLight: 45,
  levelRing: 2.4,
  levelLightHeight: 1.6,
  waveTime: 0.42,
  ringTime: 0.42,
  phaseRing: 9,
  phaseShake: 0.5,
  defeatRing: 12,
  defeatShake: 0.9,
  defeatSparks: 90,
  markRise: 0.4,
  guardSparks: 14,
  breakSparks: 30,
  guardShake: 0.12,
  breakShake: 0.35,
  breakRing: 2.4,
  guardHeight: 1.3,
  guardBack: 0.5,
} as const;

const GOLD: Color = new Color(0xffc94d);
const EMBER: Color = new Color(0xff8a2e);
const MOVE_MARK: Color = new Color(0xb9c6d6);
const TELEGRAPH: Color = new Color(0xc65a4a);
const SPARK: Color = new Color(0xffc070);
const FLASK_GLOW: Readonly<Record<FlaskResource, Color>> = { life: new Color(0xd8402e), mana: new Color(0x4f9be0) };
const FLASK_SPRAY: Partial<BurstOptions> = { speed: { min: 0.3, max: 1.4 }, lift: { min: 1.5, max: 4 }, life: { min: 0.5, max: 1 }, size: { min: 0.15, max: 0.35 }, gravity: 1, drag: 1.4, jitter: 0.6 };
const FLASK_BURST = { height: 0.5, count: 22, ring: 1.6, ringTime: 0.5 } as const;
const CHEST_SPRAY: Partial<BurstOptions> = { speed: { min: 0.4, max: 2.2 }, lift: { min: 3, max: 7 }, life: { min: 0.6, max: 1.2 }, size: { min: 0.15, max: 0.4 }, gravity: 5, drag: 0.8, jitter: 0.3 };
const CHEST_BURST = { height: 0.8, count: 34, ring: 2.2, ringTime: 0.9, shake: 0.12 } as const;

export interface EffectBurstKit {
  readonly ring: (x: number, z: number, radius: number, color: Color, duration: number) => void;
  readonly spray: (x: number, y: number, z: number, color: Color, count: number, overrides: Partial<BurstOptions>) => void;
  readonly burst: (x: number, z: number, radius: number, skill: SkillDef) => void;
  readonly flashLight: (x: number, y: number, z: number, color: Color, intensity: number) => void;
  readonly colorOf: (hex: string) => Color;
  readonly cancelOwned: (owner: number) => void;
  readonly trauma: (amount: number) => void;
  readonly markMomentous: () => void;
  readonly telegraphs: Telegraphs;
}

export function handleHazardBurst(kit: EffectBurstKit, event: Extract<WorldEvent, { type: 'hazard' }>): void {
  const hazard = event.hazard;
  const color: Color = kit.colorOf(hazard.skill.vfx.color);
  if (!event.burst) {
    if (hazard.skill.delivery.type === 'field') kit.telegraphs.field(hazard.id, hazard.pos, hazard.radius, color);
    else kit.telegraphs.start(hazard.id, 'hazard', hazard.pos, { x: 0, z: 1 }, hazard.skill, hazard.delay, TELEGRAPH, 0);
    kit.spray(hazard.pos.x, 0.2, hazard.pos.z, color, 10, { speed: { min: 0.2, max: 1 }, lift: { min: 0.5, max: 2 }, life: { min: EFFECT_BURSTS.markRise, max: hazard.delay }, gravity: -0.5, jitter: hazard.radius * 0.5 });
    return;
  }
  kit.cancelOwned(hazard.id);
  if (hazard.skill.delivery.type === 'field') return;
  kit.burst(hazard.pos.x, hazard.pos.z, hazard.radius, hazard.skill);
  if (event.hits > 0) kit.trauma(hazard.skill.shake);
}

export function handleGuardedBurst(kit: EffectBurstKit, event: Extract<WorldEvent, { type: 'guarded' }>): void {
  const lift: number = EFFECT_BURSTS.guardHeight;
  const backX: number = event.pos.x - event.direction.x * EFFECT_BURSTS.guardBack;
  const backZ: number = event.pos.z - event.direction.z * EFFECT_BURSTS.guardBack;
  kit.spray(backX, lift, backZ, SPARK, event.broken ? EFFECT_BURSTS.breakSparks : EFFECT_BURSTS.guardSparks, { dirX: -event.direction.x, dirZ: -event.direction.z, spread: 1.2, speed: { min: 3, max: 10 }, lift: { min: 0.5, max: 5 }, life: { min: 0.12, max: 0.35 }, size: { min: 0.15, max: 0.35 }, gravity: 6 });
  kit.flashLight(backX, lift, backZ, SPARK, event.broken ? 60 : 25);
  kit.trauma(event.broken ? EFFECT_BURSTS.breakShake : EFFECT_BURSTS.guardShake);
  if (event.broken) kit.ring(event.pos.x, event.pos.z, EFFECT_BURSTS.breakRing, SPARK, EFFECT_BURSTS.ringTime);
}

export type WorldBurstEvent = Extract<
  WorldEvent,
  {
    readonly type:
      | 'level_up'
      | 'monster_spawn'
      | 'pickup'
      | 'player_respawn'
      | 'checkpoint'
      | 'boss_defeated'
      | 'boss_phase'
      | 'chest_opened'
      | 'cache_opened'
      | 'flask_used';
  }
>;

export function handleWorldBurst(kit: EffectBurstKit, event: WorldBurstEvent, world: World): void {
  switch (event.type) {
    case 'level_up': {
      const hero: PlayerState | undefined = world.heroes.find((candidate: PlayerState): boolean => candidate.id === event.hero);
      if (hero !== undefined) {
        kit.ring(hero.pos.x, hero.pos.z, EFFECT_BURSTS.levelRing, GOLD, 0.7);
        kit.spray(hero.pos.x, 0.3, hero.pos.z, GOLD, 60, { speed: { min: 0.5, max: 3.5 }, lift: { min: 3, max: 8 }, life: { min: 0.6, max: 1.3 }, size: { min: 0.25, max: 0.6 }, gravity: 3, drag: 1.2, jitter: 1.4 });
        kit.flashLight(hero.pos.x, EFFECT_BURSTS.levelLightHeight, hero.pos.z, GOLD, EFFECT_BURSTS.levelLight);
      }
      return;
    }
    case 'monster_spawn': {
      const monster: MonsterState | undefined = world.monsters.find((candidate: MonsterState): boolean => candidate.id === event.monsterId);
      if (monster !== undefined) kit.spray(monster.pos.x, 0.2, monster.pos.z, kit.colorOf(monster.def.color), 16, { speed: { min: 0.5, max: 2.5 }, lift: { min: 2, max: 8 }, life: { min: 0.4, max: 1 }, gravity: 2, jitter: 0.8 });
      return;
    }
    case 'pickup':
      kit.spray(event.ground.pos.x, 0.5, event.ground.pos.z, GOLD, event.ground.content.kind === 'gold' ? 12 : 20, { speed: { min: 0.5, max: 3 }, lift: { min: 2, max: 7 }, life: { min: 0.3, max: 0.7 }, gravity: 4 });
      return;
    case 'player_respawn': {
      const risen: PlayerState | undefined = world.heroes.find((candidate: PlayerState): boolean => candidate.id === event.hero);
      if (risen !== undefined) kit.ring(risen.pos.x, risen.pos.z, 5, MOVE_MARK, 0.6);
      return;
    }
    case 'checkpoint':
      kit.ring(event.pos.x, event.pos.z, 4, EMBER, 0.7);
      kit.spray(event.pos.x, 0.3, event.pos.z, EMBER, 26, { speed: { min: 0.5, max: 2.6 }, lift: { min: 2, max: 7 }, life: { min: 0.5, max: 1.1 }, gravity: 2, jitter: 0.6 });
      return;
    case 'boss_defeated': {
      const boss: MonsterState | undefined = world.monsters.find((candidate: MonsterState): boolean => candidate.id === event.monsterId);
      if (boss !== undefined) {
        kit.ring(boss.pos.x, boss.pos.z, EFFECT_BURSTS.defeatRing, kit.colorOf(boss.def.color), EFFECT_BURSTS.waveTime);
        kit.spray(boss.pos.x, 1.4, boss.pos.z, kit.colorOf(boss.def.color), EFFECT_BURSTS.defeatSparks, { speed: { min: 2, max: 11 }, lift: { min: 2, max: 10 }, life: { min: 0.6, max: 1.6 }, gravity: 2.5, jitter: 0.9 });
        kit.trauma(EFFECT_BURSTS.defeatShake);
        kit.markMomentous();
      }
      return;
    }
    case 'boss_phase': {
      const boss: MonsterState | undefined = world.monsters.find((candidate: MonsterState): boolean => candidate.id === event.monsterId);
      if (boss !== undefined) {
        kit.ring(boss.pos.x, boss.pos.z, EFFECT_BURSTS.phaseRing, kit.colorOf(boss.def.color), EFFECT_BURSTS.waveTime);
        kit.spray(boss.pos.x, 1.4, boss.pos.z, kit.colorOf(boss.def.color), 40, { speed: { min: 2, max: 9 }, lift: { min: 1, max: 8 }, life: { min: 0.4, max: 1.1 }, gravity: 3, jitter: 0.8 });
        kit.trauma(EFFECT_BURSTS.phaseShake);
      }
      return;
    }
    case 'chest_opened':
    case 'cache_opened':
      kit.spray(event.pos.x, CHEST_BURST.height, event.pos.z, GOLD, CHEST_BURST.count, CHEST_SPRAY);
      kit.ring(event.pos.x, event.pos.z, CHEST_BURST.ring, GOLD, CHEST_BURST.ringTime);
      kit.trauma(CHEST_BURST.shake);
      return;
    case 'flask_used':
      kit.spray(event.pos.x, FLASK_BURST.height, event.pos.z, FLASK_GLOW[event.resource], FLASK_BURST.count, FLASK_SPRAY);
      kit.ring(event.pos.x, event.pos.z, FLASK_BURST.ring, FLASK_GLOW[event.resource], FLASK_BURST.ringTime);
      return;
  }
}
