const test = require('node:test'),
  assert = require('node:assert/strict');
const { Physics, Experiment, edit, q, spring } = require('./test-env.cjs');
const strip = (a, b, strength) =>
  Array(300)
    .fill(null)
    .fill({ id: 20, strength }, a * 10, b * 10);
const rebound = { ...q, n: 2, span: 24, v: 6 };
const run = (level, world, t = 10) => {
  const s = Physics.create(level, world);
  while (!s.done && s.t < t) s.step();
  return s;
};
const near = (a, b, tol = 0.004) => assert(Math.abs(a - b) < tol, a + ' != ' + b);
test('the floor applies Coulomb friction to the tangential velocity and restitution to the normal velocity', () => {
  for (const mu of [0, 0.1, 0.25, 0.85])
    for (const e of [0.4, 0.7, 1]) {
      const s = run(rebound, { groundGrip: strip(5, 7, mu), pads: strip(5, 7, e) });
      const vx = Math.max(0, 6 - mu * 10 * (1 + e));
      assert.equal(s.hits.length, 2);
      near(s.vx, vx);
      near(s.value, 6 + 2 * e * vx);
      near(s.hits[1].t - s.hits[0].t, 2 * e);
      assert.equal(s.firstFloorGrip, mu > 0);
    }
});
test('floor grip affects a rebound but cannot move an already measured first landing', () => {
  const s = run(q, { groundGrip: strip(7, 9, 1) });
  assert.equal(s.firstFloorGrip, true);
  near(s.value, 8);
  const miss = run(rebound, { groundGrip: strip(9, 11, 0.3) });
  near(miss.value, 18);
  assert.equal(miss.firstFloorGrip, false);
});
test('side-wall grip slows vertical motion while preserving the normal rebound speed', () => {
  const launch = { ...q, free: true, v: 5, g: 0, angle: 216.87, spawn: { x: 2, y: 3 } };
  const smooth = run(launch, { wallGrip: strip(3, 5, 0.3) }, 0.6);
  const rough = run(launch, { wallGrip: strip(0, 4, 0.3) }, 0.6);
  near(rough.vx, 4);
  near(smooth.vy, -3);
  near(rough.vy, -0.6);
  assert(rough.roughUsed && !smooth.roughUsed);
});
test('friction on the moving spring plate changes tangential speed without locking the joint', () => {
  const smooth = run(q, { springs: [spring] }, 1.8),
    rough = run(q, { springs: [{ ...spring, mu: 0.3 }] }, 1.8);
  assert(rough.roughUsed && rough.vx < 3);
  near(rough.vy, smooth.vy);
  near(rough.springPeak, smooth.springPeak, 0.00001);
});
test('removing the ground strip before a bounce is reversible and retiming is deterministic', () => {
  const r = new Experiment(rebound);
  r.world.groundGrip = strip(5, 7, 0.1);
  r.start();
  r.seek(4000);
  near(r.sim.value, 14);
  r.seek(720);
  edit(r, (w) => w.groundGrip.fill(null));
  r.seek(4000);
  near(r.sim.value, 18);
  r.restore(true);
  r.seek(4000);
  near(r.sim.value, 14);
  r.restore(false);
  r.seek(4000);
  near(r.sim.value, 18);
});
