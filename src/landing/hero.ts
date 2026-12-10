export type HeroPick = 'man' | 'woman';

export const HERO = {
  fallback: 'man',
  startAfterLoadMs: 300,
} as const;

export function readPick(value: string | undefined): HeroPick {
  return value === 'woman' || value === 'man' ? value : HERO.fallback;
}

function fillStill(stage: HTMLElement, pick: HeroPick): void {
  const picture: HTMLElement | null = stage.querySelector<HTMLElement>(`[data-hero-still="${pick}"]`);
  if (picture === null) return;
  const img: HTMLImageElement | null = picture.querySelector<HTMLImageElement>('img[data-src]');
  if (img === null) return;
  img.src = img.dataset['src'] ?? '';
  img.removeAttribute('data-src');
}

export function mountHero(stage: HTMLElement, picks: readonly HTMLButtonElement[]): void {
  const choose = (choice: HeroPick): void => {
    fillStill(stage, choice);
    stage.dataset['hero'] = choice;
    for (const button of picks) button.setAttribute('aria-pressed', String(readPick(button.dataset['pick']) === choice));
  };

  for (const button of picks) {
    const choice: HeroPick = readPick(button.dataset['pick']);
    button.addEventListener('pointerenter', (): void => fillStill(stage, choice), { once: true });
    button.addEventListener('focus', (): void => fillStill(stage, choice), { once: true });
    button.addEventListener('click', (): void => choose(choice));
  }

}
