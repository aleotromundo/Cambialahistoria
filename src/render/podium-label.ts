import type { Vector2 } from 'three';
import { Vector2 as ThreeVector2 } from 'three';
import type { World } from '../../sim/world/types.ts';
import type { IsoCamera } from './iso-camera.ts';
import { floorUp } from './terrain-lift.ts';
import { place } from './overlay-place.ts';

export const PODIUM_LABELS = [
  { prop: 'satan_podium', id: 'satan', name: 'Satán' },
  { prop: 'loco_podium', id: 'loco', name: 'El Loco' },
] as const;

export const PODIUM_LABEL = {
  hitRadiusScale: 0.44,
  hitHeightScale: 1.8,
  anchorHeightScale: 1.95,
  touchMs: 1600,
} as const;

export interface PodiumSite {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
}

export interface PodiumScreenBounds {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface PodiumProjector {
  project(x: number, y: number, z: number, out: Vector2): boolean;
}

interface PodiumLabelView extends PodiumSite {
  readonly element: HTMLDivElement;
  readonly id: string;
}

export interface PodiumLabels {
  show(world: World): void;
  update(): void;
}

export function createPodiumLabels(root: HTMLElement, layer: HTMLElement, camera: IsoCamera): PodiumLabels {
  let labels: PodiumLabelView[] = [];
  const pointer: Vector2 = new ThreeVector2(-1, -1);
  const anchor: Vector2 = new ThreeVector2();
  let pointerOnWorld: boolean = false;
  let pointerIsTouch: boolean = false;
  let touchLabelUntil: number = 0;
  let pointerPodium: string | null = null;
  const trackPointer = (event: PointerEvent): void => {
    const bounds: DOMRect = root.getBoundingClientRect();
    pointer.set(event.clientX - bounds.left, event.clientY - bounds.top);
    const target: Element | null = event.target instanceof Element ? event.target : null;
    const onWorld: boolean = target !== null && (target.closest('#scene') !== null || target.closest('.podium-label') !== null);
    pointerIsTouch = event.pointerType === 'touch';
    pointerOnWorld = onWorld && !pointerIsTouch && pointer.x >= 0 && pointer.y >= 0 && pointer.x <= root.clientWidth && pointer.y <= root.clientHeight;
    pointerPodium = target?.closest<HTMLElement>('.podium-label')?.dataset['podium'] ?? null;
    if (pointerIsTouch && onWorld) touchLabelUntil = performance.now() + PODIUM_LABEL.touchMs;
  };
  window.addEventListener('pointermove', trackPointer);
  window.addEventListener('pointerdown', trackPointer);
  window.addEventListener('blur', (): void => {
    pointerOnWorld = false;
    pointerPodium = null;
  });
  return {
    show(world: World): void {
      for (const label of labels) label.element.remove();
      labels = [];
      pointerOnWorld = false;
      pointerIsTouch = false;
      touchLabelUntil = 0;
      pointerPodium = null;
      for (const placed of world.zone.props) {
        const spec = PODIUM_LABELS.find((entry): boolean => entry.prop === placed.prop);
        const def = world.content.props.get(placed.prop);
        if (spec === undefined || def === undefined) continue;
        const element: HTMLDivElement = document.createElement('div');
        element.className = 'exit-label station secret podium-label';
        element.dataset['podium'] = spec.id;
        const inner: HTMLSpanElement = document.createElement('span');
        inner.textContent = spec.name;
        element.append(inner);
        layer.append(element);
        labels.push({ element, id: spec.id, x: placed.x, y: placed.y, z: placed.z, scale: def.scale });
      }
    },
    update(): void {
      const touchActive: boolean = pointerIsTouch && performance.now() < touchLabelUntil;
      for (const label of labels) {
        const site: PodiumSite = { ...label, y: floorUp(label.x, label.y, label.z) };
        const bounds: PodiumScreenBounds | null = podiumScreenBounds(site, camera);
        const overFigure: boolean = pointerOverPodium(pointer.x, pointer.y, bounds);
        const shown: boolean = (pointerOnWorld && overFigure) || (touchActive && overFigure) || pointerPodium === label.id;
        label.element.classList.toggle('secret', !shown);
        label.element.classList.toggle('aimed', shown);
        const onScreen: boolean = camera.project(label.x, floorUp(label.x, label.y + label.scale * PODIUM_LABEL.anchorHeightScale, label.z), label.z, anchor);
        const visible: boolean = onScreen && anchor.x >= 0 && anchor.y >= 0 && anchor.x <= root.clientWidth && anchor.y <= root.clientHeight;
        label.element.classList.toggle('edge', !visible);
        place(label.element, anchor);
      }
    },
  };
}

export function podiumScreenBounds(site: PodiumSite, camera: PodiumProjector): PodiumScreenBounds | null {
  const probe: Vector2 = new ThreeVector2();
  const radius: number = site.scale * PODIUM_LABEL.hitRadiusScale;
  const height: number = site.scale * PODIUM_LABEL.hitHeightScale;
  let left: number = Infinity;
  let right: number = -Infinity;
  let top: number = Infinity;
  let bottom: number = -Infinity;
  for (const x of [site.x - radius, site.x + radius]) {
    for (const z of [site.z - radius, site.z + radius]) {
      for (const y of [site.y, site.y + height]) {
        if (!camera.project(x, y, z, probe)) continue;
        left = Math.min(left, probe.x);
        right = Math.max(right, probe.x);
        top = Math.min(top, probe.y);
        bottom = Math.max(bottom, probe.y);
      }
    }
  }
  return left > right || top > bottom ? null : { left, right, top, bottom };
}

export function pointerOverPodium(x: number, y: number, bounds: PodiumScreenBounds | null): boolean {
  return bounds !== null && x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
}
