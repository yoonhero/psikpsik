const test = require('node:test');
const assert = require('node:assert/strict');
const {
  Collapse: C, Orbit, Physics, Experiment, Assembly: A, practiceExamples,
} = require('./test-env.cjs');
const c = 299792458, G = 6.67430e-11, sun = C.solarMass;
const rs = (m) => 2 * G * m / (c * c);
const near = (actual, expected, eps = 2e-12) =>
  assert(Math.abs(actual - expected) <= eps * Math.max(Number.MIN_VALUE, Math.abs(expected)),
    actual + ' ≠ ' + expected);
const point = (m, vx, vy = 0) => ({ m, vx, vy });

test('SI compactness reproduces Solar System radii and never diagnoses a horizon from a scale alone', () => {
  assert.equal(C.G, G);
  assert.equal(C.c, c);
  for (const [m, radius, r] of [
    [Orbit.earthMu / G, 6371e3, 0.00887005607823534],
    [Orbit.moonMu / G, 1737.4e3, 0.000109102],
    [sun, 695700e3, 2953.2500761],
    [1.4 * sun, 12e3, 4134.55010654],
    [20, Physics.radius, 2.9704641e-26],
  ]) {
    const s = C.scale(m, radius);
    near(s.rs, r, 0.0001);
    near(s.criticalMass * s.compactness, m);
    assert(s.compactness < 1);
    assert(!('horizon' in s));
    near(C.scale(m, s.rs).compactness, 1);
    assert(C.scale(m, s.rs / 2).compactness > 1);
  }
});

test('common boosts cannot create mass, relative motion contributes only centre-of-momentum energy', () => {
  for (const v of [0, 85, 180, 11200, 20000, 0.9 * c, (1 - 1e-12) * c]) {
    assert.deepEqual(C.pair(point(3, v), point(1, v)), { mass: 4, kinetic: 0 });
  }
  const light = C.pair(point(1, -1), point(1, 1));
  near(light.kinetic, 1);
  const fast = C.pair(point(20, -20000), point(20, 20000));
  near(fast.mass, 40 / Math.sqrt(1 - (20000 / c) ** 2));
  assert(fast.kinetic > 8e9 && fast.kinetic < 8e9 + 30);
  assert(C.scale(fast.mass, 2 * Physics.radius).compactness < 1e-25);
  // Transverse boost of a pair moving in opposite directions.
  const v = 0.6 * c, w = 0.8 * c, slow = Math.sqrt(1 - (w / c) ** 2);
  const a = C.pair(point(1, v), point(3, -v));
  const b = C.pair(point(1, v * slow, w), point(3, -v * slow, w));
  near(a.mass, b.mass);
  near(a.kinetic, b.kinetic);
});

test('the same mass and radius admit both a supported star and free fall if pressure is removed', () => {
  const m = 3 * sun, r = 40000;
  const star = C.equilibrium(m, r), free = C.dust(m, r);
  near(star.rs, free.rs);
  near(star.radius, free.at(free.start).radius);
  near(star.pressureRatio(0), 0.0714454789693861);
  assert.equal(star.pressureRatio(1), 0);
  assert(free.at(0).horizon > 0);
  // Check local hydrostatic balance in dimensionless units.
  // For constant ε, u = p/ε and x = r/R:
  // du/dx = -C x (1+u)(1+3u) / (2(1-C x²)).
  for (const k of [1e-26, 0.01, 0.4, 0.75, 0.88]) {
    const { pressureRatio: u } = C.equilibrium(m, rs(m) / k);
    let prev = u(0);
    const dx = 1e-6;
    for (let i = 1; i < 50; ++i) {
      const x = i / 50;
      assert(u(x) < prev && u(x) > 0);
      near((u(x + dx) - u(x - dx)) / (2 * dx),
        -k * x * (1 + u(x)) * (1 + 3 * u(x)) / (2 * (1 - k * x * x)), 2e-8);
      prev = u(x);
    }
    if (k === 1e-26) near(u(0), k / 4); // Newtonian uniform sphere
    if (k === 0.75) near(u(0), 1);
  }
  for (const x of [-1, 1.1, NaN, Infinity]) assert.throws(() => star.pressureRatio(x), RangeError);
});

test('a divergent central pressure rules out this static solution without declaring a black hole', () => {
  const m = 3 * sun, length = C.scale(m, 1).rs, limit = length * 9 / 8;
  assert(C.equilibrium(m, limit * (1 + 1e-8)).pressureRatio(0) > 1e6);
  for (const r of [limit, 1.1 * length, length, length / 2]) {
    const q = C.equilibrium(m, r);
    assert.equal(q.pressureRatio, null);
    assert(!('horizon' in q));
  }
});

test('the horizon starts at the centre before the surface reaches it in homogeneous dust', () => {
  const m = 3 * sun, q = C.dust(m, 40000);
  assert(q.start < q.birth && q.birth < 0 && q.end > 0);
  near(q.rs, 8859.7502283);
  near(q.start, -0.000424133353708);
  near(q.birth, -0.0000461521137216);
  assert.equal(q.at(q.start).phase, 'before');
  assert.equal(q.at(q.birth).phase, 'birth');
  assert.equal(q.at(q.birth).horizon, 0);
  const inside = q.at(q.birth / 2);
  assert.equal(inside.phase, 'interior');
  assert(inside.horizon > 0 && inside.horizon < q.rs && q.rs < inside.radius);
  assert.equal(inside.marginal, 0);
  const crossing = q.at(0);
  assert.equal(crossing.phase, 'crossing');
  assert.equal(crossing.horizon, crossing.marginal);
  assert.equal(crossing.horizon, crossing.radius);
  assert.equal(crossing.compactness, 1);
  const end = q.at(q.end);
  assert.equal(end.phase, 'inside');
  near(end.compactness, 2);
  near(end.horizon, q.rs);
  near(end.marginal, q.rs);
});

test('proper free fall and outgoing light obey the dust metric away from the endpoints', () => {
  for (const m of [1.4 * sun, 7 * sun, 1e8 * sun]) {
    for (const ratio of [1.01, 4 / 3, 2, 4, 10, 100]) {
      const R0 = rs(m) * ratio;
      const q = C.dust(m, R0);
      if (ratio < 4 / 3) {
        assert.equal(q.birth, null);
        assert.equal(q.at(q.start).phase, 'interior');
        near(q.at(q.start).horizon, rs(m) * (4 - 3 * ratio));
      }
      if (ratio === 4 / 3) assert.equal(q.birth, q.start);
      // The surface is a radial geodesic. dR/dτ is an areal-radius rate,
      // not the velocity in the frame of a stationary observer.
      for (const f of [0.2, 0.5, 0.8]) {
        const t = q.start * f, h = -q.start * 0.00001;
        const dr = (q.at(t + h).radius - q.at(t - h).radius) / (2 * h);
        near(dr, -Math.sqrt(2 * G * m * (1 / q.at(t).radius - 1 / R0)), 2e-7);
      }
      // Integrate dχ/dτ = c/a for a radial null generator back from the
      // surface. The enclosed radial angle should reach zero at birth.
      if (q.birth != null) {
        const chi = Math.asin(Math.sqrt(rs(m) / R0));
        const n = 512, dt = -q.birth / n;
        let angle = 0;
        for (let i = 0; i <= n; i++) {
          const t = i === n ? 0 : q.birth + dt * i;
          const r = q.at(t);
          const w = !i || i === n ? 1 : i % 2 ? 4 : 2;
          angle += w / r.radius;
          if (i && i < n) assert(r.horizon < r.radius && r.marginal === 0);
        }
        near(c * Math.sin(chi) * angle * dt / 3, chi, 3e-10);
      }
    }
  }
});

test('weak initial compactness retains the short interval between birth and crossing', () => {
  const q = C.dust(Orbit.earthMu / G, Orbit.earth);
  assert(q.start < -890 && q.start > -900);
  near(q.birth, -(19 / 12) * q.rs / c, 1e-8);
  near(q.at(q.birth).radius, 2.25 * q.rs, 1e-8);
  assert.equal(q.at(q.birth / 2).phase, 'interior');
  near(q.at(0).radius, 0.00887005607823534);
});

test('a thin incoming shell has a flat interior, the last outgoing ray starts at twice rs', () => {
  const q = C.shell(sun, 20000);
  near(q.at(q.birth).radius, 2 * q.rs);
  near(q.birth, -q.rs / c);
  assert.equal(q.at(q.start).horizon, 0);
  assert.equal(q.at(q.birth).phase, 'birth');
  for (const f of [0.01, 0.25, 0.5, 0.75, 0.99]) {
    const p = q.at(q.birth * f);
    near(p.radius + p.horizon, 2 * q.rs);
    near(p.horizon, (1 - f) * q.rs);
    assert.equal(p.marginal, 0);
  }
  assert.equal(q.at(0).horizon, q.rs);
  assert.equal(q.at(q.end).horizon, q.rs);
  const late = C.shell(sun, 1.5 * rs(sun));
  assert.equal(late.birth, null);
  assert.equal(late.at(late.start).phase, 'interior');
  near(late.at(late.start).horizon, 0.5 * late.rs);
});

test('a pre-existing hole grows, with no second birth and no premature jump of the marginal surface', () => {
  const q = C.shell(sun, 50000, 3 * sun);
  assert.equal(q.birth, null);
  near(q.seed, rs(3 * sun));
  near(q.rs, rs(4 * sun));
  let r = q.seed;
  for (let i = 0; i < 100; i++) {
    const t = q.start * (1 - i / 100), p = q.at(t);
    assert.equal(p.phase, 'growth');
    assert.equal(p.marginal, q.seed);
    assert(p.horizon >= r && p.horizon < q.rs && p.radius > q.rs);
    r = p.horizon;
    if (i > 0) {
      const h = -q.start / 1e5;
      // Outgoing radial light cone in ingoing Kerr-Schild coordinates.
      near((q.at(t + h).horizon - q.at(t - h).horizon) / (2 * h), c * (r - q.seed) / (r + q.seed), 1e-8);
    }
  }
  assert.equal(q.at(0).marginal, q.rs);
  assert.equal(q.at(q.end).marginal, q.rs);
});

test('very different length and time scales retain a small seed and a resolvable formation interval', () => {
  const a = C.shell(1e9 * sun, 1e14, 1);
  near(a.at(a.start).horizon, rs(1));
  const d = C.dust(1e-50, 1);
  near(d.birth, -(19 / 12) * d.rs / c);
  near(d.at(d.birth / 2).radius, (1 + 19 / 16) ** (2 / 3) * d.rs);
  for (const model of [C.dust, C.shell]) {
    const before = model(3 * sun, 50000), after = model(3e8 * sun, 5e12);
    near(after.start, 1e8 * before.start);
    near(after.birth, 1e8 * before.birth);
    near(after.end, 1e8 * before.end);
    const frame = (q) => q.at(q.birth / 2);
    near(frame(after).horizon, 1e8 * frame(before).horizon);
    near(frame(after).radius, 1e8 * frame(before).radius);
  }
});

test('spherical collapse stays ordered across masses, near-threshold starts and seed fractions', () => {
  const masses = [1, 20, 5.9722e24, sun, 40 * sun, 4.1e6 * sun, 6.5e9 * sun];
  const distances = [1 + 1e-14, 1 + 1e-9, 1.001, 1.01, 1.12, 1.125, 1.3,
    4 / 3 - 1e-9, 4 / 3, 4 / 3 + 1e-9, 1.5, 2 - 1e-10, 2, 2 + 1e-10, 5, 10, 100, 1e4, 1e10, 1e25, 1e32, 1e51];
  const fractions = [0, 1e-37, 1e-12, 0.01, 0.125, 0.5, 0.75, 0.95, 0.99999, 1 - 1e-12];
  const eps = 1e-11;
  function check(q) {
    // Sample both sides of each boundary and exponentially spaced times
    // for cases where the final phases are shorter than an ulp of |start|.
    const points = [q.start, q.birth, 0, q.end].filter((t) => t !== null);
    const times = points.slice();
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      for (let j = 1; j <= 40; j++) times.push(a + (b - a) * j / 41);
    }
    for (let j = 0; j < 80; j++) {
      const t = -q.rs / c * 10 ** (-8 + j * 0.4);
      if (t > q.start) times.push(t);
    }
    if (q.birth != null) assert.equal(q.at(q.birth).horizon, 0);
    let last = q.at(q.start);
    for (const t of times.sort((a, b) => a - b)) {
      const p = q.at(t);
      assert(p.radius > 0 && p.radius <= last.radius * (1 + eps));
      assert(p.horizon >= 0 && p.horizon + eps * q.rs >= last.horizon);
      assert(p.horizon + eps * q.rs >= p.marginal && p.horizon <= (1 + eps) * q.rs);
      assert(t <= 0 ? p.compactness <= 1 + eps : p.compactness >= 1 - eps);
      assert.equal(p.marginal, t < 0 ? q.seed : q.rs);
      if (p.phase === 'before') assert.equal(p.horizon, 0);
      if (p.phase === 'inside') assert.equal(p.horizon, q.rs);
      last = p;
    }
  }
  for (const m of masses) {
    for (const factor of distances) {
      const r = factor * C.scale(m, 1).rs;
      check(C.dust(m, r));
      for (const f of fractions) check(C.shell(m * (1 - f), r, m * f));
    }
  }
});

test('a 40 km/s closing speed leads to contact, never a black hole, including on replay', () => {
  const r = new Experiment(A.terrestrial({ h: 0, balls: [
    A.ball('A', -6, 4, 20, 20000), A.ball('B', 6, 4, 20, 20000, 180),
  ] }));
  const before = r.snapshot();
  const initial = r.gravitySamples('B');
  assert.deepEqual(r.snapshot(), before);
  assert.equal(r.sim, undefined);
  assert.equal(initial[0].id, 'B');
  assert.equal(initial[0].speed, 20000);
  assert.equal(initial[2].id, 'B · A');
  near(initial[2].kinetic, 8000000026.7036);
  near(initial[2].mass, 40.000000089012);
  near(initial[2].radius, 6 + Physics.radius);
  assert(r.inkPreview().gravitySamples().length === 0);
  r.start();
  r.step();
  assert.deepEqual(r.impacts, [1]);
  assert(r.at('A').vx < 0 && r.at('B').vx > 0);
  assert(!r.sim.sky?.ink);
  const later = r.gravitySamples('B');
  assert(later[2].radius > initial[2].radius);
  for (const b of later) assert(C.scale(b.mass, b.radius).compactness < 1e-24);
  assert.equal(r.inkPreview(), null);
  const solver = r.solver, pose = r.sim;
  r.seek(0);
  assert.deepEqual(r.gravitySamples('B'), initial);
  r.seek(1);
  assert.deepEqual(r.gravitySamples('B'), later);
  assert.equal(r.solver, solver);
  assert.equal(r.sim, pose);
  assert(!r.sim.sky?.ink);
});

test('snapshots include massive rods and moving grains but no massless supports or unrelated objects', () => {
  const example = (name) => {
    const sample = practiceExamples().find((s) => s.name === name);
    const r = new Experiment(sample.level);
    r.world = sample.world;
    return r;
  };
  assert.deepEqual(new Experiment(A.paper({ balls: [] })).gravitySamples(), []);
  const cradle = example('뉴턴의 요람').gravitySamples('C');
  assert.equal(cradle.filter((o) => o.kind === 'ball').length, 5);
  assert.equal(cradle.filter((o) => o.kind === 'pair').length, 4);
  assert(cradle.every((o) => o.mass <= 2));
  const rods = example('바람개비').gravitySamples().filter((o) => o.kind === 'rod');
  assert.equal(rods.length, 1);
  near(rods[0].mass, 1.2);
  near(rods[0].radius, Math.hypot(2.25, Physics.rubberRadius));
  const r = example('모래시계');
  const world = structuredClone(r.world), list = r.gravitySamples();
  assert.deepEqual(r.world, world);
  assert.equal(list.length, 1);
  assert.equal(list[0].kind, 'sand');
  assert.equal(list[0].count, 304);
  near(list[0].mass, 304 * 0.016, 1e-7);
  r.start();
  r.seek(80);
  const frame = r.sim.grains.slice();
  near(r.gravitySamples()[0].mass, list[0].mass);
  assert.deepEqual(r.sim.grains, frame);
  r.seek(0);
  assert.deepEqual(r.gravitySamples(), list);
  for (const stroke of world.sand) stroke.fixed = true;
  const fixed = new Experiment(r.level);
  fixed.world = world;
  assert.deepEqual(fixed.gravitySamples(), []);
});

test('invalid radii, non-physical velocities and out-of-domain clocks cannot produce a black hole', () => {
  for (const x of [undefined, NaN, Infinity, -1, 0]) {
    assert.throws(() => C.scale(x, 1), RangeError);
    assert.throws(() => C.scale(1, x), RangeError);
    assert.throws(() => C.dust(x, 40000), RangeError);
    assert.throws(() => C.shell(x, 40000), RangeError);
  }
  for (const v of [c, c + 10, -c, Infinity, NaN])
    assert.throws(() => C.pair(point(1, v), point(1, 0)), RangeError);
  for (const solve of [C.dust, C.shell]) {
    const q = solve(sun, 40000);
    assert.throws(() => solve(sun, q.rs), RangeError);
    assert.throws(() => solve(sun, q.rs / 2), RangeError);
    for (const t of [q.start * 2, q.end * 2, Infinity, NaN]) assert.throws(() => q.at(t), RangeError);
  }
  assert.throws(() => C.shell(1, 2, -1), RangeError);
});
