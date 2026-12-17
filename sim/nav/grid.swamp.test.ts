import assert from 'node:assert/strict';
import { test } from 'node:test';
import { must } from '../../test/support.ts';
import { loadContent } from '../content/content.ts';
import type { Content, ZoneDef } from '../content/types.ts';
import { buildNavGrid, isWalkable } from './grid.ts';
import type { NavGrid } from './grid.ts';

const content: Content = loadContent();

void test('the Sluice Yard swamp between its paths can be waded across', (): void => {
  const zone: ZoneDef = must(content.zones.get('sluice_yard'), 'sluice_yard');
  const grid: NavGrid = buildNavGrid(zone, content.props, content.surfaces, content.player.radius);
  let swamp: number = 0;
  let waded: number = 0;
  zone.tiles.forEach((row: string, rowIndex: number): void => {
    for (let column: number = 0; column < row.length; column += 1) {
      if (zone.floors[row.charAt(column)] !== 'poison_swamp') continue;
      swamp += 1;
      if (isWalkable(grid, (column + 0.5) * zone.cellSize, (rowIndex + 0.5) * zone.cellSize)) waded += 1;
    }
  });
  assert.ok(swamp > 150, `${swamp} swamp tiles`);
  assert.ok(waded / swamp > 0.9, `${waded} of ${swamp} swamp tiles walkable`);
});
