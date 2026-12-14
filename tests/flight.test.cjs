const test = require('node:test');
const assert = require('node:assert/strict');
const { Physics, Experiment, q } = require('./test-env.cjs');
const lab = { ...q, free: true, spawn: { x: -6, y: 4 }, h: 4, span: 16, v: 10, m: 0.2, g: 10, groundE: 0.8 };
const near = (actual, expected, tolerance = 0.004) =>
  assert(Math.abs(actual - expected) < tolerance, actual + ' != ' + expected);
const seconds = (time) => time / Physics.dt;
test('a single legal upward kick reaches apogee, lands and keeps rebounding past 15 seconds', () => {
  const r = new Experiment(lab);
  assert(r.addKick(0, 12));
  r.start();
  r.seek(seconds(6));
  near(r.ball.high, 184, 0.011);
  near(r.ball.vy, 0);
  assert(r.ball.inFlight);
  const peak = structuredClone(r.ball);
  r.seek(seconds(18));
  const end = structuredClone(r.ball);
  assert(!end.done && end.kickUsed);
  assert.equal(end.hits.length, 1);
  const t = (60 + Math.sqrt(3680)) / 10;
  near(end.hits[0].t, t);
  near(end.hits[0].x, -6 + 10 * t);
  r.seek(seconds(0.05));
  assert(!r.ball.inFlight);
  r.seek(seconds(6));
  assert.deepEqual(r.ball, peak);
  r.seek(seconds(18));
  assert.deepEqual(r.ball, end);
  assert.equal(r.visibleTrace.length, 420);
});
test('a long kick can be removed after landing and restored at the same playhead', () => {
  const r = new Experiment(lab);
  r.addKick(0, 12);
  r.start();
  r.seek(seconds(13));
  const flown = structuredClone(r.ball);
  r.seek(r.removeKick());
  assert.equal(r.tick, seconds(13));
  assert(!r.ball.kickUsed);
  near(r.ball.high, 4);
  assert(r.ball.hits.length > 1);
  r.restore(true);
  assert.deepEqual(r.ball, flown);
});
test('a westward arrival has a signed position and a positive horizontal distance from O', () => {
  const r = new Experiment(q);
  r.addKick(-12, 0);
  r.start();
  r.seek(seconds(4));
  assert(r.ball.done && !r.ball.stopped);
  near(r.ball.hits[0].x, -12);
  near(r.ball.value, 12);
  assert.equal(Physics.grade(r.ball.value, 12, Physics.ideal(q)).winner, 'me');
});
test('the growing ground works past the first kilometre in both directions', () => {
  for (const sign of [1, -1]) {
    const r = new Experiment({
      ...lab,
      m: 1,
      v: 150,
      angle: sign === 1 ? 0 : 180,
      spawn: { x: 0, y: 500 },
      groundE: 0.5,
    });
    r.start();
    r.seek(seconds(11));
    assert.equal(r.ball.hits.length, 1);
    near(r.ball.hits[0].x, sign * 1500, 0.03);
    near(r.ball.hits[0].t, 10);
    near(r.ball.vy, 40, 0.01);
    near(r.ball.y, 45, 0.02);
  }
});
test('distant signed 10 cm cells apply both friction and bounce to the same impact', () => {
  for (const sign of [-1, 1]) {
    const r = new Experiment({
      ...lab,
      m: 1,
      v: 6,
      angle: sign === 1 ? 0 : 180,
      spawn: { x: sign * 500.05, y: 5 },
    });
    r.world.groundGrip[Math.floor(sign * 506.05 * 10)] = { id: 1, strength: 0.1 };
    r.world.pads[Math.floor(sign * 506.05 * 10)] = { id: 2, strength: 0.5 };
    r.start();
    r.seek(seconds(1.1));
    assert(r.ball.firstFloorGrip && r.ball.padUsed);
    near(r.ball.vx, sign * 4.5);
    near(r.ball.vy, 4);
  }
});
test('gravity-free motion can be redirected far outside the original paper', () => {
  const r = new Experiment({ ...lab, g: 0, v: 80 });
  r.start();
  r.seek(seconds(18));
  assert(!r.sim.done);
  near(r.sim.x, 1434);
  r.world.lines.push({ id: 1, x1: 1439, x2: 1439, y1: 2, y2: 6, e: 0.8 });
  r.change('lines');
  r.seek(seconds(19));
  assert.equal(r.sim.lineHits, 1);
  near(r.sim.vx, -64);
  const after = structuredClone(r.sim);
  r.seek(seconds(17));
  assert.equal(r.world.lines.length, 0);
  r.seek(seconds(19));
  assert.equal(r.world.lines.length, 1);
  assert.deepEqual(r.sim, after);
});
test('a stationary ball high above the paper still ends after the observation interval', () => {
  const r = new Experiment({ ...lab, g: 0, v: 0, spawn: { x: 222, y: 77 } });
  r.start();
  r.seek(seconds(16));
  assert(r.ball.done);
  assert.equal(r.ball.stopped, 'timeout');
  near(r.ball.t, 15);
  assert.equal(r.ball.hits.length, 0);
});
