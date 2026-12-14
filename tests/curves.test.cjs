const test = require('node:test'),
  assert = require('node:assert/strict');
const { Experiment, Physics, edit, q } = require('./test-env.cjs');
const base = { ...q, free: true, spawn: { x: 6, y: 6 }, v: 0, g: 10, h: 3, groundE: 1, n: 2, span: 16 };
const half = { id: 1, x1: 2, y1: 5, x2: 10, y2: 5, e: 0.8, mu: 0, bend: -180 };
function start(o = half, params = {}) {
  const r = new Experiment({ ...base, ...params });
  r.world.lines = [{ ...o }];
  r.start();
  return r;
}
function near(x, y, epsilon = 0.001) {
  assert(Math.abs(x - y) < epsilon, x + ' != ' + y);
}
test('circular ramps keep both endpoints and lie on the intended circle within 0.5 mm', () => {
  for (const bend of [-180, -137, -45, -5, -1, 1, 28, 63, 90, 160, 180]) {
    const rail = { ...half, bend, x2: 23, y2: 19 };
    const v = Physics.rail(rail);
    assert.deepEqual(v[0], { x: 2, y: 5 });
    assert.deepEqual(v.at(-1), { x: 23, y: 19 });
    const a = (Math.PI * bend) / 360,
      dx = 21,
      dy = 14;
    const center = { x: 12.5 + dy / 2 / Math.tan(a), y: 12 - dx / 2 / Math.tan(a) };
    const radius = Math.abs(Math.hypot(dx, dy) / 2 / Math.sin(a));
    for (let i = 1; i < v.length; i++) {
      const p = v[i - 1],
        b = v[i];
      near(Math.hypot(b.x - center.x, b.y - center.y), radius, 1e-8);
      near(Math.hypot((p.x + b.x) / 2 - center.x, (p.y + b.y) / 2 - center.y), radius, 0.0005);
    }
  }
});
test('a centered drop strikes a single tangent and recovers the requested normal velocity', () => {
  const r = start();
  while (!r.sim.lineHits && !r.sim.done) r.step();
  const { vy, vx, t, lineHits } = r.sim;
  assert.equal(lineHits, 1);
  near(vx, 0, 1e-6);
  near(vy, 0.8 * Math.sqrt(20 * (6 - 1 - 0.57)), 0.03);
  near(t, Math.sqrt(0.2 * (6 - 1 - 0.57)), 0.003);
});
test('one continuous ride in a half-pipe is a single contact and loses no extra height to seams', () => {
  const r = start(half, { spawn: { x: 2.58, y: 5 } });
  let min = 10,
    max = 0,
    energy = 50;
  while (r.tick < 960) {
    r.step();
    const s = r.sim;
    min = Math.min(min, s.y);
    max = Math.max(max, Math.hypot(s.x - 6, s.y - 5));
    energy = 0.5 * (s.vx ** 2 + s.vy ** 2) + 10 * s.y;
    assert(energy <= 50.01);
  }
  assert.equal(r.sim.lineHits, 1);
  assert.equal(r.impacts.length, 1);
  assert(r.sim.x > 9.35);
  near(min, 1.57, 0.002);
  assert(max <= 3.431);
  assert(energy > 49.6);
});
test('both sides of a curved board reflect high-speed flight at the drawn surface', () => {
  const board = { ...half, y1: 7, y2: 7, e: 1 };
  for (const speed of [4, 40, 100, 300])
    for (const side of [-1, 1]) {
      const r = start(board, {
        g: 0,
        spawn: { x: 6, y: 3 + side * 2 },
        v: speed,
        angle: side > 0 ? 270 : 90,
      });
      while (!r.sim.lineHits && !r.sim.done) r.step();
      assert.equal(r.sim.lineHits, 1);
      assert((r.sim.y - 3) * side > 0.569);
      near(r.sim.vy, side * speed, 0.002);
      near(r.sim.vx, 0, 0.002);
    }
});
test('placing an arc checks its actual curve, including against a hinged plank', () => {
  const ball = (y) => Physics.overlaps(base, 'lines', half, { x: 6, y });
  assert(ball(1));
  assert(!ball(5));
  assert(!ball(1.58));
  const board = { id: 2, x1: 5, x2: 7, y1: 1, y2: 1, kind: 'rod', pivot: 0.5, mass: 1, e: 0.8, mu: 0 };
  assert(!Physics.clearance(base, [half, board], []));
  assert(Physics.clearance(base, [half, { ...board, y1: 5, y2: 5 }], []));
});
test('changing curvature at a past frame agrees with live edits and can be undone', () => {
  const play = (rewind) => {
    const r = start();
    if (rewind) r.seek(775);
    r.seek(130);
    edit(r, (w) => (w.lines[0].bend = -90));
    r.seek(685);
    return r;
  };
  const r = play(true);
  assert.deepEqual(r.sim, play(false).sim);
  const edited = r.sim.y;
  r.restore(true);
  r.seek(685);
  const old = start();
  old.seek(685);
  assert.deepEqual(old.sim, r.sim);
  assert.notEqual(r.sim.y, edited);
});
