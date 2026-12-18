export type RevealStart = 'armed' | 'shown';

export const REVEAL: { readonly armedClass: string; readonly seenClass: string; readonly stepProperty: string; readonly threshold: number; readonly maxSteps: number } = {
  armedClass: 'armed',
  seenClass: 'seen',
  stepProperty: '--changelog-step',
  threshold: 0.15,
  maxSteps: 8,
};

export function revealStart(top: number, viewportHeight: number, reduced: boolean): RevealStart {
  return !reduced && top > viewportHeight ? 'armed' : 'shown';
}

export function revealStep(index: number): number {
  return Math.min(index, REVEAL.maxSteps);
}

export function mountChangelog(section: HTMLElement): void {
  const reduced: boolean = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (revealStart(section.getBoundingClientRect().top, window.innerHeight, reduced) === 'shown') return;
  const parts: readonly HTMLElement[] = [...section.querySelectorAll<HTMLElement>('.changelog-head, .changelog-summary, .changelog-lines li, .changelog-pick')];
  parts.forEach((part: HTMLElement, index: number): void => part.style.setProperty(REVEAL.stepProperty, String(revealStep(index))));
  section.classList.add(REVEAL.armedClass);
  new IntersectionObserver(
    (entries: IntersectionObserverEntry[], observer: IntersectionObserver): void => {
      if (!entries.some((entry: IntersectionObserverEntry): boolean => entry.isIntersecting)) return;
      section.classList.add(REVEAL.seenClass);
      observer.disconnect();
    },
    { threshold: REVEAL.threshold },
  ).observe(section);
}
