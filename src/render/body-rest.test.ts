import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BODY_REST, bodyGone, restBody, sinkDepth, sinkProgress, stepBodies } from './body-rest.ts';
import type { RestingBody } from './body-rest.ts';

void test('a body lies still on the ground for its rest', (): void => {
  const body: RestingBody = restBody(1);
  stepBodies([body], BODY_REST.restSeconds - 0.01);
  assert.equal(sinkProgress(body), 0);
  assert.equal(sinkDepth(body, 2), 0);
  assert.equal(bodyGone(body), false);
});

void test('after its rest a body sinks out of sight, easing in, and is then gone', (): void => {
  const body: RestingBody = restBody(1);
  stepBodies([body], BODY_REST.restSeconds + BODY_REST.sinkSeconds / 2);
  const halfway: number = sinkDepth(body, 2);
  assert.ok(halfway > 0 && halfway < BODY_REST.sinkDepth / 2, `halfway at ${halfway}`);
  assert.equal(bodyGone(body), false);
  stepBodies([body], BODY_REST.sinkSeconds / 2 + 0.01);
  assert.equal(bodyGone(body), true);
  assert.equal(sinkDepth(body, 2), BODY_REST.sinkDepth);
});

void test('a tall body sinks deeper so none of it is left above the floor', (): void => {
  const body: RestingBody = restBody(1);
  stepBodies([body], BODY_REST.restSeconds + BODY_REST.sinkSeconds);
  assert.ok(sinkDepth(body, 6) > sinkDepth(body, 2));
});

void test('past the cap the oldest bodies start sinking at once and the newest keep lying', (): void => {
  const bodies: RestingBody[] = [];
  for (let id: number = 0; id < 5; id += 1) {
    bodies.push(restBody(id));
    stepBodies(bodies, 1, 3);
  }
  const sinking: number[] = bodies.filter((body: RestingBody): boolean => body.sinkAt < BODY_REST.restSeconds).map((body: RestingBody): number => body.id);
  assert.deepEqual(sinking, [0, 1]);
  stepBodies(bodies, BODY_REST.sinkSeconds + 0.01, 3);
  assert.deepEqual(bodies.filter(bodyGone).map((body: RestingBody): number => body.id), [0, 1]);
});
