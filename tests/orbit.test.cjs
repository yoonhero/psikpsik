const test = require('node:test');
const assert = require('node:assert/strict');
const { Physics: P, Experiment, Assembly: A, Orbit: O } = require('./test-env.cjs');
const close = (actual, expected, eps = 0.004) =>
  assert(Math.abs(actual - expected) < eps, actual + ' ≠ ' + expected);
const sheet = (speed, angle, options = {}) =>
  A.paper({ balls: [A.ball('A', -6, 4, 1, speed, angle)], ...options });
function simulate(l) {
  const s = P.create(l, {});
  for (let t = 0; !s.done && t < 65000; t++) s.step();
  assert(s.done);
  return s;
}
test('escape speed is local, and angular momentum distinguishes radial and circular launches', () => {
  const s = { cx: 0, cy: 0, mu: 256000 };
  const tangent = O.conic(s, { x: 0, y: 160, vx: 40, vy: 0 });
  close(tangent.peri, 160);
  close(tangent.apo, 160);
  close(tangent.escape, 40 * Math.SQRT2);
  const radial = O.conic(s, { x: 0, y: 160, vx: 0, vy: 40 });
  close(radial.peri, 0);
  close(radial.apo, 320);
  const escape = O.conic(s, { x: 0, y: 320, vx: 41, vy: 0 });
  close(escape.escape, 40);
  assert(escape.energy > 0);
  assert.equal(escape.apo, Infinity);
});
test('the same speed gives orbit or return, and the original table can catch a falling ball', () => {
  const orbit = simulate(sheet(44, 0)),
    back = simulate(sheet(44, 30)),
    table = simulate(sheet(41, 90));
  assert.equal(orbit.sky.result, 'orbit');
  close(Math.abs(orbit.sky.sweep), Math.PI * 2, 0.001);
  assert(orbit.t > 40 && orbit.t < 41);
  assert.equal(orbit.hits.length, 0);
  assert.equal(back.sky.result, 'return');
  close(Math.hypot(back.x - back.sky.cx, back.y - back.sky.cy), O.earth + P.radius, 1e-6);
  assert.equal(table.sky.result, 'return');
  assert(table.sky.landed);
  close(table.y, 4, 0.006);
});
test('lunar arrival requires contact with the moving disk, vertical near miss can escape', () => {
  const hit = simulate(sheet(50, 90)),
    miss = simulate(sheet(58, 90));
  const m = O.moon(hit.sky, hit.t);
  assert.equal(hit.sky.result, 'moon');
  close(Math.hypot(hit.x - m.x, hit.y - m.y), O.lunar + P.radius, 1e-6);
  assert.notEqual(m.x, O.moon(hit.sky, 0).x);
  assert.equal(miss.sky.result, 'escape');
  assert(miss.sky.closest > O.lunar + P.radius && miss.sky.closest < 2 * O.lunar);
  assert(O.conic(miss.sky, miss).energy > 0);
  assert(miss.vx > 0.05);
});
test('a kick in orbit changes the conic and can be removed or replayed at the same instant', () => {
  const r = new Experiment(sheet(44, 0));
  r.start();
  r.seek(2 * 480);
  const before = structuredClone(r.ball),
    { vx, vy } = before;
  const d = Math.hypot(vx, vy);
  r.addKick((-vx * 11) / d, (-vy * 11) / d);
  r.seek(480 * 62);
  assert.equal(r.ball.sky.result, 'return');
  const fallen = structuredClone(r.ball);
  const t = r.removeKick();
  r.seek(t);
  r.seek(480 * 62);
  assert.equal(r.ball.sky.result, 'orbit');
  r.restore(true);
  assert.deepEqual(r.ball, fallen);
  r.seek(2 * 480);
  assert.deepEqual(r.ball, before);
});
test('a high altitude alone unlocks nothing, flat calculation keeps the original range', () => {
  const r = new Experiment(sheet(10, 0, { flat: true }));
  r.level.balls[0].m = 0.2;
  r.addKick(0, 12);
  r.start();
  r.seek(6 * 480);
  assert(!r.ball.sky);
  close(r.ball.y, 184, 0.02);
  r.seek(13 * 480);
  assert.equal(r.ball.hits.length, 1);
  const h = simulate(sheet(200, 0, { flat: true }));
  assert(!h.sky);
  const high = simulate(sheet(0, 0, { balls: [A.ball('A', 0, 1200)] }));
  assert(!high.sky);
});
test('an extreme acceleration and an excessive initial speed both blot the paper', () => {
  const slam = simulate(sheet(200, 0));
  assert.equal(slam.sky.result, 'ink');
  close(slam.t, O.collapseTime);
  const r = new Experiment(sheet(0, 0));
  r.level.balls[0].m = 0.1;
  r.addKick(0, 10);
  r.start();
  r.seek(1100);
  assert(r.ball.sky.ink && !r.ball.done);
  r.seek(480 * O.collapseTime);
  assert.equal(r.ball.sky.result, 'ink');
  r.seek(0);
  assert(!r.ball.sky);
  r.seek(r.removeKick());
  r.seek(2000);
  assert(!r.ball.sky);
});
test('a second ball can leave the page while the first remains on the desk', () => {
  const l = sheet(0, 0);
  const b = A.addBall(l, 80, 4);
  b.v = 44;
  b.angle = 0;
  const s = simulate(l);
  assert.equal(s.sky.id, 'B');
  assert.equal(s.sky.result, 'orbit');
  close(s.x, -6);
  close(s.y, 4);
});
test('the satellite can collide with a stationary lab mass on its way back', () => {
  const l = sheet(0, 0);
  const b = A.addBall(l, 5, 4);
  b.v = 44;
  const s = simulate(l);
  assert.equal(s.sky.id, 'B');
  assert(s.pairHits > 0);
  assert(s.x > 0);
});
