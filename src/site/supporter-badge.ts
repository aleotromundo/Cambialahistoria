import type { SupporterTier } from '../backend/api.ts';

const SVG_NS = 'http://www.w3.org/2000/svg' as const;

export function supporterTierLabel(tier: SupporterTier): string {
  if (tier === 'warden') return 'Warden Patron';
  if (tier === 'stormkeeper') return 'Stormkeeper';
  return 'Wayfarer';
}

export function createSupporterBadge(tier: SupporterTier): HTMLSpanElement {
  const badge: HTMLSpanElement = document.createElement('span');
  badge.className = `supporter-badge tier-${tier}`;
  const icon: SVGSVGElement = document.createElementNS(SVG_NS, 'svg');
  icon.setAttribute('viewBox', '0 0 16 16');
  icon.setAttribute('width', '12');
  icon.setAttribute('height', '12');
  icon.setAttribute('aria-hidden', 'true');
  const path: SVGPathElement = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('d', 'M8 1.5l1.9 4.1 4.5.5-3.3 3.1.9 4.4L8 11.4 4 13.6l.9-4.4L1.6 6.1l4.5-.5L8 1.5z');
  icon.append(path);
  const label: HTMLSpanElement = document.createElement('span');
  label.textContent = supporterTierLabel(tier);
  badge.append(icon, label);
  return badge;
}
