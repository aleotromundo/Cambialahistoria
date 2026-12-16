export const PIXEL_AVATAR_GRID: number = 7;

export const PIXEL_AVATAR_PALETTE: readonly string[] = [
  '#0c121b',
  '#7fd4ff',
  '#e8b866',
  '#38bdf8',
  '#c4b5fd',
];

export const GUEST_AVATAR_SEED: string = 'the-lost-storm-guest';

export function hashString(input: string): number {
  let hash: number = 2166136261;
  for (let index: number = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(initial: number): () => number {
  let seed: number = initial;
  return (): number => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let mixed: number = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function generatePixelAvatarGrid(seed: string): readonly number[] {
  const rng: () => number = mulberry32(hashString(seed));
  const cells: number[] = Array.from({ length: PIXEL_AVATAR_GRID * PIXEL_AVATAR_GRID }, (): number => 0);
  const half: number = Math.ceil(PIXEL_AVATAR_GRID / 2);
  const accents: number = PIXEL_AVATAR_PALETTE.length - 1;
  for (let y: number = 0; y < PIXEL_AVATAR_GRID; y += 1) {
    for (let x: number = 0; x < half; x += 1) {
      const roll: number = rng();
      const colorIndex: number = roll < 0.42 ? 0 : 1 + Math.floor(rng() * accents);
      cells[y * PIXEL_AVATAR_GRID + x] = colorIndex;
      cells[y * PIXEL_AVATAR_GRID + (PIXEL_AVATAR_GRID - 1 - x)] = colorIndex;
    }
  }
  return cells;
}

const SVG_NS = 'http://www.w3.org/2000/svg' as const;

export function createPixelAvatarSvg(seed: string, size: number, className: string = 'site-pixel-avatar'): SVGSVGElement {
  const svg: SVGSVGElement = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', className);
  const bg: SVGRectElement = document.createElementNS(SVG_NS, 'rect');
  bg.setAttribute('x', '0');
  bg.setAttribute('y', '0');
  bg.setAttribute('width', '100');
  bg.setAttribute('height', '100');
  bg.setAttribute('fill', PIXEL_AVATAR_PALETTE[0] ?? '#0c121b');
  svg.append(bg);
  const cells: readonly number[] = generatePixelAvatarGrid(seed);
  const cellSize: number = 100 / PIXEL_AVATAR_GRID;
  cells.forEach((colorIndex: number, index: number): void => {
    if (colorIndex === 0) return;
    const fill: string | undefined = PIXEL_AVATAR_PALETTE[colorIndex];
    if (fill === undefined) return;
    const rect: SVGRectElement = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', String((index % PIXEL_AVATAR_GRID) * cellSize));
    rect.setAttribute('y', String(Math.floor(index / PIXEL_AVATAR_GRID) * cellSize));
    rect.setAttribute('width', String(cellSize + 0.15));
    rect.setAttribute('height', String(cellSize + 0.15));
    rect.setAttribute('fill', fill);
    svg.append(rect);
  });
  return svg;
}
