import assert from 'node:assert/strict';
import { test } from 'node:test';
import { must } from '../../test/support.ts';
import { LIFE } from './life-data.ts';
import { placesFor } from './life-kinds.ts';
import type { LifeGroup, LifeKind } from './life-kinds.ts';
import { spawnGroup, stepCreature } from './life-motion.ts';
import type { Creature } from './life-motion.ts';

void test('Hideout crows cross in staggered bursts, glide between wingbeats and leave the scene', (): void => {
  const group: LifeGroup = must(placesFor(LIFE, 'hideout', 'zone')[0], 'flyby group');
  const kind: LifeKind = must(LIFE.kinds.get(group.kind), 'crow');
  const birds: Creature[] = spawnGroup(kind, group, 1, 1);
  const lead: Creature = must(birds[0], 'lead crow');
  const following: Creature = must(birds[1], 'following crow');
  const flight = must(lead.flyby, 'lead flight');
  const next = must(following.flyby, 'following flight');
  const end = must(group.flyby, 'route endpoint');
  assert.notDeepEqual(lead.home, following.home);
  assert.ok(Math.hypot(lead.home.x + flight.dx - end.x, lead.home.z + flight.dz - end.z) < 1e-9);
  assert.ok(Math.hypot(following.home.x + next.dx - end.x, following.home.z + next.dz - end.z) < 1e-9);
  const dt: number = 1 / 60;
  let spreadOut: boolean = false;
  let firstPass: boolean = false;
  let glided: boolean = false;
  let flapped: boolean = false;
  let rested: boolean = false;
  let reentered: boolean = false;
  for (let time: number = 0; time < 40; time += dt) {
    stepCreature(lead, { x: 15, z: 15 }, time, dt);
    stepCreature(following, { x: 15, z: 15 }, time, dt);
    if (flight.visible) {
      spreadOut ||= !next.visible;
      firstPass ||= lead.pos.x > 26;
      glided ||= lead.flap < 0.15;
      flapped ||= lead.flap > 0.75;
      reentered ||= rested && lead.pos.x < 0;
    } else if (firstPass) {
      rested = true;
    }
  }
  assert.ok(spreadOut && firstPass && glided && flapped && rested && reentered);
});
