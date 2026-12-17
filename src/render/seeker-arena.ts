import type { Mesh, Scene } from 'three';
import { Color, DodecahedronGeometry, Group, Mesh as ThreeMesh, MeshStandardMaterial, OctahedronGeometry } from 'three';
import type { ZoneGrade } from '../../sim/content/ambience-types.ts';
import { DEFAULT_GRADE, DEFAULT_HAZE } from '../../sim/content/parse-look.ts';
import type { ZoneLightning, ZoneWeather } from '../../sim/content/road-types.ts';
import type { ZoneAmbience } from '../../sim/content/types.ts';
import type { MonsterState, World, WorldEvent } from '../../sim/world/types.ts';
import type { TearLook } from '../glitch/tear-look.ts';
import { CALM_LOOK } from '../glitch/tear-look.ts';
import type { GroundLight } from './ground-light.ts';
import { createGroundLight } from './ground-light.ts';
import type { IsoCamera } from './iso-camera.ts';
import type { ParticleSystem } from './particles.ts';
import type { Rainfall } from './rainfall.ts';
import { blendAmbience } from './shore-look.ts';
import type { Sky } from './sky-weather.ts';
import type { Stage } from './stage.ts';
import type { TearPass } from './tear-pass.ts';
import { floorUp } from './terrain-lift.ts';

export type SeekerArenaStage = 'calm' | 'phase1' | 'phase2' | 'phase3';

export const SEEKER_ARENA = {
  zoneId: 'the_search',
  bossId: 'the_seeker',
  centreX: 25,
  centreZ: 22,
  phaseBlendSeconds: 0.95,
  calmRestoreSeconds: 1.6,
  outerRadius: 11.8,
  innerRadius: 5.4,
  handHalfWidth: 0.38,
  handStart: 1.1,
  hourLength: 8.6,
  minuteLength: 11.2,
  groundHeight: 0.055,
  riftHeight: 0.06,
  riftRadius: 2.35,
  riftCount: 6,
  riftRing: 9.6,
  shardCount: 10,
  shardOrbitMin: 11.2,
  shardOrbitMax: 15.8,
  shardRestY: -2.2,
  shardPhase2Count: 4,
  shardPhase2Lift: 2.6,
  shardPhase3Lift: 4.8,
  transitionPulseSpan: 1.25,
  chaosSurgeMin: 2.6,
  chaosSurgeMax: 4.8,
  sparkIntervalPhase1: 0.34,
  sparkIntervalPhase2: 0.16,
  sparkIntervalPhase3: 0.065,
  phase2Trauma: 0.72,
  phase3Trauma: 1.0,
  chaosTrauma: 0.22,
} as const;

const PHASE_GRADE: ZoneGrade = { ...DEFAULT_GRADE, saturation: 0.95, warmSaturation: 1.05, shadowAmount: 0.2, highlightAmount: 0.08 };

const PHASE1_AMBIENCE: ZoneAmbience = {
  background: '#3d3222',
  abyss: '#130e08',
  fogNear: -3,
  fogFar: 35,
  skyColor: '#dfb468',
  groundColor: '#3a2c1c',
  skyIntensity: 5.2,
  keyColor: '#ffdc92',
  keyIntensity: 3.3,
  grade: PHASE_GRADE,
  haze: { ...DEFAULT_HAZE, color: '#dfb468' },
};

const PHASE2_AMBIENCE: ZoneAmbience = {
  background: '#2e183a',
  abyss: '#0c0514',
  fogNear: -4,
  fogFar: 29,
  skyColor: '#bf72ec',
  groundColor: '#301427',
  skyIntensity: 5.4,
  keyColor: '#ff7aa8',
  keyIntensity: 3.55,
  grade: PHASE_GRADE,
  haze: { ...DEFAULT_HAZE, color: '#bf72ec' },
};

const PHASE3_SCARLET: ZoneAmbience = {
  background: '#3d0f1a',
  abyss: '#120307',
  fogNear: -5,
  fogFar: 22,
  skyColor: '#ff5268',
  groundColor: '#2d0b14',
  skyIntensity: 5.9,
  keyColor: '#ff6e78',
  keyIntensity: 4.0,
  grade: PHASE_GRADE,
  haze: { ...DEFAULT_HAZE, color: '#ff5268' },
};

const PHASE3_CYAN: ZoneAmbience = {
  background: '#11253d',
  abyss: '#040a14',
  fogNear: -5,
  fogFar: 24,
  skyColor: '#66e2ff',
  groundColor: '#131d36',
  skyIntensity: 6.2,
  keyColor: '#98ecff',
  keyIntensity: 4.15,
  grade: PHASE_GRADE,
  haze: { ...DEFAULT_HAZE, color: '#66e2ff' },
};

const LIGHTNING_PHASE1: ZoneLightning = {
  first: 2.5,
  min: 5.5,
  max: 10.5,
  kinds: { sheet: 0.5, near: 0.35, fork: 0.15 },
  cluster: { chance: 0, most: 1, min: 1, max: 2 },
};

const LIGHTNING_PHASE2: ZoneLightning = {
  first: 1.4,
  min: 2.6,
  max: 5.4,
  kinds: { sheet: 0.1, near: 0.45, fork: 0.45 },
  cluster: { chance: 0.28, most: 2, min: 0.7, max: 1.5 },
};

const LIGHTNING_PHASE3: ZoneLightning = {
  first: 0.6,
  min: 0.85,
  max: 2.0,
  kinds: { sheet: 0, near: 0.28, fork: 0.72 },
  cluster: { chance: 0.58, most: 3, min: 0.38, max: 0.95 },
};

const COLOR_GOLD: Color = new Color('#e6be6c');
const COLOR_VIOLET: Color = new Color('#d65eb6');
const COLOR_SCARLET: Color = new Color('#ff4766');
const COLOR_CYAN: Color = new Color('#6ae4ff');
const COLOR_VICTORY: Color = new Color('#ffe4a0');
const BASALT_BASE: Color = new Color('#1c1b22');

export function seekerBossOf(world: World): MonsterState | null {
  if (world.zone.id !== SEEKER_ARENA.zoneId) return null;
  for (const monster of world.monsters) {
    if (monster.def.id === SEEKER_ARENA.bossId && monster.alive) return monster;
  }
  return null;
}

export function seekerArenaStage(world: World): SeekerArenaStage {
  const boss: MonsterState | null = seekerBossOf(world);
  if (boss === null || !boss.aggro) return 'calm';
  if (boss.phase >= 2) return 'phase3';
  if (boss.phase === 1) return 'phase2';
  return 'phase1';
}

export function chaosWave(time: number): number {
  const raw: number = 0.5 + 0.32 * Math.sin(time * 2.1) + 0.18 * Math.sin(time * 5.3 + 1.1);
  return Math.min(1, Math.max(0, raw));
}

export function seekerArenaAmbience(base: ZoneAmbience, stage: SeekerArenaStage, time: number): ZoneAmbience {
  let result: ZoneAmbience = base;
  switch (stage) {
    case 'calm':
      result = base;
      break;
    case 'phase1':
      result = PHASE1_AMBIENCE;
      break;
    case 'phase2':
      result = PHASE2_AMBIENCE;
      break;
    case 'phase3':
      result = blendAmbience(PHASE3_SCARLET, PHASE3_CYAN, chaosWave(time));
      break;
  }
  return result;
}

export function seekerArenaWeather(base: ZoneWeather, stage: SeekerArenaStage): ZoneWeather {
  let result: ZoneWeather = base;
  switch (stage) {
    case 'calm':
      result = base;
      break;
    case 'phase1':
      result = { ...base, rain: 0.14, wet: Math.max(base.wet, 0.55), lightning: LIGHTNING_PHASE1 };
      break;
    case 'phase2':
      result = { ...base, rain: 0.54, wet: Math.max(base.wet, 0.78), lightning: LIGHTNING_PHASE2 };
      break;
    case 'phase3':
      result = { ...base, rain: 0.96, wet: 1, lightning: LIGHTNING_PHASE3 };
      break;
  }
  return result;
}

export function seekerChaosTear(stage: SeekerArenaStage, transitionPulse: number, time: number, gentle: boolean): TearLook {
  const pulse: number = Math.min(1, Math.max(0, transitionPulse));
  const surge: number = stage === 'phase3' ? Math.max(0, Math.sin(time * 3.7) * Math.sin(time * 1.45 + 0.6)) : 0;
  const peak: number = Math.max(pulse, surge * 0.55);
  if (peak <= 0.02) return CALM_LOOK;
  if (gentle) return { ...CALM_LOOK, white: pulse * 0.16, banded: false };
  const microSlip: number = stage === 'phase3' && surge > 0.62 ? (surge - 0.62) * 0.036 : 0;
  return {
    split: 0.008 * peak + 0.016 * pulse,
    slip: 0.022 * pulse + microSlip,
    density: pulse > 0.1 ? 0.35 : 0.22,
    tear: 0.42 * pulse + (stage === 'phase3' ? surge * 0.16 : 0),
    blocks: 0.26 * pulse,
    white: 0.18 * pulse,
    banded: true,
  };
}

export function seekerPresenceColor(phase: number, time: number, out: Color): Color {
  if (phase >= 2) return out.copy(COLOR_SCARLET).lerp(COLOR_CYAN, chaosWave(time));
  if (phase === 1) return out.copy(COLOR_VIOLET);
  return out.copy(COLOR_GOLD);
}

interface FloatingShard {
  readonly mesh: Mesh;
  readonly material: MeshStandardMaterial;
  readonly angle: number;
  readonly radius: number;
  readonly heightOffset: number;
  readonly spinSpeed: number;
  readonly speed: number;
  readonly bobPhase: number;
  lift: number;
}

interface ArenaRig {
  readonly root: Group;
  readonly outerDial: GroundLight;
  readonly innerDial: GroundLight;
  readonly hourHand: GroundLight;
  readonly minuteHand: GroundLight;
  readonly rifts: readonly GroundLight[];
  readonly shards: readonly FloatingShard[];
  readonly geometries: readonly (OctahedronGeometry | DodecahedronGeometry)[];
}

export interface SeekerArenaDeps {
  readonly world: World;
  readonly scene: Scene;
  readonly stage: Pick<Stage, 'setAmbience' | 'setFlash'>;
  readonly weather: Pick<Sky, 'setLightning' | 'pulse' | 'strike' | 'light'>;
  readonly rain: Pick<Rainfall, 'setWeather'>;
  readonly camera: Pick<IsoCamera, 'addTrauma'>;
  readonly particles: Pick<ParticleSystem, 'burst'>;
  readonly tearPass: Pick<TearPass, 'show'>;
  readonly gentle: () => boolean;
}

export interface SeekerArena {
  handle(events: readonly WorldEvent[]): void;
  update(now: number, dt: number, simDt: number, tearOwned: boolean): void;
  reset(): void;
}

function createRig(scene: Scene): ArenaRig {
  const root: Group = new Group();
  const cx: number = SEEKER_ARENA.centreX;
  const cz: number = SEEKER_ARENA.centreZ;
  const outerDial: GroundLight = createGroundLight(COLOR_GOLD, { kind: 'round', radius: SEEKER_ARENA.outerRadius, inner: SEEKER_ARENA.outerRadius - 1.15, arc: Math.PI * 2 }, { fill: 0.18, band: 1.4, width: 0.75, wobble: 0.35, grain: 0.55 });
  outerDial.mesh.position.set(cx, floorUp(cx, SEEKER_ARENA.groundHeight, cz), cz);
  const innerDial: GroundLight = createGroundLight(COLOR_GOLD, { kind: 'round', radius: SEEKER_ARENA.innerRadius, inner: SEEKER_ARENA.innerRadius - 0.65, arc: Math.PI * 2 }, { fill: 0.26, band: 1.25, width: 0.5, wobble: 0.25, grain: 0.65 });
  innerDial.mesh.position.set(cx, floorUp(cx, SEEKER_ARENA.groundHeight, cz), cz);
  const hourHand: GroundLight = createGroundLight(COLOR_GOLD, { kind: 'lane', halfWidth: SEEKER_ARENA.handHalfWidth, start: SEEKER_ARENA.handStart, length: SEEKER_ARENA.hourLength }, { fill: 0.55, band: 0.9, width: 0.34, wobble: 0.2 });
  hourHand.mesh.position.set(cx, floorUp(cx, SEEKER_ARENA.riftHeight, cz), cz);
  const minuteHand: GroundLight = createGroundLight(COLOR_GOLD, { kind: 'lane', halfWidth: SEEKER_ARENA.handHalfWidth * 0.78, start: SEEKER_ARENA.handStart, length: SEEKER_ARENA.minuteLength }, { fill: 0.45, band: 1.05, width: 0.28, wobble: 0.22 });
  minuteHand.mesh.position.set(cx, floorUp(cx, SEEKER_ARENA.riftHeight, cz), cz);
  root.add(outerDial.mesh, innerDial.mesh, hourHand.mesh, minuteHand.mesh);

  const rifts: GroundLight[] = [];
  for (let index: number = 0; index < SEEKER_ARENA.riftCount; index += 1) {
    const angle: number = (index / SEEKER_ARENA.riftCount) * Math.PI * 2 + 0.35;
    const rx: number = cx + Math.cos(angle) * SEEKER_ARENA.riftRing;
    const rz: number = cz + Math.sin(angle) * SEEKER_ARENA.riftRing;
    const rift: GroundLight = createGroundLight(COLOR_VIOLET, { kind: 'round', radius: SEEKER_ARENA.riftRadius, inner: 0, arc: Math.PI * 2 }, { fill: 0.75, band: 1.1, width: 0.65, wobble: 0.48, hollow: 0.4, grain: 0.8 });
    rift.mesh.position.set(rx, floorUp(rx, SEEKER_ARENA.riftHeight, rz), rz);
    root.add(rift.mesh);
    rifts.push(rift);
  }

  const octa: OctahedronGeometry = new OctahedronGeometry(0.68, 0);
  const dodeca: DodecahedronGeometry = new DodecahedronGeometry(0.56, 0);
  const shards: FloatingShard[] = [];
  for (let index: number = 0; index < SEEKER_ARENA.shardCount; index += 1) {
    const t: number = index / SEEKER_ARENA.shardCount;
    const angle: number = t * Math.PI * 2;
    const radius: number = SEEKER_ARENA.shardOrbitMin + ((index * 37) % 10) / 10 * (SEEKER_ARENA.shardOrbitMax - SEEKER_ARENA.shardOrbitMin);
    const material: MeshStandardMaterial = new MeshStandardMaterial({ color: BASALT_BASE, emissive: COLOR_VIOLET, emissiveIntensity: 0.9, roughness: 0.42, metalness: 0.35 });
    const mesh: ThreeMesh = new ThreeMesh(index % 2 === 0 ? octa : dodeca, material);
    const scaleY: number = 1.45 + (index % 3) * 0.48;
    const scaleXZ: number = 0.65 + (index % 4) * 0.16;
    mesh.scale.set(scaleXZ, scaleY, scaleXZ);
    mesh.visible = false;
    root.add(mesh);
    shards.push({
      mesh,
      material,
      angle,
      radius,
      heightOffset: (index % 3) * 1.15,
      spinSpeed: (index % 2 === 0 ? 1 : -1) * (0.9 + (index % 4) * 0.35),
      speed: (index % 2 === 0 ? 1 : -1) * (0.18 + (index % 3) * 0.08),
      bobPhase: index * 1.27,
      lift: 0,
    });
  }

  scene.add(root);
  return { root, outerDial, innerDial, hourHand, minuteHand, rifts, shards, geometries: [octa, dodeca] };
}

function disposeRig(rig: ArenaRig): void {
  rig.outerDial.dispose();
  rig.innerDial.dispose();
  rig.hourHand.dispose();
  rig.minuteHand.dispose();
  for (const rift of rig.rifts) rift.dispose();
  for (const shard of rig.shards) shard.material.dispose();
  for (const geometry of rig.geometries) geometry.dispose();
  rig.root.removeFromParent();
}

export function createSeekerArena(deps: SeekerArenaDeps): SeekerArena {
  let rig: ArenaRig | null = null;
  let lastStage: SeekerArenaStage = 'calm';
  let shownAmbience: ZoneAmbience | null = null;
  let ambienceFrom: ZoneAmbience | null = null;
  let ambienceProgress: number = 1;
  let clock: number = 0;
  let hourAngle: number = 0;
  let minuteAngle: number = 1.6;
  let transitionPulse: number = 0;
  let sparkTimer: number = 0;
  let surgeTimer: number = SEEKER_ARENA.chaosSurgeMin;
  let tearActive: boolean = false;
  const scratch: Color = new Color();
  const secondary: Color = new Color();

  const clearRig = (): void => {
    if (rig !== null) {
      disposeRig(rig);
      rig = null;
    }
    if (tearActive) {
      deps.tearPass.show(CALM_LOOK, clock);
      tearActive = false;
    }
    lastStage = 'calm';
    shownAmbience = null;
    ambienceFrom = null;
    ambienceProgress = 1;
    transitionPulse = 0;
    sparkTimer = 0;
    surgeTimer = SEEKER_ARENA.chaosSurgeMin;
  };

  const applyWeatherFor = (stage: SeekerArenaStage): void => {
    const next: ZoneWeather = seekerArenaWeather(deps.world.zone.weather, stage);
    deps.weather.setLightning(next.lightning);
    deps.rain.setWeather(next);
  };

  const sprayAt = (x: number, y: number, z: number, color: Color, count: number, speedMax: number, liftMax: number): void => {
    deps.particles.burst({ x, y, z, count, color, speed: { min: 1.2, max: speedMax }, lift: { min: 1.6, max: liftMax }, life: { min: 0.45, max: 1.25 }, size: { min: 0.14, max: 0.34 }, gravity: 2.2, drag: 0.9, dirX: 0, dirZ: 0, spread: Math.PI * 2, jitter: 0.9 });
  };

  const triggerPhaseShock = (phase: number): void => {
    const boss: MonsterState | null = seekerBossOf(deps.world);
    const x: number = boss?.pos.x ?? SEEKER_ARENA.centreX;
    const z: number = boss?.pos.z ?? SEEKER_ARENA.centreZ;
    const isChaos: boolean = phase >= 2;
    transitionPulse = isChaos ? 1 : 0.68;
    deps.weather.strike(isChaos ? 1 : 0.85);
    deps.camera.addTrauma(isChaos ? SEEKER_ARENA.phase3Trauma : SEEKER_ARENA.phase2Trauma);
    sprayAt(x, floorUp(x, 1.5, z), z, isChaos ? COLOR_SCARLET : COLOR_VIOLET, isChaos ? 72 : 52, isChaos ? 12 : 9, isChaos ? 11 : 8);
    if (isChaos) sprayAt(SEEKER_ARENA.centreX, floorUp(SEEKER_ARENA.centreX, 1.2, SEEKER_ARENA.centreZ), SEEKER_ARENA.centreZ, COLOR_CYAN, 48, 11, 10);
  };

  const triggerVictoryClear = (): void => {
    if (rig === null) return;
    for (const shard of rig.shards) {
      if (!shard.mesh.visible) continue;
      sprayAt(shard.mesh.position.x, shard.mesh.position.y, shard.mesh.position.z, COLOR_VICTORY, 14, 7, 6);
    }
    deps.weather.pulse(0.6);
    transitionPulse = 0;
  };

  return {
    handle(events: readonly WorldEvent[]): void {
      for (const event of events) {
        if (event.type === 'zone_changed') {
          clearRig();
          continue;
        }
        if (deps.world.zone.id !== SEEKER_ARENA.zoneId) continue;
        if (event.type === 'boss_phase') {
          const boss: MonsterState | null = seekerBossOf(deps.world);
          if (boss !== null && boss.id === event.monsterId) triggerPhaseShock(event.phase);
        } else if (event.type === 'boss_defeated' && event.monster === SEEKER_ARENA.bossId) {
          triggerVictoryClear();
        }
      }
    },
    reset(): void {
      clearRig();
    },
    update(now: number, dt: number, simDt: number, tearOwned: boolean): void {
      if (deps.world.zone.id !== SEEKER_ARENA.zoneId) {
        if (rig !== null || shownAmbience !== null) clearRig();
        return;
      }
      clock += dt;
      const stage: SeekerArenaStage = seekerArenaStage(deps.world);
      if (stage !== lastStage) {
        applyWeatherFor(stage);
        if (stage === 'phase1' && lastStage === 'calm') deps.weather.pulse(0.5);
        ambienceFrom = shownAmbience ?? deps.world.zone.ambience;
        ambienceProgress = 0;
        lastStage = stage;
      }
      const targetAmbience: ZoneAmbience = seekerArenaAmbience(deps.world.zone.ambience, stage, clock);
      if (ambienceFrom !== null) {
        const span: number = stage === 'calm' ? SEEKER_ARENA.calmRestoreSeconds : SEEKER_ARENA.phaseBlendSeconds;
        ambienceProgress = Math.min(1, ambienceProgress + dt / span);
        if (ambienceProgress >= 1) {
          shownAmbience = targetAmbience;
          ambienceFrom = null;
        } else {
          const eased: number = ambienceProgress * ambienceProgress * (3 - 2 * ambienceProgress);
          shownAmbience = blendAmbience(ambienceFrom, targetAmbience, eased);
        }
        deps.stage.setAmbience(shownAmbience);
        deps.stage.setFlash(deps.weather.light);
      } else if (stage === 'phase3') {
        shownAmbience = targetAmbience;
        deps.stage.setAmbience(shownAmbience);
        deps.stage.setFlash(deps.weather.light);
      }

      if (stage !== 'calm' && rig === null) rig = createRig(deps.scene);
      if (rig !== null) {
        const wave: number = chaosWave(clock);
        if (stage === 'phase3') {
          scratch.copy(COLOR_SCARLET).lerp(COLOR_CYAN, wave);
          secondary.copy(COLOR_CYAN).lerp(COLOR_SCARLET, wave);
        } else if (stage === 'phase2') {
          scratch.copy(COLOR_VIOLET);
          secondary.copy(COLOR_SCARLET).lerp(COLOR_VIOLET, 0.55);
        } else {
          scratch.copy(COLOR_GOLD);
          secondary.copy(COLOR_GOLD);
        }

        const dialGlow: number = stage === 'calm' ? 0 : stage === 'phase1' ? 0.24 : stage === 'phase2' ? 0.38 : 0.52 + 0.14 * Math.sin(clock * 7.5);
        const handGlow: number = stage === 'calm' ? 0 : stage === 'phase1' ? 0.3 : stage === 'phase2' ? 0.48 : 0.68;
        const riftGlow: number = stage === 'phase3' ? 0.48 + 0.18 * Math.sin(clock * 6.2) : stage === 'phase2' ? 0.26 : 0;

        if (stage === 'phase1') {
          hourAngle += dt * 0.22;
          minuteAngle += dt * 0.72;
        } else if (stage === 'phase2') {
          hourAngle += dt * 0.55;
          minuteAngle -= dt * 1.45;
        } else if (stage === 'phase3') {
          const jitter: number = Math.sin(clock * 9.5) > 0.35 ? -2.8 : 3.4;
          hourAngle += dt * (1.5 + Math.cos(clock * 4.2) * 1.1);
          minuteAngle += dt * jitter;
        }

        rig.outerDial.tint(scratch);
        rig.innerDial.tint(secondary);
        rig.hourHand.tint(scratch);
        rig.minuteHand.tint(secondary);
        rig.outerDial.show(dialGlow);
        rig.innerDial.show(dialGlow * 1.15);
        rig.hourHand.show(handGlow);
        rig.minuteHand.show(handGlow);
        rig.hourHand.mesh.rotation.z = hourAngle;
        rig.minuteHand.mesh.rotation.z = minuteAngle;
        rig.outerDial.step(dt, clock);
        rig.innerDial.step(dt, clock);
        rig.hourHand.step(dt, clock);
        rig.minuteHand.step(dt, clock);

        rig.rifts.forEach((rift: GroundLight, index: number): void => {
          const flicker: number = stage === 'phase3' ? 0.7 + 0.3 * Math.sin(clock * 8.4 + index * 1.7) : 1;
          rift.tint(index % 2 === 0 ? scratch : secondary);
          rift.show(riftGlow * flicker);
          rift.step(dt, clock);
        });

        rig.shards.forEach((shard: FloatingShard, index: number): void => {
          const wantedLift: number = stage === 'phase3' ? 1 : stage === 'phase2' && index < SEEKER_ARENA.shardPhase2Count ? 0.55 : 0;
          shard.lift += (wantedLift - shard.lift) * (1 - Math.exp(-2.4 * dt));
          if (shard.lift < 0.01 && wantedLift === 0) {
            shard.mesh.visible = false;
            return;
          }
          shard.mesh.visible = true;
          const speedScale: number = stage === 'phase3' ? 2.3 : 1;
          const orbitAngle: number = shard.angle + clock * shard.speed * speedScale;
          const wobbleR: number = stage === 'phase3' ? Math.sin(clock * 3.1 + shard.bobPhase) * 1.4 : 0;
          const r: number = shard.radius + wobbleR;
          const sx: number = SEEKER_ARENA.centreX + Math.cos(orbitAngle) * r;
          const sz: number = SEEKER_ARENA.centreZ + Math.sin(orbitAngle) * r;
          const targetY: number = (stage === 'phase3' ? SEEKER_ARENA.shardPhase3Lift : SEEKER_ARENA.shardPhase2Lift) + shard.heightOffset + Math.sin(clock * 2.6 + shard.bobPhase) * (stage === 'phase3' ? 0.95 : 0.45);
          const sy: number = SEEKER_ARENA.shardRestY + (targetY - SEEKER_ARENA.shardRestY) * shard.lift;
          shard.mesh.position.set(sx, floorUp(sx, sy, sz), sz);
          shard.mesh.rotation.x = clock * shard.spinSpeed * (stage === 'phase3' ? 1.8 : 0.7);
          shard.mesh.rotation.y = clock * shard.spinSpeed * 1.25;
          shard.mesh.rotation.z = Math.sin(clock * 1.9 + shard.bobPhase) * 0.45;
          shard.material.emissive.copy(index % 2 === 0 ? scratch : secondary);
          shard.material.emissiveIntensity = stage === 'phase3' ? 1.6 + 0.9 * wave : 0.85;
        });

        const lightsGone: boolean =
          rig.outerDial.strength < 0.004 &&
          rig.innerDial.strength < 0.004 &&
          rig.hourHand.strength < 0.004 &&
          rig.minuteHand.strength < 0.004 &&
          rig.rifts.every((rift: GroundLight): boolean => rift.strength < 0.004);
        if (stage === 'calm' && lightsGone && rig.shards.every((shard: FloatingShard): boolean => !shard.mesh.visible)) {
          disposeRig(rig);
          rig = null;
        } else if (simDt > 0 && stage !== 'calm') {
          sparkTimer -= simDt;
          if (sparkTimer <= 0) {
            sparkTimer = stage === 'phase3' ? SEEKER_ARENA.sparkIntervalPhase3 : stage === 'phase2' ? SEEKER_ARENA.sparkIntervalPhase2 : SEEKER_ARENA.sparkIntervalPhase1;
            const boss: MonsterState | null = seekerBossOf(deps.world);
            if (boss !== null) sprayAt(boss.pos.x, floorUp(boss.pos.x, 1.35, boss.pos.z), boss.pos.z, scratch, stage === 'phase3' ? 8 : 4, stage === 'phase3' ? 5.2 : 3.2, stage === 'phase3' ? 6.5 : 4.2);
            if (stage === 'phase2' || stage === 'phase3') {
              const chosen: GroundLight | undefined = rig.rifts[Math.floor(clock * 7) % rig.rifts.length];
              if (chosen !== undefined) sprayAt(chosen.mesh.position.x, floorUp(chosen.mesh.position.x, 0.35, chosen.mesh.position.z), chosen.mesh.position.z, secondary, stage === 'phase3' ? 7 : 3, 4.4, stage === 'phase3' ? 7.2 : 4.4);
            }
          }
          if (stage === 'phase3') {
            surgeTimer -= simDt;
            if (surgeTimer <= 0) {
              surgeTimer = SEEKER_ARENA.chaosSurgeMin + ((Math.sin(clock * 13.7) * 0.5 + 0.5) * (SEEKER_ARENA.chaosSurgeMax - SEEKER_ARENA.chaosSurgeMin));
              deps.weather.strike(0.9);
              deps.camera.addTrauma(SEEKER_ARENA.chaosTrauma);
            }
          }
        }
      }

      if (transitionPulse > 0) transitionPulse = Math.max(0, transitionPulse - dt / SEEKER_ARENA.transitionPulseSpan);
      if (!tearOwned) {
        const look: TearLook = seekerChaosTear(stage, transitionPulse, clock, deps.gentle());
        const calm: boolean = look.split <= 0 && look.slip <= 0 && look.tear <= 0 && look.blocks <= 0 && look.white <= 0;
        if (!calm) {
          deps.tearPass.show(look, now);
          tearActive = true;
        } else if (tearActive) {
          deps.tearPass.show(CALM_LOOK, now);
          tearActive = false;
        }
      } else {
        tearActive = false;
      }
    },
  };
}
