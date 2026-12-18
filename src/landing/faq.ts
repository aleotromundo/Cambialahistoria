const ACCORDION_MS: number = 280;
const ACCORDION_EASE: string = 'cubic-bezier(0.22, 1, 0.36, 1)';

type AccordionState = 'closed' | 'opening' | 'open' | 'closing';

function animateHeight(body: HTMLElement, fromPx: number, toPx: number, opening: boolean, onFinish: () => void): Animation | null {
  if (typeof body.animate !== 'function') {
    onFinish();
    return null;
  }
  body.style.overflow = 'hidden';
  const keyframes: Keyframe[] = opening
    ? [
        { height: `${fromPx}px`, opacity: fromPx > 0 ? 0.6 : 0, transform: 'translateY(-4px)' },
        { height: `${toPx}px`, opacity: 1, transform: 'translateY(0)' },
      ]
    : [
        { height: `${fromPx}px`, opacity: 1, transform: 'translateY(0)' },
        { height: '0px', opacity: 0, transform: 'translateY(-4px)' },
      ];
  const anim: Animation = body.animate(keyframes, { duration: ACCORDION_MS, easing: ACCORDION_EASE });
  anim.addEventListener('finish', onFinish, { once: true });
  return anim;
}

export function mountFaqAccordion(root: ParentNode = document): void {
  const reducedMotion: boolean = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) return;

  for (const details of root.querySelectorAll<HTMLDetailsElement>('details.faq-item')) {
    const summary: HTMLElement | null = details.querySelector<HTMLElement>('summary');
    const body: HTMLElement | null = details.querySelector<HTMLElement>('.faq-body');
    if (summary === null || body === null) continue;

    let running: Animation | null = null;
    let state: AccordionState = details.open ? 'open' : 'closed';
    let token: number = 0;

    summary.addEventListener('click', (event: MouseEvent): void => {
      event.preventDefault();
      const wantOpen: boolean = state === 'closed' || state === 'closing';
      const currentHeight: number = details.open ? body.getBoundingClientRect().height : 0;
      token += 1;
      const myToken: number = token;
      if (running !== null) {
        running.cancel();
        running = null;
      }

      if (wantOpen) {
        details.classList.remove('is-closing');
        details.open = true;
        state = 'opening';
        const targetHeight: number = body.scrollHeight;
        running = animateHeight(body, currentHeight, targetHeight, true, (): void => {
          if (myToken !== token) return;
          body.style.overflow = '';
          state = 'open';
          running = null;
        });
      } else {
        details.classList.add('is-closing');
        state = 'closing';
        const fromHeight: number = currentHeight > 0 ? currentHeight : body.scrollHeight;
        running = animateHeight(body, fromHeight, 0, false, (): void => {
          if (myToken !== token) return;
          body.style.overflow = '';
          details.open = false;
          details.classList.remove('is-closing');
          state = 'closed';
          running = null;
        });
      }
    });
  }
}
