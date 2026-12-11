import type { DitherLayer } from './layer.ts';
import { mountDither } from './layer.ts';
import { mountDitherImage } from './image.ts';
import { BACKDROPS } from './backdrops.ts';

const MOUNT = {
  painted: 'dithered',
  litPainted: 'dithered-lit',
  hurtPainted: 'dithered-hurt',
  voidPainted: 'dithered-void',
  sharp: 2,
  soft: 1,
  goneClass: 'gone',
  openAnimation: 'title-open',
  voidKind: 'void',
  zoneKindAttribute: 'data-zone-kind',
  bloomPseudo: '::after',
  bloomProperty: '--threshold-bloom',
  bloomPainted: 'bloomed',
  loadingClass: 'loading',
  loadingDoneClass: 'done',
  loadingExitMs: 820,
} as const;

export type TitleEnd = { readonly kind: 'animation'; readonly name: string } | { readonly kind: 'transition'; readonly name: string; readonly running: readonly string[] };

export function titleClosed(end: TitleEnd): boolean {
  if (end.kind === 'animation') return end.name === MOUNT.openAnimation;
  return end.name === 'opacity' && !end.running.includes(MOUNT.openAnimation);
}

export interface PlayingAnimation {
  readonly playState: string;
}

export interface LoadingBackdrop {
  start(): void;
  finish(): void;
}

export function unfinishedNames(animations: readonly PlayingAnimation[]): string[] {
  return animations.filter((animation: PlayingAnimation): boolean => animation.playState !== 'finished').map((animation: PlayingAnimation): string => ('animationName' in animation && typeof animation.animationName === 'string' ? animation.animationName : ''));
}

function keepWhileShown(title: HTMLElement, backdrop: DitherLayer): void {
  const close = (end: TitleEnd): void => {
    if (title.classList.contains(MOUNT.goneClass) && titleClosed(end)) backdrop.release();
  };
  title.addEventListener('animationend', (event: AnimationEvent): void => {
    if (event.target === title) close({ kind: 'animation', name: event.animationName });
  });
  title.addEventListener('transitionend', (event: TransitionEvent): void => {
    if (event.target === title) close({ kind: 'transition', name: event.propertyName, running: unfinishedNames(title.getAnimations()) });
  });
  new MutationObserver((): void => {
    if (!title.classList.contains(MOUNT.goneClass)) backdrop.paint();
  }).observe(title, { attributes: true, attributeFilter: ['class'] });
}

export function mountThresholdBloom(button: HTMLElement): void {
  mountDitherImage(button, { pseudo: MOUNT.bloomPseudo, property: MOUNT.bloomProperty, marks: MOUNT.bloomPainted, layers: BACKDROPS.thresholdBloom, maxRatio: MOUNT.sharp });
}

export function mountLoadingBackdrop(): LoadingBackdrop | null {
  const host: HTMLElement | null = document.getElementById('hud-loading');
  if (host === null) return null;
  const backdrop: DitherLayer = mountDither(host, { className: 'hud-loading-backdrop', layers: BACKDROPS.title, eager: false, marks: MOUNT.painted, maxRatio: MOUNT.sharp });
  let timer: number | null = null;
  const release = (): void => {
    timer = null;
    backdrop.release();
    host.classList.remove(MOUNT.loadingDoneClass);
  };
  return {
    start(): void {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      host.classList.remove(MOUNT.loadingDoneClass);
      host.classList.add(MOUNT.loadingClass);
      backdrop.paint();
    },
    finish(): void {
      if (!host.classList.contains(MOUNT.loadingClass)) return;
      host.classList.remove(MOUNT.loadingClass);
      host.classList.add(MOUNT.loadingDoneClass);
      timer = window.setTimeout(release, MOUNT.loadingExitMs);
    },
  };
}

export function mountBackdrops(): LoadingBackdrop | null {
  const title: HTMLElement | null = document.getElementById('title');
  if (title !== null) keepWhileShown(title, mountDither(title, { className: 'title-backdrop', layers: BACKDROPS.title, eager: true, marks: MOUNT.painted, maxRatio: MOUNT.sharp }));
  const enter: HTMLElement | null = document.getElementById('title-enter');
  if (enter !== null) mountThresholdBloom(enter);
  const fade: HTMLElement | null = document.getElementById('fade');
  if (fade !== null) mountDither(fade, { className: 'veil-mist', layers: BACKDROPS.veilMist, eager: true, marks: MOUNT.painted, maxRatio: MOUNT.soft });
  const vignette: HTMLElement | null = document.getElementById('vignette');
  if (vignette === null) return mountLoadingBackdrop();
  mountDither(vignette, { className: 'vignette-edge', layers: BACKDROPS.edge, eager: true, marks: MOUNT.painted, maxRatio: MOUNT.soft });
  const voidEdge: DitherLayer = mountDither(vignette, { className: 'vignette-void-edge', layers: BACKDROPS.voidEdge, eager: false, marks: MOUNT.voidPainted, maxRatio: MOUNT.soft });
  const lit: DitherLayer = mountDither(vignette, { className: 'vignette-lit', layers: BACKDROPS.voidLit, eager: false, marks: MOUNT.litPainted, maxRatio: MOUNT.soft });
  const wake: DitherLayer = mountDither(vignette, { className: 'vignette-wake', layers: BACKDROPS.wakeSoft, eager: false, marks: null, maxRatio: MOUNT.soft });
  mountDither(vignette, { className: 'vignette-hurt', layers: BACKDROPS.hurt, eager: true, marks: MOUNT.hurtPainted, maxRatio: MOUNT.soft });
  let kind: string | undefined = document.body.dataset['zoneKind'];
  new MutationObserver((): void => {
    const next: string | undefined = document.body.dataset['zoneKind'];
    if (next === kind) return;
    kind = next;
    if (next !== MOUNT.voidKind) return;
    voidEdge.paint();
    lit.paint();
    wake.paint();
  }).observe(document.body, { attributes: true, attributeFilter: [MOUNT.zoneKindAttribute] });
  if (kind !== MOUNT.voidKind) return mountLoadingBackdrop();
  voidEdge.paint();
  lit.paint();
  wake.paint();
  return mountLoadingBackdrop();
}
