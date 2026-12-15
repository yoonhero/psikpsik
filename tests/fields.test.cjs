const test = require('node:test'),
  assert = require('node:assert/strict');
const { Air, Occlusion, Magnet, Physics, Assembly: A, Experiment } = require('./test-env.cjs');
const near = (a, b, e = 1e-6) => assert(Math.abs(a - b) < e, a + ' ≠ ' + b);
const p = (x, y = 0, vx = 0, vy = 0) => ({ x, y, vx, vy });
const field = (world, body) => Physics.fieldAt(world, body);
const staticPlane = (v = 0, m = 1) =>
  A.paper({ h: 0, g: 0, plan: true, flat: true, balls: [A.ball('A', 0, 0, m, v)] });
test('quiz work has the gradient of the simulated field for both signs and through the core', () => {
  for (const force of [-40, 40]) {
    const m = { x: 0.4, y: 2.1, force };
    const world = { magnets: [m] }, h = 1e-5;
    for (const z of [p(0.4, 2.1), p(-1, 2.2), p(0.41, 2.11), p(1.8, 5)]) {
      const f = field(world, z);
      near(Magnet.work(m, p(z.x - h, z.y), p(z.x + h, z.y)) / (2 * h), f.fx);
      near(Magnet.work(m, p(z.x, z.y - h), p(z.x, z.y + h)) / (2 * h), f.fy);
      near(Magnet.work(m, m, z) + Magnet.work(m, z, m), 0);
    }
  }
});
test('one metre calibration, continuity across old boundaries and a finite magnetic core', () => {
  const w = { magnets: [{ x: 0, y: 0, force: 38 }] };
  const fx = (x) => field(w, p(x)).fx;
  near(fx(1), -38);
  near(fx(0), 0);
  assert(Number.isFinite(fx(1e-14)));
  for (const d of [0.65, 1, 3, 5, 7, 13, 50]) {
    assert(fx(d) < 0);
    near(fx(d + 1e-8), fx(d - 1e-8), 0.000002);
    const a = field(w, p(d * 0.6, d * 0.8));
    near(a.fx, 0.6 * fx(d));
    near(a.fy, 0.8 * fx(d));
  }
  near(fx(100) / fx(200), 16, 0.01);
  const before = fx(3);
  w.magnets[0].force *= -1;
  near(before, -fx(3));
});
test('a fixed magnet exchanges kinetic and potential energy, without net angular impulse', () => {
  const w = { magnets: [{ x: 1.5, y: 1.5, force: 18 }] },
    l = staticPlane(8);
  const s = Physics.create(l, w);
  const energy = () =>
    0.5 * (s.vx ** 2 + s.vy ** 2) -
    (18 * (1 + Magnet.core2) ** 2.5) / (3 * ((s.x - 1.5) ** 2 + (s.y - 1.5) ** 2 + Magnet.core2) ** 1.5);
  const E = energy();
  for (let i = 0; i < 680; i++) {
    s.step();
    near(energy(), E, 0.04);
    near((s.x - 1.5) * s.vy - (s.y - 1.5) * s.vx, 12, 0.00001);
  }
});
test('fixed granular drag accounts for disk area, density and velocity, and cannot do positive work', () => {
  const stroke = {
    fixed: true,
    size: 2,
    points: [
      [-10, 0],
      [10, 0],
    ],
    strength: 0.85,
  };
  const w = { sand: [stroke] };
  near(Physics.sandFraction(w.sand, 0, 0), 0.85);
  near(Physics.sandFraction(w.sand, 0, 1), 0.425, 0.01);
  near(Physics.sandFraction(w.sand, 0, 1.44), 0);
  assert(Physics.sandFraction(w.sand, 0, 1.25) > 0);
  for (const [x, y] of [
    [0, 0],
    [1, 1],
    [4, -1],
    [-2, 9],
    [0, -120],
    [180, 100],
  ]) {
    const f = field(w, p(0, 0, x, y));
    assert(x * f.fx + y * f.fy <= 0);
    near(f.fx * y - f.fy * x, 0);
  }
  assert(Math.abs(field(w, p(0, 0, 30)).fx / field(w, p(0, 0, 15)).fx) > 3.8);
});
test('crossing a painted band: a heavy ball pushes through and a dense long patch stops a light one', () => {
  const measure = (mass, strength, length, offset) => {
    const l = staticPlane(8, mass);
    const s = Physics.create(l, {
      sand: [
        {
          fixed: true,
          size: 1,
          points: [
            [2, offset],
            [2 + length, offset],
          ],
          strength,
        },
      ],
    });
    for (let i = 0; i < 2 / Physics.dt; i++) {
      const v = s.vx;
      s.step();
      assert(s.vx <= v + 1e-10 && s.vx >= 0);
    }
    return s;
  };
  const clear = measure(1, 0, 1, 0),
    light = measure(1, 0.2, 1, 0),
    deep = measure(1, 0.8, 1, 0),
    graze = measure(1, 0.8, 1, 0.6),
    heavy = measure(2, 0.8, 1, 0),
    buried = measure(1, 1, 2, 0);
  near(clear.vx, 8);
  assert(light.vx < 8 && light.vx > deep.vx);
  assert(graze.vx > deep.vx && graze.vx < 8 && heavy.vx > deep.vx);
  assert(buried.x < 4 && buried.vx < 0.00001);
});
test('a falling ball in a uniform sand field approaches the drag–weight balance', () => {
  for (const [mass, strength] of [[1, 1], [1, 0.5], [2, 1], [0.2, 1]]) {
    const level = A.paper({ h: 0, g: 10, flat: true, balls: [A.ball('A', 0, 20, mass)] });
    const s = Physics.create(level, { sand: [{ fixed: true, points: [[0, 0], [0, 21]], size: 2, strength }] });
    for (let i = 0; i < 3 / Physics.dt; i++) {
      const vy = s.vy;
      s.step();
      assert(s.vy <= vy + 1e-10);
    }
    assert(s.y > Physics.radius && s.vy < 0);
    const v = -s.vy;
    const resistance = strength * (4.5 * v / Math.hypot(0.24, v) + 0.54 * v ** 2);
    near(resistance, mass * level.g, 0.001 * mass * level.g);
  }
});
const fan = { id: 1, x: 0, y: 0, angle: 0, width: 1.4, power: 18 };
test('jet speed halves at b, decays downstream, spreads and produces zero drag at matching velocity', () => {
  const n = Air.nozzle(fan);
  assert(!Air.sample(n, -0.1, 0));
  for (const x of [0, 2, 7, 18, 29]) {
    const b = Air.width(fan, x);
    const mid = Air.sample(n, x, 0);
    const plus = Air.sample(n, x, b),
      minus = Air.sample(n, x, -b);
    near(mid.vx * b, 18 * 0.7);
    near(Math.hypot(plus.vx, plus.vy), mid.vx / 2);
    near(plus.vx, minus.vx);
    near(plus.vy, -minus.vy);
    assert(plus.vy > 0);
    const f = (v) => field({ fans: [fan] }, p(x, 0, v)).fx;
    near(f(mid.vx), 0);
    assert(f(mid.vx * 0.75) > 0 && f(mid.vx * 1.25) < 0);
  }
  const f = field({ fans: [fan] }, p(0, 0));
  near(f.fx, 0.5 * 1.2 * 0.47 * Math.PI * Physics.radius ** 2 * 18 ** 2);
});
test('the same straight or curved screen stops ink and pressure; a hole admits a jet', () => {
  for (const bend of [0, 60, -60]) {
    const w = { fans: [fan], lines: [{ x1: 2, x2: 2, y1: -1, y2: 1, bend, id: 2, e: 1 }] };
    const screen = Occlusion.screens(staticPlane(), w, null, []);
    const n = Air.nozzle(fan);
    const end = Occlusion.stop(screen, Air.ray(n, 0), 20);
    assert(end > 1.4 && end < 2.5);
    assert(Air.sample(n, end - 0.01, 0, screen));
    assert(!Air.sample(n, end + 0.01, 0, screen));
    const l = staticPlane();
    l.balls[0].x = 4;
    const s = Physics.create(l, w);
    for (let i = 0; i < 40; i++) s.step();
    near(s.vx, 0);
    near(s.vy, 0);
    assert(!s.windUsed);
    w.lines.length = 0;
    s.step();
    assert(s.vx > 0 && s.windUsed);
  }
});
test('a compressed spring, the table side and another ball intercept the flow', () => {
  const l = A.paper(),
    w = { springs: [{ x: 4, y: 3, angle: 0, length: 3 }] };
  const s = Occlusion.screens(l, w, { compression: [1] }, [p(9, 1)]);
  assert(!Air.sample(Air.nozzle({ ...fan, x: 1, y: 1, angle: 180 }), -3, 1, s));
  assert(!Air.sample(Air.nozzle({ ...fan, x: 6, y: 5, angle: -90 }), 6, 1, s));
  assert(Air.sample(Air.nozzle({ ...fan, x: 6.001, y: 5, angle: -90 }), 6.001, 1, s));
  assert(!Air.sample(Air.nozzle({ ...fan, x: 8, y: 1 }), 11, 1, s));
  assert(Air.sample(Air.nozzle({ ...fan, x: 8, y: 2 }), 11, 2, s));
});
test('fan travel phase is integrated across strength changes and restored at the playhead', () => {
  const r = new Experiment(staticPlane());
  r.world.fans.push({ ...fan });
  r.start();
  r.seek(240);
  near(r.ball.flowDistance[1], 9);
  r.world.fans[0].power = 2;
  r.change('fans');
  r.seek(480);
  near(r.ball.flowDistance[1], 10);
  r.seek(120);
  near(r.ball.flowDistance[1], 4.5);
  r.world.fans[0].power = 0;
  r.change('fans');
  r.seek(480);
  near(r.ball.flowDistance[1], 4.5);
});

test('one second sand trial matches the printed measurements for empty, grazing and loaded passages', () => {
  for (const [strength, height, mass, expected] of [
    [0, 0, 1, 8],
    [0.2, 0, 1, 6.2974],
    [0.8, 0, 1, 2.3843],
    [0.8, 0.6, 1, 5.9262],
    [0.8, 0, 2, 4.8481],
  ]) {
    const stroke = {
      fixed: true,
      size: 1,
      points: [
        [2, height],
        [3, height],
      ],
      strength,
    };
    const s = Physics.create(staticPlane(8, mass), {
      sand: [stroke, { ...stroke, strength: strength * 0.5 }],
    });
    for (let i = 0; i < 480; i++) s.step();
    near(s.t, 1);
    near(s.vx, expected, 0.0001);
  }
});

test('quadratic drag cannot accelerate or reverse an orbital-speed body in a single tick', () => {
  const jet = { id: 1, x: -1, y: 4, power: 26, width: 2, angle: 0 };
  const sand = { id: 2, fixed: true, size: 2, strength: 1, points: [[-2, 4], [100, 4]] };
  for (const v of [250, 1000, 7909.79, 11200, 20000]) {
    for (const m of [0.1, 1, 20]) {
      const l = A.terrestrial({ h: 0, balls: [A.ball('A', 0, 4, m, v)] });
      for (const w of [{ fans: [jet] }, { sand: [sand] }, { fans: [jet], sand: [sand] }]) {
        const s = Physics.create(l, w);
        s.step();
        assert(s.vx > 0 && s.vx < v, JSON.stringify({ v, m, vx: s.vx }));
        assert(s.x > 0 && s.x < v * s.t);
        if (!w.fans) {
          // At these speeds the regularised 4.5 N term is essentially
          // constant. Integrate m dv/dt = -4.5 - 0.54 v² independently.
          const c = Math.sqrt(4.5 / 0.54);
          const expected = c * Math.tan(Math.atan(v / c) - Math.sqrt(4.5 * 0.54) * s.t / m);
          near(s.vx, expected, 0.007 * expected);
        }
      }
    }
  }
});
