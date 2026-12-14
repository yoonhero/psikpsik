const test = require('node:test'),
  assert = require('node:assert/strict');
const { Experiment, Physics, q, spring, ramp, edit } = require('./test-env.cjs');
const free = { free: true, spawn: { x: 1, y: 3 }, h: 4, m: 1, g: 0, groundE: 1, v: 4, span: 16, angle: 30 };
const near = (n, x, e = 0.004) => assert(Math.abs(n - x) < e, n + ' != ' + x);
test('launch parameters are physical and reversible', () => {
  const r = new Experiment({ ...free });
  edit(r, () => {
    r.level.spawn = { x: 4.4, y: 7.2 };
    r.level.g = 2;
    r.level.m = 3;
  });
  r.restore(true);
  assert.deepEqual(r.ball, free.spawn);
  assert.equal(r.level.g, 0);
  r.restore(false);
  near(r.ball.y, 7.2);
  r.start();
  r.seek(480);
  near(r.sim.vx, 2 * Math.sqrt(3));
  near(r.sim.vy, 0);
  near(r.sim.y, 8.2);
});
test('gravity off is a uniform velocity motion', () => {
  const r = new Experiment(free);
  r.start();
  r.seek(480);
  near(r.sim.x, 1 + 2 * Math.sqrt(3));
  near(r.sim.y, 5);
  near(r.sim.vy, 2);
});
test('free runs continue through ground contact and can be scrubbed to any previous pose', () => {
  const r = new Experiment({ ...free, spawn: { x: 3, y: 5 }, v: 0, g: 10 });
  r.start();
  r.seek(1920);
  assert.equal(r.sim.hits.length, 2);
  near(r.sim.hits[0].t, 1);
  near(r.sim.hits[1].t, 3);
  r.seek(540);
  assert.equal(r.sim.hits.length, 1);
  r.seek(99999);
  assert.equal(r.sim.t, 15);
});
test('inking the floor and changing the lab restitution both affect rebounds', () => {
  const r = new Experiment({ ...free, spawn: { x: 3, y: 5 }, v: 0, g: 10, groundE: 0.5 });
  r.start();
  r.seek(720);
  near(r.sim.y, 1.25);
  r.seek(300);
  edit(r, (w) => (w.pads[30] = { strength: 0.9 }));
  r.seek(720);
  near(r.sim.y, 3.25);
});
test('placement checks reject the step and a plate but allow tangency', () => {
  const r = new Experiment({ ...free });
  r.world.springs.push(spring);
  for (const [x, y, ok] of [
    [-3, 3, false],
    [-3, 4, true],
    [0.1, 1, false],
    [0.43, 1, true],
    [7, 2, true],
    [7, 1.9, false],
    [3, 0, true],
  ]) {
    r.level.spawn = { x, y };
    assert.equal(Physics.canStart(r.level, r.world), ok);
  }
});
