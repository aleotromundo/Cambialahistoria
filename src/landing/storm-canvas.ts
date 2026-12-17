export interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  phase: number;
  hue: 'ember' | 'gold' | 'spark' | 'storm';
}

export interface EmberField {
  width: number;
  height: number;
  particles: EmberParticle[];
  pointerX: number;
  pointerY: number;
  targetPointerX: number;
  targetPointerY: number;
  pointerActive: boolean;
  time: number;
}

export const STORM_CANVAS = {
  desktopCount: 64,
  mobileCount: 30,
  maxParticles: 110,
  mobileBreakpoint: 760,
  maxDpr: 2,
  pointerTrailCooldownMs: 36,
} as const;

const HUE_RGB: Readonly<Record<EmberParticle['hue'], readonly [number, number, number]>> = {
  ember: [245, 158, 61],
  gold: [255, 198, 108],
  spark: [255, 124, 46],
  storm: [148, 212, 255],
};

function pickHue(rng: () => number): EmberParticle['hue'] {
  const roll: number = rng();
  if (roll < 0.48) return 'ember';
  if (roll < 0.78) return 'gold';
  if (roll < 0.93) return 'spark';
  return 'storm';
}

export function spawnParticle(width: number, height: number, rng: () => number, scattered: boolean): EmberParticle {
  const biasRight: boolean = rng() < 0.62;
  const x: number = biasRight ? width * (0.34 + rng() * 0.64) : width * rng();
  const y: number = scattered ? height * rng() : height + 8 + rng() * 64;
  const maxLife: number = 4.2 + rng() * 5.8;
  return {
    x,
    y,
    vx: (rng() - 0.42) * 14,
    vy: -(14 + rng() * 28),
    size: 1.1 + rng() * 2.4,
    alpha: 0.25 + rng() * 0.65,
    life: scattered ? rng() * maxLife : 0,
    maxLife,
    phase: rng() * Math.PI * 2,
    hue: pickHue(rng),
  };
}

export function createEmberField(width: number, height: number, count: number, rng: () => number = Math.random): EmberField {
  const safeW: number = Math.max(1, width);
  const safeH: number = Math.max(1, height);
  const particles: EmberParticle[] = [];
  for (let i: number = 0; i < count; i += 1) {
    particles.push(spawnParticle(safeW, safeH, rng, true));
  }
  return {
    width: safeW,
    height: safeH,
    particles,
    pointerX: 0.66,
    pointerY: 0.48,
    targetPointerX: 0.66,
    targetPointerY: 0.48,
    pointerActive: false,
    time: 0,
  };
}

export function seedPointerEmbers(field: EmberField, clientNormX: number, clientNormY: number, rng: () => number = Math.random): void {
  const x: number = clientNormX * field.width;
  const y: number = clientNormY * field.height;
  for (let i: number = 0; i < 2; i += 1) {
    if (field.particles.length >= STORM_CANVAS.maxParticles) break;
    field.particles.push({
      x: x + (rng() - 0.5) * 18,
      y: y + (rng() - 0.5) * 14,
      vx: (rng() - 0.5) * 26,
      vy: -(22 + rng() * 34),
      size: 1.2 + rng() * 1.9,
      alpha: 0.55 + rng() * 0.35,
      life: 0,
      maxLife: 1.4 + rng() * 1.4,
      phase: rng() * Math.PI * 2,
      hue: rng() < 0.7 ? 'gold' : 'spark',
    });
  }
}

export function stepEmberField(field: EmberField, dtSec: number, baseCount: number, rng: () => number = Math.random): void {
  const dt: number = Math.min(0.05, Math.max(0, dtSec));
  field.time += dt;
  const smooth: number = Math.min(1, dt * 4.2);
  field.pointerX += (field.targetPointerX - field.pointerX) * smooth;
  field.pointerY += (field.targetPointerY - field.pointerY) * smooth;

  let write: number = 0;
  for (let i: number = 0; i < field.particles.length; i += 1) {
    const p: EmberParticle | undefined = field.particles[i];
    if (p === undefined) continue;
    p.life += dt;
    const sway: number = Math.sin(field.time * 1.15 + p.phase) * 12;
    p.x += (p.vx + sway) * dt;
    p.y += p.vy * dt;
    const expired: boolean = p.life >= p.maxLife || p.y < -28 || p.x < -40 || p.x > field.width + 40;
    if (expired) {
      if (write < baseCount) {
        field.particles[write] = spawnParticle(field.width, field.height, rng, false);
        write += 1;
      }
      continue;
    }
    field.particles[write] = p;
    write += 1;
  }
  field.particles.length = write;
  while (field.particles.length < baseCount) {
    field.particles.push(spawnParticle(field.width, field.height, rng, false));
  }
}

function drawFrame(ctx: CanvasRenderingContext2D, field: EmberField): void {
  const { width: w, height: h, time } = field;
  ctx.clearRect(0, 0, w, h);

  const px: number = (field.pointerX - 0.5) * 34;
  const py: number = (field.pointerY - 0.5) * 24;
  const breathe: number = 0.88 + Math.sin(time * 0.65) * 0.12;

  const hearthX: number = w * 0.72 + px;
  const hearthY: number = h * 0.58 + py;
  const hearthR: number = Math.max(w, h) * 0.52;
  const hearth: CanvasGradient = ctx.createRadialGradient(hearthX, hearthY, 0, hearthX, hearthY, hearthR);
  hearth.addColorStop(0, `rgba(245, 158, 61, ${(0.22 * breathe).toFixed(3)})`);
  hearth.addColorStop(0.38, `rgba(210, 102, 34, ${(0.1 * breathe).toFixed(3)})`);
  hearth.addColorStop(0.76, 'rgba(34, 22, 16, 0.04)');
  hearth.addColorStop(1, 'rgba(16, 14, 13, 0)');
  ctx.fillStyle = hearth;
  ctx.fillRect(0, 0, w, h);

  const stormX: number = w * 0.64 - px * 0.6;
  const stormY: number = h * 0.22 - py * 0.4;
  const stormR: number = Math.max(w, h) * 0.42;
  const stormGlow: CanvasGradient = ctx.createRadialGradient(stormX, stormY, 0, stormX, stormY, stormR);
  stormGlow.addColorStop(0, 'rgba(136, 188, 240, 0.09)');
  stormGlow.addColorStop(0.5, 'rgba(72, 104, 148, 0.035)');
  stormGlow.addColorStop(1, 'rgba(16, 14, 13, 0)');
  ctx.fillStyle = stormGlow;
  ctx.fillRect(0, 0, w, h);

  const floorGlow: CanvasGradient = ctx.createLinearGradient(0, h * 0.72, 0, h);
  floorGlow.addColorStop(0, 'rgba(245, 158, 61, 0)');
  floorGlow.addColorStop(0.65, 'rgba(245, 134, 46, 0.06)');
  floorGlow.addColorStop(1, 'rgba(16, 14, 13, 0)');
  ctx.fillStyle = floorGlow;
  ctx.fillRect(0, h * 0.72, w, h * 0.28);

  for (const p of field.particles) {
    const progress: number = p.life / p.maxLife;
    const fadeIn: number = Math.min(1, progress / 0.14);
    const fadeOut: number = Math.min(1, (1 - progress) / 0.26);
    const twinkle: number = 0.74 + Math.sin(time * 3.1 + p.phase) * 0.26;
    const alpha: number = p.alpha * fadeIn * fadeOut * twinkle;
    if (alpha <= 0.01) continue;

    const [r, g, b] = HUE_RGB[p.hue];
    const drawX: number = p.x + px * (0.18 + p.size * 0.09);
    const drawY: number = p.y + py * (0.14 + p.size * 0.07);

    const haloR: number = p.size * 4.4;
    const halo: CanvasGradient = ctx.createRadialGradient(drawX, drawY, 0, drawX, drawY, haloR);
    halo.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.78).toFixed(3)})`);
    halo.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.22).toFixed(3)})`);
    halo.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(drawX, drawY, haloR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(255, 244, 224, ${(alpha * 0.85).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(drawX, drawY, Math.max(0.7, p.size * 0.52), 0, Math.PI * 2);
    ctx.fill();
  }
}

export function mountStormCanvas(canvas: HTMLCanvasElement, host: HTMLElement): () => void {
  const ctx: CanvasRenderingContext2D | null = canvas.getContext('2d');
  if (ctx === null) return (): void => undefined;

  const reducedMotion: boolean = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let width: number = Math.max(1, host.clientWidth);
  let height: number = Math.max(1, host.clientHeight);
  let baseCount: number = width <= STORM_CANVAS.mobileBreakpoint ? STORM_CANVAS.mobileCount : STORM_CANVAS.desktopCount;
  const field: EmberField = createEmberField(width, height, baseCount);

  const resize = (): void => {
    const nextW: number = Math.max(1, host.clientWidth);
    const nextH: number = Math.max(1, host.clientHeight);
    const rawDpr: number = window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
    const dpr: number = Math.min(rawDpr, STORM_CANVAS.maxDpr);
    width = nextW;
    height = nextH;
    field.width = width;
    field.height = height;
    baseCount = width <= STORM_CANVAS.mobileBreakpoint ? STORM_CANVAS.mobileCount : STORM_CANVAS.desktopCount;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (reducedMotion) drawFrame(ctx, field);
  };

  resize();
  drawFrame(ctx, field);
  if (reducedMotion) {
    const ro: ResizeObserver = new ResizeObserver(resize);
    ro.observe(host);
    return (): void => ro.disconnect();
  }

  let onScreen: boolean = true;
  let rafId: number = 0;
  let lastTime: number = 0;
  let lastSeedAt: number = 0;

  const tick = (now: number): void => {
    rafId = 0;
    if (!onScreen || document.hidden) return;
    const dt: number = lastTime > 0 ? (now - lastTime) / 1000 : 1 / 60;
    lastTime = now;
    stepEmberField(field, dt, baseCount);
    drawFrame(ctx, field);
    rafId = window.requestAnimationFrame(tick);
  };

  const sync = (): void => {
    if (onScreen && !document.hidden) {
      if (rafId === 0) {
        lastTime = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    } else if (rafId !== 0) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const onPointerMove = (event: PointerEvent): void => {
    const rect: DOMRect = host.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx: number = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const ny: number = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    field.targetPointerX = nx;
    field.targetPointerY = ny;
    field.pointerActive = true;
    const now: number = performance.now();
    if (now - lastSeedAt >= STORM_CANVAS.pointerTrailCooldownMs) {
      lastSeedAt = now;
      seedPointerEmbers(field, nx, ny);
    }
  };

  const onPointerLeave = (): void => {
    field.pointerActive = false;
    field.targetPointerX = 0.66;
    field.targetPointerY = 0.48;
  };

  const ro: ResizeObserver = new ResizeObserver(resize);
  ro.observe(host);

  const io: IntersectionObserver = new IntersectionObserver((entries: IntersectionObserverEntry[]): void => {
    onScreen = entries.some((entry: IntersectionObserverEntry): boolean => entry.isIntersecting);
    sync();
  });
  io.observe(host);

  document.addEventListener('visibilitychange', sync);
  host.addEventListener('pointerdown', onPointerMove, { passive: true });
  host.addEventListener('pointermove', onPointerMove, { passive: true });
  host.addEventListener('pointerleave', onPointerLeave, { passive: true });
  sync();

  return (): void => {
    if (rafId !== 0) window.cancelAnimationFrame(rafId);
    ro.disconnect();
    io.disconnect();
    document.removeEventListener('visibilitychange', sync);
    host.removeEventListener('pointerdown', onPointerMove);
    host.removeEventListener('pointermove', onPointerMove);
    host.removeEventListener('pointerleave', onPointerLeave);
  };
}
