import { mountHeroModel } from './hero-model.ts';
import type { HeroModelController } from './hero-model.ts';

export type HeroPick = 'man' | 'woman';

export const HERO = {
  fallback: 'man',
} as const;

export function readPick(value: string | undefined): HeroPick {
  return value === 'woman' || value === 'man' ? value : HERO.fallback;
}

export function mountHero(stage: HTMLElement, picks: readonly HTMLButtonElement[]): void {
  const canvas: HTMLCanvasElement | null = stage.querySelector<HTMLCanvasElement>('[data-hero-canvas]');
  if (canvas === null) return;
  let selected: HeroPick = HERO.fallback;
  const updateButtons = (choice: HeroPick): void => {
    selected = choice;
    stage.dataset['hero'] = choice;
    for (const button of picks) button.setAttribute('aria-pressed', String(readPick(button.dataset['pick']) === choice));
  };
  const controller: HeroModelController = mountHeroModel({ stage, canvas }, HERO.fallback, updateButtons);
  for (const button of picks) {
    const choice: HeroPick = readPick(button.dataset['pick']);
    button.addEventListener('click', (): void => {
      if (choice !== selected) {
        updateButtons(choice);
        controller.choose(choice);
      }
    });
  }
  updateButtons(HERO.fallback);
}
