import type { Command, World, WorldEvent } from '../sim/world/types.ts';
import { element } from './dom-element.ts';
import type { GlitchSettingsStore } from './glitch/glitch-settings.ts';
import { tearIsGentle } from './glitch/glitch-settings.ts';
import type { GlitchView } from './glitch/glitch-view.ts';
import { createGlitchView } from './glitch/glitch-view.ts';
import type { Actors } from './render/actors.ts';
import { REDUCED_MOTION } from './render/effect-kit.ts';
import type { IsoCamera } from './render/iso-camera.ts';
import type { ParticleSystem } from './render/particles.ts';
import type { Rainfall } from './render/rainfall.ts';
import type { SeekerArena } from './render/seeker-arena.ts';
import { createSeekerArena } from './render/seeker-arena.ts';
import type { Sky } from './render/sky-weather.ts';
import type { Stage } from './render/stage.ts';
import type { TearPass } from './render/tear-pass.ts';
import { createTearPass } from './render/tear-pass.ts';

export interface GameGlitchesDeps {
  readonly world: World;
  readonly stage: Stage;
  readonly glitchSettings: GlitchSettingsStore;
  readonly actors: Actors;
  readonly send: (command: Command) => void;
  readonly weather: Sky;
  readonly rain: Rainfall;
  readonly camera: IsoCamera;
  readonly particles: ParticleSystem;
}

function reducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION).matches;
}

export function startGameGlitches(deps: GameGlitchesDeps): GlitchView {
  const { world, stage, actors, send } = deps;
  const tearPass: TearPass = createTearPass();
  stage.setTear(tearPass.pass);
  const glitches: GlitchView = createGlitchView({
    world,
    scene: stage.scene,
    app: element('hud', HTMLDivElement),
    settings: deps.glitchSettings,
    tearPass,
    reducedMotion,
    hero: () => actors.hero(),
    send,
  });
  const arena: SeekerArena = createSeekerArena({
    world,
    scene: stage.scene,
    stage,
    weather: deps.weather,
    rain: deps.rain,
    camera: deps.camera,
    particles: deps.particles,
    tearPass,
    gentle: (): boolean => tearIsGentle(deps.glitchSettings.get(), reducedMotion()),
  });
  return {
    get tearing(): boolean {
      return glitches.tearing;
    },
    handle(events: readonly WorldEvent[]): void {
      glitches.handle(events);
      arena.handle(events);
    },
    refresh(): void {
      glitches.refresh();
      arena.reset();
    },
    update(now: number, dt: number, simDt: number): void {
      glitches.update(now, dt, simDt);
      arena.update(now, dt, simDt, glitches.tearing);
    },
  };
}
