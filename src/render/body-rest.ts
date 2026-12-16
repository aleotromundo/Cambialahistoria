export const BODY_REST = {
  restSeconds: 22,
  sinkSeconds: 2.4,
  sinkDepth: 1.1,
  most: 16,
} as const;

export interface RestingBody {
  readonly id: number;
  age: number;
  sinkAt: number;
}

export function restBody(id: number): RestingBody {
  return { id, age: 0, sinkAt: BODY_REST.restSeconds };
}

export function sinkProgress(body: RestingBody): number {
  return Math.min(1, Math.max(0, (body.age - body.sinkAt) / BODY_REST.sinkSeconds));
}

export function sinkDepth(body: RestingBody, height: number): number {
  const progress: number = sinkProgress(body);
  return progress * progress * BODY_REST.sinkDepth * Math.max(1, height / 2);
}

export function bodyGone(body: RestingBody): boolean {
  return sinkProgress(body) >= 1;
}

export function stepBodies(bodies: readonly RestingBody[], dt: number, most: number = BODY_REST.most): void {
  for (const body of bodies) body.age += dt;
  const lying: RestingBody[] = bodies.filter((body: RestingBody): boolean => body.age < body.sinkAt);
  const over: number = lying.length - most;
  if (over <= 0) return;
  const oldest: RestingBody[] = lying.toSorted((a: RestingBody, b: RestingBody): number => b.age - a.age).slice(0, over);
  for (const body of oldest) body.sinkAt = body.age;
}
