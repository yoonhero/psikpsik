const { Assembly: A, Physics: P } = require('./test-env.cjs');
const assert = require('node:assert/strict');
const degrees = (a) => (a * 180) / Math.PI;
function barriers() {
  let n = 0,
    miss = 0,
    normal = 0,
    tangent = 0,
    depth = 0,
    vertex = 0;
  for (const speed of [6, 30, 100, 250])
    for (const e of [0, 0.53, 1])
      for (const angle of [0, 23, 61, 90, 141, 224, 291, 343])
        for (const glancing of [-1.2, -0.55, 0, 0.55, 1.2]) {
          const alpha = (angle * Math.PI) / 180,
            dx = Math.cos(alpha),
            dy = Math.sin(alpha);
          const x0 = 2.54,
            y0 = -1.24;
          const p = (u, v) => [x0 + u * dx - v * dy, y0 + u * dy + v * dx];
          const [x1, y1] = p(0, -10),
            [x2, y2] = p(0, 10);
          const [x, y] = p(-2.3, 0);
          const l = A.paper({
            h: 0,
            g: 0,
            flat: true,
            plan: true,
            balls: [A.ball('A', x, y, 1, speed, angle + degrees(glancing))],
          });
          const w = { lines: [{ x1, y1, x2, y2, e, mu: 0, id: 1 }] };
          const s = P.create(l, w);
          const f = (x, y) => (x0 - x) * dx + (y0 - y) * dy;
          const R = P.radius + P.rubberRadius;
          const t = (2.3 - R) / (speed * Math.cos(glancing));
          const steps = Math.ceil((t + 0.009) * 480);
          for (let i = 0; i < steps; i++) {
            s.step();
            if (s.impacts.length) {
              const [X, Y] = s.impacts[0];
              vertex = Math.max(vertex, Math.abs(R - f(X, Y)));
            }
            depth = Math.max(depth, R - f(s.x, s.y));
          }
          n++;
          if (!s.lineHits || f(s.x, s.y) <= 0) miss++;
          normal = Math.max(normal, Math.abs(s.vx * dx + s.vy * dy + e * speed * Math.cos(glancing)));
          tangent = Math.max(tangent, Math.abs(-s.vx * dy + s.vy * dx - speed * Math.sin(glancing)));
        }
  assert.equal(n, 480);
  assert.equal(miss, 0);
  assert(depth < 0.00005 && vertex < 0.00005);
  assert(normal < 0.0001 && tangent < 0.0001);
}
function impact() {
  let n = 0,
    miss = 0,
    error = 0,
    momentum = 0,
    depth = 0;
  for (const speed of [2, 8, 80, 250])
    for (const m of [0.1, 1, 20])
      for (const M of [0.1, 1, 20])
        for (const angle of [0, 36, 89, 158, 254])
          for (const e of [0, 0.6, 1]) {
            const a = (angle * Math.PI) / 180,
              dx = Math.cos(a),
              dy = Math.sin(a);
            const l = A.paper({
              h: 0,
              g: 0,
              flat: true,
              plan: true,
              restitution: e,
              balls: [A.ball('A', -2 * dx, -2 * dy, m, speed, angle), A.ball('B', 0, 0, M, 0)],
            });
            const s = P.create(l, {});
            for (let i = 0; i < Math.ceil(((2 - 2 * P.radius) / speed + 0.006) * 480); i++) {
              s.step();
              depth = Math.max(depth, 2 * P.radius - Math.hypot(s.x - s.others[0].x, s.y - s.others[0].y));
            }
            n++;
            if (!s.pairHits) miss++;
            const b = s.others[0],
              va = dx * s.vx + dy * s.vy,
              vb = dx * b.vx + dy * b.vy;
            error = Math.max(
              error,
              Math.abs(va - (speed * (m - e * M)) / (m + M)),
              Math.abs(vb - (speed * m * (1 + e)) / (m + M)),
            );
            momentum = Math.max(momentum, Math.abs(m * va + M * vb - m * speed));
          }
  assert.equal(n, 540);
  assert.equal(miss, 0);
  assert(depth < 0.00005 && error < 0.0001 && momentum < 0.0001);
}
const test = require('node:test');
test(
  '480 angled contacts have the prescribed normal restitution and unchanged tangential component',
  barriers,
);
test('540 direct impacts preserve momentum and satisfy the two-mass restitution law', impact);
