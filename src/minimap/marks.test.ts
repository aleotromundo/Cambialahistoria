import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import { worldIn } from '../../test/support.ts';
import { createWorld } from '../../sim/world/create.ts';
import type { World } from '../../sim/world/types.ts';
import type { LabelSize, LabelSpot, MarkOptions, MarkSurface } from './marks.ts';
import { activatedReturnPortal, drawMarks, labelSpot, MARKS, placeShown } from './marks.ts';
import type { MapMatrix } from './projection.ts';

const CORNER: MarkOptions = { width: 200, height: 160, unit: 1, edgeArrows: true, labels: false };
const PHONE_MAP: MarkOptions = { ...CORNER, edgeArrows: false, labels: true };

interface RecordedDraw {
  readonly fills: string[];
  readonly labels: string[];
  readonly context: MarkSurface;
}

function recordCanvas(): RecordedDraw {
  const fills: string[] = [];
  const labels: string[] = [];
  let currentFill: string | CanvasGradient | CanvasPattern = '';
  const context: MarkSurface = {
    get fillStyle(): string | CanvasGradient | CanvasPattern {
      return currentFill;
    },
    set fillStyle(value: string | CanvasGradient | CanvasPattern) {
      currentFill = value;
    },
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'round',
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save: (): void => {},
    restore: (): void => {},
    beginPath: (): void => {},
    closePath: (): void => {},
    moveTo: (): void => {},
    lineTo: (): void => {},
    arc: (): void => {},
    ellipse: (): void => {},
    rect: (): void => {},
    translate: (): void => {},
    rotate: (): void => {},
    stroke: (): void => {},
    fill: (): void => {
      if (typeof currentFill === 'string') fills.push(currentFill);
    },
    measureText: (text: string): { readonly width: number } => ({ width: text.length * 6 }),
    strokeText: (): void => {},
    fillText: (text: string): void => {
      labels.push(text);
    },
  };
  return { fills, labels, context };
}

void test('a labelled place counts as in view only when its whole marker is on the canvas, so one at the edge gets an arrow instead of a clipped label', (): void => {
  assert.equal(placeShown({ x: -4, y: 80 }, CORNER, 8), true);
  assert.equal(placeShown({ x: -4, y: 80 }, PHONE_MAP, 8), false);
  assert.equal(placeShown({ x: 196, y: 80 }, PHONE_MAP, 8), false);
  assert.equal(placeShown({ x: 100, y: 155 }, PHONE_MAP, 8), false);
  assert.equal(placeShown({ x: 100, y: 80 }, PHONE_MAP, 8), true);
});

void test('a place label slides and flips to stay whole on the canvas while its marker stays where the place is', (): void => {
  const size: LabelSize = { width: 120, height: 12, offset: 6 };
  const middle: LabelSpot = labelSpot({ x: 100, y: 60 }, size, 'below', PHONE_MAP);
  assert.deepEqual(middle, { x: 100, y: 66, side: 'below' });
  const nearLeft: LabelSpot = labelSpot({ x: 20, y: 60 }, size, 'below', PHONE_MAP);
  assert.equal(nearLeft.x - size.width / 2, 0);
  const nearRight: LabelSpot = labelSpot({ x: 190, y: 60 }, size, 'below', PHONE_MAP);
  assert.equal(nearRight.x + size.width / 2, PHONE_MAP.width);
  assert.deepEqual(labelSpot({ x: 100, y: 150 }, size, 'below', PHONE_MAP), { x: 100, y: 144, side: 'above' });
  assert.deepEqual(labelSpot({ x: 100, y: 10 }, size, 'above', PHONE_MAP), { x: 100, y: 16, side: 'below' });
  assert.equal(labelSpot({ x: 100, y: 60 }, { ...size, width: 400 }, 'below', PHONE_MAP).x, PHONE_MAP.width / 2);
});

void test('the Malhut return portal is marked as soon as the five objects unlock it, even before its ground is explored', (): void => {
  const world = worldIn(loadContent(), 'portal_world', 1);
  const portal = world.zone.exits.find((exit): boolean => exit.to === 'hideout');
  assert.ok(portal);
  assert.equal(activatedReturnPortal(world, portal), false);
  Object.assign(world.player.flags, {
    portal_crown_found: 'yes',
    portal_groundbreaker_found: 'yes',
    portal_rainmaker_found: 'yes',
    portal_quietshot_found: 'yes',
    portal_mist_treader_found: 'yes',
  });
  assert.equal(activatedReturnPortal(world, portal), true);
});

void test('party teammates render through unexplored fog with alive/down colours, labels, and off-map edge arrows while visitors stay fog-gated', (): void => {
  const world: World = createWorld(loadContent(), { seed: 3, save: null });
  world.player.explored[world.zone.id]?.fill(0);
  const matrix: MapMatrix = { a: 1, b: 0, c: 0, d: 1, e: 100, f: 80 };

  const inside: RecordedDraw = recordCanvas();
  drawMarks(inside.context, matrix, world, {
    ...CORNER,
    labels: true,
    characters: [
      { name: 'Visitor', x: 5, z: 5 },
      { name: 'Ash', x: 10, z: 10, party: true, alive: true },
      { name: 'Wren', x: -10, z: 10, party: true, alive: false },
    ],
  });
  assert.ok(!inside.fills.includes(MARKS.npcColour));
  assert.ok(inside.fills.includes(MARKS.partyColour));
  assert.ok(inside.fills.includes(MARKS.partyDownColour));
  assert.ok(inside.labels.includes('Ash'));
  assert.ok(inside.labels.includes('Wren'));

  const offscreen: RecordedDraw = recordCanvas();
  drawMarks(offscreen.context, matrix, world, {
    ...CORNER,
    edgeArrows: true,
    characters: [{ name: 'Ash', x: 500, z: 500, party: true, alive: true }],
  });
  assert.ok(offscreen.fills.includes(MARKS.partyColour));

  const offscreenNoArrows: RecordedDraw = recordCanvas();
  drawMarks(offscreenNoArrows.context, matrix, world, {
    ...CORNER,
    edgeArrows: false,
    characters: [{ name: 'Ash', x: 500, z: 500, party: true, alive: true }],
  });
  assert.ok(!offscreenNoArrows.fills.includes(MARKS.partyColour));
});
