const test = require('node:test'),
  assert = require('node:assert/strict');
const { Experiment, Physics, q, spring, edit } = require('./test-env.cjs');
const free = { ...q, free: true, spawn: { x: 4.5, y: 5 }, h: 4, v: 0, g: 10, groundE: 1, angle: 0 };
const seesaw = { id: 3, x1: 3, y1: 2, x2: 7, y2: 2, kind: 'rod', pivot: 0.5, mass: 1, e: 0.8, mu: 0 };
function bench(o = seesaw, params = {}, additional = {}) {
  const r = new Experiment({ ...free, ...params });
  r.world.lines = [{ ...o }];
  Object.assign(r.world, additional);
  r.start();
  return r;
}
function near(a, b, t = 0.004) {
  assert(Math.abs(a - b) < t, a + ' != ' + b);
}
const pose = (r, i = 0) => Physics.pose(r.world.lines[i], r.sim);
test('a center hit is symmetric and recovers the prescribed normal speed', () => {
  const r = bench(seesaw, { spawn: { x: 5, y: 5 } });
  while (!r.sim.lineHits) r.step();
  near(r.sim.vy, Math.sqrt(2 * 10 * 2.43) * 0.8, 0.03);
  near(r.sim.rotors[3].speed, 0, 1e-4);
  assert.equal(r.sim.lineHits, 1);
});
test('a hinged impact respects point velocity, angular momentum and restitution', () => {
  for (const x of [3.25, 3.9, 4.5, 5.5, 6.1, 6.75]) {
    const r = bench(seesaw, { spawn: { x, y: 5 } });
    while (!r.sim.lineHits && !r.sim.done) r.step();
    const s = r.sim,
      d = x - 5,
      moment = (16 + 0.28 ** 2) / 12,
      incoming = Math.sqrt(2 * 10 * 2.43);
    const j = ((1 + seesaw.e) * incoming) / (1 + (d * d) / moment);
    assert.equal(s.lineHits, 1);
    near(s.vy, -incoming + j, 0.03);
    near(s.rotors[3].speed, (-d * j) / moment, 0.013);
    near(s.vy - s.rotors[3].speed * d, 0.8 * incoming, 0.03);
    assert(s.hingeUsed);
  }
});
test('an offset pivot swings with gravity and stops against the actual floor', () => {
  const r = bench({ ...seesaw, pivot: 0.2 }, { spawn: { x: 14, y: 5 } });
  for (let n = 0; n < 1000; n++) {
    r.step();
    const b = pose(r);
    near(b.x1 + 0.2 * (b.x2 - b.x1), 3.8, 0.002);
    near(b.y1 + 0.2 * (b.y2 - b.y1), 2, 0.002);
    assert(b.y2 >= -0.294);
  }
  near(pose(r).y2, -0.29);
});
test('the motor imparts velocity, supports midflight reversal, and coasts when disconnected', () => {
  const r = bench(
    seesaw,
    { g: 0, spawn: { x: 12, y: 5 } },
    { motors: [{ id: 4, target: 3, spin: 120, torque: 24, enabled: true }] },
  );
  r.seek(240);
  near(r.sim.rotors[3].speed, (2 * Math.PI) / 3);
  const turn = r.sim.rotors[3].turn;
  edit(r, (w) => (w.motors[0].spin = -90));
  r.seek(400);
  near(r.sim.rotors[3].speed, -Math.PI / 2);
  r.seek(480);
  assert(r.sim.rotors[3].turn < turn);
  const f = structuredClone(r.sim.rotors);
  r.seek(180);
  r.seek(480);
  assert.deepEqual(r.sim.rotors, f);
  edit(r, (w) => (w.motors[0].enabled = false));
  r.seek(600);
  assert(r.sim.rotors[3].speed < -0.9);
});
test('an off-axis gust exerts an actual torque', () => {
  const fan = { id: 45, x: 6.4, y: 0.1, angle: 90, power: 15, width: 1.4 };
  const r = bench(seesaw, { g: 0, spawn: { x: 12, y: 4 } }, { fans: [fan] });
  r.seek(110);
  assert(r.sim.rotors[3].turn > 0.1);
  assert(r.sim.windUsed);
  assert(Math.hypot(r.sim.vx, r.sim.vy) < 1e-8);
});
test('contact with a spring transmits motion between two mechanisms', () => {
  const r = bench(
    { ...seesaw, y1: 2.4, y2: 2.4 },
    { g: 0, spawn: { x: 14, y: 5 } },
    {
      springs: [{ ...spring, x: 7, k: 150 }],
      motors: [{ id: 4, target: 3, spin: -120, torque: 24, enabled: true }],
    },
  );
  assert(Physics.clearance(r.level, r.world.lines, r.world.springs));
  r.seek(570);
  assert(r.sim.springPeak > 0.01, 'peak ' + r.sim.springPeak);
  assert(r.sim.rotors[3].turn > -0.86);
});
test('board clearance includes tips, table and spring shaft', () => {
  const ok = (a, b = [], s = []) => Physics.clearance(free, [a, ...b], s);
  assert(ok(seesaw));
  assert(!ok({ ...seesaw, x1: -1 }));
  assert(!ok({ ...seesaw, y1: -0.4 }));
  assert(!ok({ ...seesaw, y1: 1, y2: 1 }, [], [spring]));
  assert(!ok(seesaw, [{ x1: 7.2, x2: 8, y1: 2, y2: 2 }]));
  assert(ok(seesaw, [{ x1: 7.5, x2: 8, y1: 2, y2: 2 }]));
});
test('rapid flight cannot skip an anchored paddle, including a grazing tip', () => {
  for (const speed of [30, 75, 160, 350]) {
    const r = bench({ ...seesaw, x1: 4, x2: 4, y1: 1, y2: 5 }, { v: speed, g: 0, spawn: { x: 1, y: 5.4 } });
    while (!r.sim.done && !r.sim.lineHits) r.step();
    assert(r.sim.lineHits > 0);
    assert(r.sim.x < 4.2);
  }
});
