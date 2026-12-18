import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector2, Vector3 } from 'three';
import { CAMERA_ACCENT } from './camera-accent.ts';
import type { IsoCamera } from './iso-camera.ts';
import { CAMERA, createIsoCamera } from './iso-camera.ts';
import { VOLLEY } from './volley-kick.ts';

const VIEWPORT = { width: 1280, height: 720 } as const;

void test('heavy hits pull the camera back smoothly with no Z roll and keep ground picking aligned with projection', (): void => {
  const view: PerspectiveCamera = new PerspectiveCamera();
  const baseView: PerspectiveCamera = new PerspectiveCamera();
  const camera: IsoCamera = createIsoCamera(view, VIEWPORT, (): boolean => false);
  const still: IsoCamera = createIsoCamera(baseView, VIEWPORT, (): boolean => false);
  camera.snap(0, 0);
  still.snap(0, 0);

  camera.punch(1, 0, VOLLEY.ceiling);
  camera.update(CAMERA_ACCENT.hitRise, 0, 0);
  still.update(CAMERA_ACCENT.hitRise, 0, 0);

  const expectedShift: number = CAMERA_ACCENT.hitShift;
  const distWithAccent: number = view.position.distanceTo(new Vector3(expectedShift, CAMERA.lookHeight, 0));
  const distStill: number = baseView.position.distanceTo(new Vector3(0, CAMERA.lookHeight, 0));
  assert.ok(Math.abs(distWithAccent / distStill - (1 + CAMERA_ACCENT.hitPullback)) < 1e-6);

  const screen: Vector2 = new Vector2();
  assert.equal(camera.project(2.5, 0, -1.5, screen), true);
  const ndc: Vector2 = new Vector2((screen.x / VIEWPORT.width) * 2 - 1, -(screen.y / VIEWPORT.height) * 2 + 1);
  const picked: Vector3 | null = camera.groundPoint(ndc);
  assert.ok(picked !== null);
  assert.ok(Math.hypot(picked.x - 2.5, picked.z - -1.5) < 1e-4);

  camera.update(CAMERA_ACCENT.hitTotal, 0, 0);
  still.update(CAMERA_ACCENT.hitTotal, 0, 0);
  assert.ok(view.position.distanceTo(baseView.position) < 1e-6);
});

void test('local level-up eases in by 3.2% and returns to the selected zoom', (): void => {
  const view: PerspectiveCamera = new PerspectiveCamera();
  const baseView: PerspectiveCamera = new PerspectiveCamera();
  const camera: IsoCamera = createIsoCamera(view, VIEWPORT, (): boolean => false);
  const still: IsoCamera = createIsoCamera(baseView, VIEWPORT, (): boolean => false);
  camera.holdDistance(20);
  still.holdDistance(20);
  camera.snap(4, -3);
  still.snap(4, -3);

  camera.levelUp();
  camera.update(CAMERA_ACCENT.levelRise, 4, -3);
  still.update(CAMERA_ACCENT.levelRise, 4, -3);

  const lookTarget: Vector3 = new Vector3(4, CAMERA.lookHeight + CAMERA_ACCENT.levelLift, -3);
  const distPush: number = view.position.distanceTo(lookTarget);
  const distBase: number = baseView.position.distanceTo(new Vector3(4, CAMERA.lookHeight, -3));
  assert.ok(Math.abs(distPush / distBase - (1 - CAMERA_ACCENT.levelPushIn)) < 1e-6);

  camera.update(CAMERA_ACCENT.levelTotal, 4, -3);
  still.update(CAMERA_ACCENT.levelTotal, 4, -3);
  assert.ok(view.position.distanceTo(baseView.position) < 1e-6);
});

void test('Reduced Motion disables both heavy-hit and level-up camera accents', (): void => {
  let reduced: boolean = true;
  const view: PerspectiveCamera = new PerspectiveCamera();
  const baseView: PerspectiveCamera = new PerspectiveCamera();
  const camera: IsoCamera = createIsoCamera(view, VIEWPORT, (): boolean => reduced);
  const still: IsoCamera = createIsoCamera(baseView, VIEWPORT, (): boolean => false);
  camera.snap(0, 0);
  still.snap(0, 0);

  camera.punch(1, 0, VOLLEY.ceiling);
  camera.addTrauma(1);
  camera.levelUp();
  camera.update(CAMERA_ACCENT.hitRise, 0, 0);
  still.update(CAMERA_ACCENT.hitRise, 0, 0);
  assert.ok(view.position.distanceTo(baseView.position) < 1e-9);

  reduced = false;
  camera.levelUp();
  camera.update(CAMERA_ACCENT.levelRise, 0, 0);
  still.update(CAMERA_ACCENT.levelRise, 0, 0);
  assert.ok(view.position.distanceTo(baseView.position) > 0.1);

  reduced = true;
  camera.update(1 / 60, 0, 0);
  still.update(1 / 60, 0, 0);
  assert.ok(view.position.distanceTo(baseView.position) < 1e-9);
});
