import { mountSiteHeader } from './header.ts';

const mount: Element | null = document.querySelector('[data-site-header]');
if (mount !== null) mountSiteHeader(mount);

const guideStage: Element | null = document.querySelector('[data-guide-hero-stage]');
if (guideStage instanceof HTMLElement) {
  const reduced: boolean = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pickButtons: readonly HTMLButtonElement[] = [...guideStage.querySelectorAll<HTMLButtonElement>('[data-guide-pick]')];

  const activateVideo = (hero: 'man' | 'woman'): void => {
    if (reduced) return;
    const video: HTMLVideoElement | null = guideStage.querySelector<HTMLVideoElement>(`[data-guide-video="${hero}"]`);
    if (video === null) return;
    for (const source of video.querySelectorAll<HTMLSourceElement>('source[data-src]')) {
      const url: string | null = source.getAttribute('data-src');
      if (url !== null) {
        source.src = url;
        source.removeAttribute('data-src');
      }
    }
    if (video.readyState === 0) video.load();
    void (async (): Promise<void> => {
      try {
        await video.play();
        video.classList.add('on');
      } catch {
        return;
      }
    })();
  };

  const chooseHero = (hero: 'man' | 'woman'): void => {
    guideStage.dataset['hero'] = hero;
    for (const btn of pickButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset['guidePick'] === hero));
    }
    for (const img of guideStage.querySelectorAll<HTMLImageElement>(`[data-guide-still="${hero}"] img[data-src]`)) {
      const src: string | null = img.getAttribute('data-src');
      if (src !== null) {
        img.src = src;
        img.removeAttribute('data-src');
      }
    }
    for (const source of guideStage.querySelectorAll<HTMLSourceElement>(`[data-guide-still="${hero}"] source[data-srcset]`)) {
      const srcset: string | null = source.getAttribute('data-srcset');
      if (srcset !== null) {
        source.srcset = srcset;
        source.removeAttribute('data-srcset');
      }
    }
    activateVideo(hero);
  };

  for (const btn of pickButtons) {
    btn.addEventListener('click', (): void => {
      chooseHero(btn.dataset['guidePick'] === 'woman' ? 'woman' : 'man');
    });
  }

  activateVideo('man');
}
