export interface RevealOptions {
  readonly reducedMotion?: boolean;
  readonly rootMargin?: string;
  readonly threshold?: number;
}

export function shouldArmReveal(top: number, viewportHeight: number, reducedMotion: boolean): boolean {
  if (reducedMotion) return false;
  return top > viewportHeight * 0.96;
}

export function mountReveals(root: ParentNode = document, options: RevealOptions = {}): () => void {
  const targets: readonly HTMLElement[] = [...root.querySelectorAll<HTMLElement>('[data-reveal]')];
  if (targets.length === 0) return (): void => undefined;

  const reducedMotion: boolean = options.reducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion || typeof IntersectionObserver === 'undefined') {
    for (const el of targets) {
      el.classList.remove('home-reveal');
      el.classList.add('is-visible');
    }
    return (): void => undefined;
  }

  const vh: number = window.innerHeight > 0 ? window.innerHeight : 900;
  const pending: HTMLElement[] = [];
  for (const el of targets) {
    const rect: DOMRect = el.getBoundingClientRect();
    if (shouldArmReveal(rect.top, vh, false)) {
      el.classList.add('home-reveal');
      pending.push(el);
    } else {
      el.classList.add('is-visible');
    }
  }

  if (pending.length === 0) return (): void => undefined;

  const observer: IntersectionObserver = new IntersectionObserver(
    (entries: IntersectionObserverEntry[]): void => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    },
    {
      rootMargin: options.rootMargin ?? '0px 0px -6% 0px',
      threshold: options.threshold ?? 0.04,
    },
  );

  for (const el of pending) observer.observe(el);
  return (): void => observer.disconnect();
}
