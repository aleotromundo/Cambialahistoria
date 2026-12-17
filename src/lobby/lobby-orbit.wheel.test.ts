import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lobbyWheel } from './lobby-orbit.ts';

void test('a wheel over the stage zooms the hero and keeps the browser from scrolling or zooming the page', (): void => {
  assert.equal(lobbyWheel({ overStage: true, pageZoom: false, pageScrolls: false }), 'zoom');
});

void test('a pinch or ctrl wheel over the stage zooms the hero and never the page', (): void => {
  assert.equal(lobbyWheel({ overStage: true, pageZoom: true, pageScrolls: false }), 'zoom');
  assert.equal(lobbyWheel({ overStage: true, pageZoom: true, pageScrolls: true }), 'zoom');
});

void test('a pinch or ctrl wheel over the lobby panels is kept from zooming the page', (): void => {
  assert.equal(lobbyWheel({ overStage: false, pageZoom: true, pageScrolls: false }), 'block');
});

void test('a plain wheel over the lobby panels is left to scroll them', (): void => {
  assert.equal(lobbyWheel({ overStage: false, pageZoom: false, pageScrolls: false }), 'pass');
  assert.equal(lobbyWheel({ overStage: false, pageZoom: false, pageScrolls: true }), 'pass');
});

void test('on the stacked portrait layout a wheel over the stage still scrolls the lobby page as it zooms', (): void => {
  assert.equal(lobbyWheel({ overStage: true, pageZoom: false, pageScrolls: true }), 'zoomAndScroll');
});
