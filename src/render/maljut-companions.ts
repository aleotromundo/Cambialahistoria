import type { Camera, Scene } from 'three';
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Points, PointsMaterial, SRGBColorSpace, Sprite, SpriteMaterial, Vector3 } from 'three';
import type { Content } from '../../sim/content/types.ts';
import type { World } from '../../sim/world/types.ts';
import type { MaljutHeraldo } from './maljut-heraldo.ts';
import { createMaljutHeraldo, MALJUT_HERALDO } from './maljut-heraldo.ts';
import type { MaljutRiggedActor } from './maljut-rigged-actor.ts';
import { createMaljutRiggedActor, MALJUT_RIGGED } from './maljut-rigged-actor.ts';
import type { CharacterLibrary } from './character-loader.ts';
import type { MistCompanion } from './mist-field.ts';
import { LOCO_LINES } from './maljut-loco-lines.ts';
import { SATAN_LINES } from './maljut-satan-lines.ts';
import { MAGO_LINES } from './maljut-mago-lines.ts';
import { PRIESTESS_LINES } from './maljut-priestess-lines.ts';
import type { ReadonlyVec2, Vec2 } from '../../sim/math.ts';
import type { MaljutSpeaker } from '../audio/maljut-voices.ts';

export interface MaljutCompanions {
  sync(current: MaljutCompanionWorld, dt: number): void;
  list(): readonly MistCompanion[];
  talkFocus(): Vec2 | null;
  dispose(): void;
}

export interface MaljutCompanionWorld {
  readonly zone: Pick<World['zone'], 'id'>;
  readonly player: Pick<World['player'], 'hero' | 'pos'>;
}

export interface MaljutInteraction {
  readonly canvas: HTMLElement;
  readonly camera: Camera;
  readonly talk?: (who: MaljutSpeaker, index: number) => Promise<void> | void;
  readonly silence?: (who: MaljutSpeaker) => void;
}

const TALK = {
  reach: 6,
  cancelReach: 9,
  seconds: 6.5,
  voiceMaxSeconds: 10,
  clickReach: 0.3,
  locoHeight: 2.7,
  satanHeight: 3.8,
  magoHeight: 2.7,
  priestessHeight: 2.7,
  locoAim: 1.6,
  satanAim: 2.3,
  magoAim: 1.6,
  priestessAim: 1.6,
} as const;

type TalkWho = MaljutSpeaker;

interface Speech {
  readonly sprite: Sprite;
  readonly texture: CanvasTexture;
  readonly material: SpriteMaterial;
  say(text: string): void;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string): readonly string[] {
  const lines: string[] = [];
  let current: string = '';
  for (const word of text.split(' ')) {
    const joined: string = current === '' ? word : `${current} ${word}`;
    if (current !== '' && ctx.measureText(joined).width > 880) {
      lines.push(current);
      current = word;
    } else current = joined;
  }
  if (current !== '') lines.push(current);
  return lines.slice(0, 3);
}

function makeSpeech(scene: Scene): Speech {
  const canvas: HTMLCanvasElement = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const texture: CanvasTexture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material: SpriteMaterial = new SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false });
  const sprite: Sprite = new Sprite(material);
  sprite.scale.set(3.4, 0.85, 1);
  sprite.renderOrder = 30;
  sprite.visible = false;
  scene.add(sprite);
  return {
    sprite,
    texture,
    material,
    say(text: string): void {
      const ctx: CanvasRenderingContext2D | null = canvas.getContext('2d');
      if (ctx === null) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = 'rgba(8, 10, 16, 0.72)';
      ctx.beginPath();
      ctx.roundRect(36, 34, 952, 188, 18);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(458, 218);
      ctx.lineTo(512, 254);
      ctx.lineTo(566, 218);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(243, 217, 164, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(36, 34, 952, 188, 18);
      ctx.stroke();
      ctx.font = '700 46px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#efe6d6';
      const lines: readonly string[] = wrapLines(ctx, text);
      const startY: number = 128 - ((lines.length - 1) * 56) / 2;
      lines.forEach((lineText: string, index: number): void => {
        ctx.fillText(lineText, 512, startY + index * 56);
      });
      texture.needsUpdate = true;
      sprite.visible = true;
    },
  };
}

function placeSpeech(speech: Speech | null, at: Vec2 | null, height: number): void {
  if (speech === null || !speech.sprite.visible || at === null) return;
  speech.sprite.position.set(at.x, height, at.z);
}

export function createMaljutCompanions(scene: Scene, library: CharacterLibrary, content: Content, feather: boolean, interaction: MaljutInteraction | null = null): MaljutCompanions {
  let heraldo: MaljutHeraldo | null = null;
  let heraldHero: string | null = null;
  let loco: MaljutRiggedActor | null = null;
  let satan: MaljutRiggedActor | null = null;
  let wolf: MaljutRiggedActor | null = null;
  let mago: MaljutRiggedActor | null = null;
  let priestess: MaljutRiggedActor | null = null;
  const trailAges: Float32Array = new Float32Array(240).fill(99);
  let trailPoints: Points | null = null;
  let trailPosition: BufferAttribute | null = null;
  let trailColor: BufferAttribute | null = null;
  let trailPositions: Float32Array | null = null;
  let trailColors: Float32Array | null = null;
  let trailMaterial: PointsMaterial | null = null;
  let trailHead: number = 0;
  let trailAcc: number = 0;
  let trailLast: Vec2 | null = null;
  let wolfMode: 'free' | 'seek' | 'play' = 'free';
  let wolfTimer: number = 12;
  let seekLeft: number = 0;
  let playLeft: number = 0;
  let hopLeft: number = 0;
  let locoSpeech: Speech | null = null;
  let satanSpeech: Speech | null = null;
  let magoSpeech: Speech | null = null;
  let priestessSpeech: Speech | null = null;
  let talkWho: TalkWho | null = null;
  let talkLeft: number = 0;
  let talkAge: number = 0;
  let talkTicket: number = 0;
  let talkVoice: boolean = false;
  let locoSaid: number = 0;
  let satanSaid: number = 0;
  let magoSaid: number = 0;
  let priestessSaid: number = 0;
  let heroPos: ReadonlyVec2 = { x: 0, z: 0 };

  const absolute = (actor: MaljutRiggedActor | null): Vec2 | null => {
    if (actor === null) return null;
    const at: MistCompanion = actor.companion();
    return { x: heroPos.x + at.at.x, z: heroPos.z + at.at.z };
  };

  const actorFor = (who: TalkWho): MaljutRiggedActor | null => ({ loco, satan, mago, priestess })[who];

  const endTalk = (): void => {
    const leaving: TalkWho | null = talkWho;
    talkTicket += 1;
    talkVoice = false;
    talkAge = 0;
    loco?.release();
    satan?.release();
    mago?.release();
    priestess?.release();
    talkWho = null;
    talkLeft = 0;
    if (locoSpeech !== null) locoSpeech.sprite.visible = false;
    if (satanSpeech !== null) satanSpeech.sprite.visible = false;
    if (magoSpeech !== null) magoSpeech.sprite.visible = false;
    if (priestessSpeech !== null) priestessSpeech.sprite.visible = false;
    if (leaving !== null) interaction?.silence?.(leaving);
  };

  const speechFor = (who: TalkWho): Speech => {
    if (who === 'loco') {
      locoSpeech ??= makeSpeech(scene);
      return locoSpeech;
    }
    if (who === 'mago') {
      magoSpeech ??= makeSpeech(scene);
      return magoSpeech;
    }
    if (who === 'priestess') {
      priestessSpeech ??= makeSpeech(scene);
      return priestessSpeech;
    }
    satanSpeech ??= makeSpeech(scene);
    return satanSpeech;
  };

  const startTalk = (who: TalkWho): void => {
    if (talkWho !== null) endTalk();
    const actor: MaljutRiggedActor | null = actorFor(who);
    if (actor === null) return;
    const lines: readonly string[] = who === 'loco' ? LOCO_LINES : who === 'satan' ? SATAN_LINES : who === 'mago' ? MAGO_LINES : PRIESTESS_LINES;
    const index: number = who === 'loco' ? locoSaid : who === 'satan' ? satanSaid : who === 'mago' ? magoSaid : priestessSaid;
    if (who === 'loco') locoSaid += 1;
    else if (who === 'satan') satanSaid += 1;
    else if (who === 'mago') magoSaid += 1;
    else priestessSaid += 1;
    if (who === 'priestess') actor.play('talk');
    actor.face(heroPos);
    speechFor(who).say(lines[index % lines.length] ?? '');
    talkWho = who;
    talkLeft = TALK.seconds;
    talkAge = 0;
    talkTicket += 1;
    const ticket: number = talkTicket;
    const spoken: Promise<void> | void = interaction?.talk?.(who, index);
    if (spoken === undefined) {
      talkVoice = false;
      return;
    }
    talkVoice = true;
    const settle = async (): Promise<void> => {
      try {
        await spoken;
      } catch {
        return;
      }
      if (ticket === talkTicket) talkVoice = false;
    };
    void settle();
  };

  const ensureTrail = (): Points => {
    if (trailPoints !== null) return trailPoints;
    const geometry: BufferGeometry = new BufferGeometry();
    trailPositions = new Float32Array(trailAges.length * 3);
    trailColors = new Float32Array(trailAges.length * 3);
    trailPosition = new BufferAttribute(trailPositions, 3);
    trailColor = new BufferAttribute(trailColors, 3);
    geometry.setAttribute('position', trailPosition);
    geometry.setAttribute('color', trailColor);
    trailMaterial = new PointsMaterial({ size: 0.15, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true });
    trailPoints = new Points(geometry, trailMaterial);
    trailPoints.frustumCulled = false;
    trailPoints.renderOrder = 25;
    scene.add(trailPoints);
    return trailPoints;
  };

  const updateTrail = (dt: number, at: Vec2 | null): void => {
    if (trailPoints === null || trailPosition === null || trailColor === null || trailPositions === null || trailColors === null || at === null) return;
    const positions: Float32Array = trailPositions;
    const colors: Float32Array = trailColors;
    const movedDist: number = trailLast === null ? 0 : Math.hypot(at.x - trailLast.x, at.z - trailLast.z);
    trailLast = { x: at.x, z: at.z };
    if (movedDist > 0.02) {
      trailAcc += dt;
      while (trailAcc >= 0.03) {
        trailAcc -= 0.03;
        const index: number = trailHead;
        trailHead = (trailHead + 1) % trailAges.length;
        trailAges[index] = 0;
        positions[index * 3] = at.x + (Math.random() - 0.5) * 0.8;
        positions[index * 3 + 1] = 0.2 + Math.random() * 1.1;
        positions[index * 3 + 2] = at.z + (Math.random() - 0.5) * 0.8;
      }
    }
    for (let index: number = 0; index < trailAges.length; index += 1) {
      trailAges[index] = (trailAges[index] ?? 99) + dt;
      const fade: number = Math.min(1, Math.max(0, 1 - (trailAges[index] ?? 99) / 1.4));
      colors[index * 3] = fade * 1.4;
      colors[index * 3 + 1] = fade * 1.0;
      colors[index * 3 + 2] = fade * 0.35;
    }
    trailPosition.needsUpdate = true;
    trailColor.needsUpdate = true;
  };

  const disposeTrail = (): void => {
    if (trailPoints !== null) {
      trailPoints.removeFromParent();
      trailPoints.geometry.dispose();
      trailPoints = null;
    }
    trailPosition = null;
    trailColor = null;
    trailPositions = null;
    trailColors = null;
    trailMaterial?.dispose();
    trailMaterial = null;
    trailAges.fill(99);
    trailHead = 0;
    trailAcc = 0;
    trailLast = null;
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (interaction === null) return;
    const rect: DOMRect = interaction.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const pointer: Vector2Like = { x: ((event.clientX - rect.left) / rect.width) * 2 - 1, y: -(((event.clientY - rect.top) / rect.height) * 2 - 1) };
    let best: TalkWho | null = null;
    let bestDist: number = TALK.clickReach;
    const candidates: readonly { readonly who: TalkWho; readonly actor: MaljutRiggedActor | null; readonly aim: number }[] = [
      { who: 'loco', actor: loco, aim: TALK.locoAim },
      { who: 'satan', actor: satan, aim: TALK.satanAim },
      { who: 'mago', actor: mago, aim: TALK.magoAim },
      { who: 'priestess', actor: priestess, aim: TALK.priestessAim },
    ];
    for (const candidate of candidates) {
      const at: Vec2 | null = absolute(candidate.actor);
      if (at === null) continue;
      if (Math.hypot(at.x - heroPos.x, at.z - heroPos.z) > TALK.reach) continue;
      const projected: Vector3 = new Vector3(at.x, candidate.aim, at.z).project(interaction.camera);
      const dist: number = Math.hypot(projected.x - pointer.x, projected.y - pointer.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = candidate.who;
      }
    }
    if (best !== null) startTalk(best);
  };

  if (interaction !== null) interaction.canvas.addEventListener('pointerdown', onPointerDown);

  const dispose = (): void => {
    endTalk();
    if (interaction !== null) interaction.canvas.style.cursor = '';
    for (const speech of [locoSpeech, satanSpeech, magoSpeech, priestessSpeech]) {
      if (speech === null) continue;
      speech.sprite.removeFromParent();
      speech.texture.dispose();
      speech.material.dispose();
    }
    locoSpeech = null;
    satanSpeech = null;
    magoSpeech = null;
    priestessSpeech = null;
    heraldo?.dispose();
    heraldo = null;
    heraldHero = null;
    loco?.dispose();
    loco = null;
    satan?.dispose();
    satan = null;
    wolf?.dispose();
    wolf = null;
    mago?.dispose();
    mago = null;
    priestess?.dispose();
    priestess = null;
    wolfMode = 'free';
    wolfTimer = 12;
    seekLeft = 0;
    playLeft = 0;
    hopLeft = 0;
    disposeTrail();
  };

  return {
    sync(current: MaljutCompanionWorld, dt: number): void {
      if (current.zone.id !== MALJUT_HERALDO.zone) {
        dispose();
        return;
      }
      const hero = current.player.pos;
      heroPos = hero;
      if (heraldo === null || heraldHero !== current.player.hero) {
        heraldo?.dispose();
        heraldo = createMaljutHeraldo(scene, library, content, feather, hero, current.player.hero);
        heraldHero = current.player.hero;
      }
      heraldo?.update(dt, hero);
      loco ??= createMaljutRiggedActor(
          scene,
          library,
          { rig: 'loco', mode: 'loco', tint: '#ffffff', glow: '#f0c070', homeOffset: { x: 9, z: -7 }, radius: MALJUT_RIGGED.radius },
          hero,
        );
      satan ??= createMaljutRiggedActor(
          scene,
          library,
          { rig: 'satan', mode: 'satan', tint: '#ffffff', glow: '#c870f0', homeOffset: { x: -11, z: 10 }, radius: MALJUT_RIGGED.radius, speed: 2.4 },
          hero,
        );
      if (wolf === null) {
        wolf = createMaljutRiggedActor(
          scene,
          library,
          { rig: 'wolf', mode: 'loco', tint: '#fff4dc', glow: '#ffb347', homeOffset: { x: 4, z: 9 }, radius: MALJUT_RIGGED.radius, speed: 5.2 },
          hero,
        );
        if (wolf !== null) ensureTrail();
      }
      mago ??= createMaljutRiggedActor(
          scene,
          library,
          { rig: 'mago', mode: 'loco', tint: '#ffffff', glow: '#ffb347', homeOffset: { x: -5, z: -10 }, radius: MALJUT_RIGGED.radius, speed: 4.6 },
          hero,
        );
      priestess ??= createMaljutRiggedActor(
          scene,
          library,
          { rig: 'priestess', mode: 'loco', tint: '#ffffff', glow: '#d8c68a', homeOffset: { x: 3, z: 3 }, radius: MALJUT_RIGGED.radius, speed: 1.1 },
          hero,
        );
      const locoAt: Vec2 | null = absolute(loco);
      const satanAt: Vec2 | null = absolute(satan);
      const magoAt: Vec2 | null = absolute(mago);
      const priestessAt: Vec2 | null = absolute(priestess);
      const near = (at: Vec2 | null): boolean => at !== null && Math.hypot(at.x - hero.x, at.z - hero.z) <= TALK.reach;
      if (interaction !== null) interaction.canvas.style.cursor = near(locoAt) || near(satanAt) || near(magoAt) || near(priestessAt) ? 'pointer' : '';
      if (talkWho !== null) {
        const talkAt: Vec2 | null = absolute(actorFor(talkWho));
        talkLeft -= dt;
        talkAge += dt;
        if (talkAt === null || Math.hypot(talkAt.x - hero.x, talkAt.z - hero.z) > TALK.cancelReach) endTalk();
        else if (talkLeft <= 0 && (!talkVoice || talkAge >= TALK.voiceMaxSeconds)) endTalk();
      }
      const speakerAt: Vec2 | null = talkWho === null ? null : absolute(actorFor(talkWho));
      const companions: readonly { readonly who: TalkWho; readonly actor: MaljutRiggedActor | null }[] = [
        { who: 'loco', actor: loco },
        { who: 'satan', actor: satan },
        { who: 'mago', actor: mago },
        { who: 'priestess', actor: priestess },
      ];
      for (const entry of companions) {
        const actor: MaljutRiggedActor | null = entry.actor;
        if (actor === null) continue;
        if (talkWho === null) actor.update(dt, hero);
        else if (entry.who === talkWho) {
          actor.stay(heroPos);
          actor.update(dt, hero);
        } else if (speakerAt !== null) {
          actor.stay(speakerAt);
          actor.update(dt, hero);
        } else actor.update(dt, hero);
      }
      if (wolf !== null) {
        if (wolfMode === 'free') {
          wolf.update(dt, hero);
          wolfTimer -= dt;
          if (wolfTimer <= 0 && locoAt !== null) {
            wolfMode = 'seek';
            seekLeft = 12;
          }
        } else if (wolfMode === 'seek') {
          seekLeft -= dt;
          if (locoAt === null || seekLeft <= 0) {
            wolfMode = 'free';
            wolfTimer = 20;
            wolf.update(dt, hero);
          } else {
            wolf.seek(locoAt);
            wolf.update(dt, hero);
            const wolfNow: Vec2 | null = absolute(wolf);
            if (wolfNow !== null && Math.hypot(wolfNow.x - locoAt.x, wolfNow.z - locoAt.z) <= 2.4) {
              wolfMode = 'play';
              playLeft = 2.5;
              hopLeft = 0;
            }
          }
        } else {
          playLeft -= dt;
          if (locoAt === null || playLeft <= 0) {
            wolfMode = 'free';
            wolfTimer = 20 + Math.random() * 15;
            wolf.update(dt, hero);
          } else {
            wolf.seek(locoAt);
            wolf.face(locoAt);
            hopLeft -= dt;
            if (hopLeft <= 0) {
              wolf.play('pounce');
              hopLeft = 0.9;
            }
            wolf.update(dt, hero);
            wolf.face(locoAt);
          }
        }
      }
      updateTrail(dt, absolute(wolf));
      placeSpeech(locoSpeech, locoAt, TALK.locoHeight);
      placeSpeech(satanSpeech, satanAt, TALK.satanHeight);
      placeSpeech(magoSpeech, magoAt, TALK.magoHeight);
      placeSpeech(priestessSpeech, priestessAt, TALK.priestessHeight);
    },
    list(): readonly MistCompanion[] {
      const companions: MistCompanion[] = [];
      if (heraldo !== null) companions.push(heraldo.companion());
      if (loco !== null) companions.push(loco.companion());
      if (satan !== null) companions.push(satan.companion());
      if (wolf !== null) companions.push(wolf.companion());
      if (mago !== null) companions.push(mago.companion());
      if (priestess !== null) companions.push(priestess.companion());
      return companions;
    },
    talkFocus(): Vec2 | null {
      if (talkWho === null) return null;
      const at: Vec2 | null = absolute(actorFor(talkWho));
      return at === null ? null : { x: (heroPos.x + at.x) / 2, z: (heroPos.z + at.z) / 2 };
    },
    dispose,
  };
}

interface Vector2Like {
  readonly x: number;
  readonly y: number;
}
