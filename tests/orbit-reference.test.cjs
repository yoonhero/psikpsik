const test = require('node:test');
const assert = require('node:assert/strict');
const { Physics, Assembly } = require('./test-env.cjs');

// Independent solution of the two-body initial-value problem. Universal
// Kepler variables apply to ellipses, parabolas, hyperbolas and radial shots.
// No integration step or gravity helper is shared with the engine.
const mu = 3.986004418e14;
const rootMu = Math.sqrt(mu);
function stumpff(z) {
  if (Math.abs(z) < 1e-4) return [
    1/2 - z/24 + z*z/720 - z**3/40320,
    1/6 - z/120 + z*z/5040 - z**3/362880,
  ];
  const u = Math.sqrt(Math.abs(z));
  return z > 0
    ? [(1 - Math.cos(u)) / z, (u - Math.sin(u)) / (u * z)]
    : [(Math.cosh(u) - 1) / (-z), (Math.sinh(u) - u) / (-u * z)];
}
function kepler(r0, vx, vy, t) {
  const alpha = 2 / r0 - (vx * vx + vy * vy) / mu;
  let lo = 0, hi = 2 * rootMu * t / r0;
  for (let i = 0; i < 60; i++) {
    const x = 0.5 * (lo + hi);
    const [c, s] = stumpff(alpha * x * x);
    const dt = (r0 * vy / rootMu * x * x * c + (1 - alpha * r0) * x**3 * s + r0 * x) / rootMu;
    if (dt < t) lo = x;
    else hi = x;
  }
  const x = 0.5 * (lo + hi);
  const [c, s] = stumpff(alpha * x * x);
  const f = 1 - x * x * c / r0, g = t - x**3 * s / rootMu;
  const px = g * vx, py = f * r0 + g * vy;
  const r = Math.hypot(px, py);
  const df = rootMu * (alpha * x**3 * s - x) / (r * r0);
  const dg = 1 - x * x * c / r;
  return { x: px, y: py, vx: dg * vx, vy: df * r0 + dg * vy };
}
test('400 Earth-scale launches at both mass limits agree with universal Kepler propagation', (t) => {
  let count = 0, samples = 0, position = 0, velocity = 0;
  for (const height of [0.43, 4.43, 1000, 10000, 100000, 200000, 400000, 1e6, 1e7, 20200000])
    for (const angle of [0, 10, 35, 60, 85, 90, 118, 145, 167, 180])
      for (const ratio of [1, 1.15, Math.SQRT2, 2]) {
        const r = 6371000 + height, v = ratio * Math.sqrt(mu / r), a = angle * Math.PI / 180;
        const trials = [0.1, 20].map((mass) => {
          const ball = Assembly.ball('A', -3, height - 0.43, mass, v, angle);
          return Physics.create(Assembly.terrestrial({ h: 0, balls: [ball] }), {});
        });
        // Compare at multiple epochs through the change in sampling interval.
        const target = 0.45 * Math.sqrt(r ** 3 / mu);
        for (let i = 0; trials[0].t < target && !trials[0].done; i++) {
          assert(i < 2000, JSON.stringify({ height, angle, ratio, i }));
          for (const q of trials) q.step();
          if (i % 53 && trials[0].t < target && !trials[0].done) continue;
          for (const q of trials) {
            if (q.done) {
              assert.equal(q.sky.result, 'escape');
              assert(ratio >= Math.SQRT2 && Math.hypot(q.x + 3, q.y + 6371000.43) > 6 * 6371000);
            }
            const p = kepler(r, v * Math.cos(a), v * Math.sin(a), q.t);
            position = Math.max(position, Math.hypot(q.x + 3 - p.x, q.y + 6371000.43 - p.y));
            velocity = Math.max(velocity, Math.hypot(q.vx - p.vx, q.vy - p.vy));
            samples++;
          }
        }
        assert(position < 0.01 && velocity < 1e-5, JSON.stringify({ height, angle, ratio, position, velocity }));
        count++;
      }
  t.diagnostic(`${count} cases × 2 masses, ${samples} samples, maxima ${position} m and ${velocity} m/s`);
});
