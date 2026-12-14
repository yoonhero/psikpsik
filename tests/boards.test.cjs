const test = require('node:test');
const assert = require('node:assert/strict');
const { Physics: P, Assembly: A, Experiment, Motors, Objects } = require('./test-env.cjs');
const near = (a, b, eps = 1e-6) => assert(Math.abs(a - b) < eps, a + ' ≠ ' + b);
const board = { id: 1, x1: -2, x2: 2, y1: 0, y2: 0, e: 0.7, mu: 0 };
const j = (4 ** 2 + 0.28 ** 2) / 12; // I / mass
const patch = { id: 5, strength: 0.4, size: 16, points: [[0, 0]] };
const plan = (normalG, balls = []) => A.paper({ h: 0, g: 0, plan: true, normalG, balls });
test('changing support preserves the material, endpoints, mass and selected pin position', () => {
  const a = { ...board, mu: 0.5, mass: 3.7, kind: 'rod', pivot: 0.21 };
  const b = Objects.withLineMode(a, 'fixed');
  assert.equal(Objects.lineMode(b), 'fixed');
  assert(!b.kind && b.pivot == null);
  const c = Objects.withLineMode(b, 'free');
  assert.equal(Objects.lineMode(c), 'free');
  const d = Objects.withLineMode(c, 'pivot');
  assert.equal(Objects.lineMode(d), 'pivot');
  for (const k of Object.keys(a)) assert.equal(d[k], a[k]);
  assert.equal(Objects.withLineMode({ ...board, bend: 60 }, 'free'), null);
  assert.equal(Objects.withLineMode(board, 'free').mass, 1);
  assert(!P.clearance(plan(10), [c, { ...board, x1: 0, y1: -1, x2: 0, y2: 1 }], []));
});
test('centre and off-centre collisions satisfy the same restitution law under all three supports', () => {
  for (const mode of ['fixed', 'free', 'pivot'])
    for (const x of [0, 1, -1.9])
      for (const e of [0.7, 1]) {
        const level = plan(10, [A.ball('A', x, 3, 2, 10, 270)]);
        const line = Objects.withLineMode({ ...board, e, mass: 3 }, mode);
        const s = P.create(level, { lines: [line] });
        for (let i = 0; i < 130; i++) s.step();
        const bar = s.rotors[1] ?? { speed: 0, vy: 0 };
        const inv = 1 / 2 + (mode === 'free' ? 1 / 3 : 0) + (mode === 'fixed' ? 0 : x ** 2 / (3 * j));
        const impulse = (1 + e) * 10 / inv;
        near(s.vy, -10 + impulse / 2, 0.0004);
        near(s.vy - bar.vy - x * bar.speed, e * 10, 0.0004);
        if (mode === 'free') near(2 * s.vy + 3 * bar.vy, -20);
        if (mode !== 'fixed') near(2 * s.vy * x + 3 * j * bar.speed, -20 * x, 0.0001);
        const energy = s.vy ** 2 + 1.5 * (bar.vy ** 2 + j * bar.speed ** 2);
        near(energy, 100 - (1 - e ** 2) * 50 / inv, 0.008);
      }
});
test('a spinning rod released from an off-centre pin retains both translation and rotation through replay', () => {
  const r = new Experiment(plan(10));
  const bar = { ...board, kind: 'rod', mass: 1, pivot: 0 };
  r.world.lines.push(bar);
  r.world.motors.push(Motors.drive(2, 1, 90, 100));
  r.start();
  r.seek(240);
  const v = r.sim.rotors[1];
  near(v.speed, Math.PI / 2);
  near(Math.hypot(v.vx, v.vy), Math.PI, 0.0001);
  r.world.motors = [];
  r.world.lines[0] = Objects.withLineMode(P.pose(bar, r.sim), 'free');
  r.change();
  near(r.sim.rotors[1].speed, v.speed);
  r.seek(480);
  const end = r.sim.rotors[1];
  near(end.x, v.x + 0.5 * v.vx);
  near(end.y, v.y + 0.5 * v.vy);
  near(end.turn, 0.5 * v.speed);
  r.seek(350);
  r.change();
  r.seek(480);
  assert.deepEqual(r.sim.rotors[1], end);
});
test('catching a falling rod conserves angular momentum about the new pin and dissipates energy', () => {
  const r = new Experiment(A.paper({ h: 0, balls: [] }));
  const bar = Motors.bar(1, { x: 2, y: 5 }, { x: 6, y: 5 });
  r.world.lines.push(bar);
  r.start();
  r.seek(240);
  const v = r.sim.rotors[1];
  near(v.vy, -5);
  r.world.lines[0] = { ...P.pose(bar, r.sim), pivot: 0 };
  r.change('lines');
  const w = r.sim.rotors[1];
  near((j + 4) * w.speed, 2 * v.vy);
  near(w.vy, 2 * w.speed);
  assert((j + 4) * w.speed ** 2 < v.vy ** 2);
  r.step();
  const next = P.pose(r.world.lines[0], r.sim);
  near(next.x1, 2);
  near(next.y1, v.y);
  near(r.sim.rotors[1].speed, w.speed - 20 * P.dt / (j + 4), 0.00001);
});
test('in plan view the normal load controls sliding friction and the torque resisting spin', () => {
  for (const g of [0, 1.62, 10, 20]) {
    const s = P.create(plan(g, [A.ball('A', 0, 0, 2, 4)]), { patches: [patch] });
    for (let i = 0; i < 120; i++) s.step();
    near(s.vx, 4 - 0.25 * g * patch.strength);
    near(s.vy, 0);
    const r = new Experiment(plan(g));
    r.world.lines.push({ ...board, kind: 'rod', mass: 2, pivot: 0.5 });
    r.world.motors.push(Motors.drive(2, 1, 90, 100));
    r.start();
    r.seek(240);
    r.world.motors = [];
    r.world.patches = [patch];
    r.change();
    r.seek(288);
    // Uniform normal load along a 4 m bar gives mean moment arm L/4 = 1 m.
    near(r.sim.rotors[1].speed, Math.PI / 2 - 0.1 * g * patch.strength / j, 0.0001);
    if (g >= 10) {
      r.seek(720);
      near(r.sim.rotors[1].speed, 0);
    }
  }
});
test('friction starts on the first substep, stops at zero and does not reappear when the patch is removed', () => {
  const r = new Experiment(plan(10, [A.ball('A', 0, 0, 1, 0.015)]));
  r.world.patches = [patch];
  r.start();
  r.step();
  near(r.ball.vx, 0.015 - 4 * P.dt, 1e-12);
  r.step();
  near(r.ball.vx, 0, 1e-12);
  const x = r.ball.x;
  r.world.patches = [];
  r.change('patches');
  r.seek(10);
  near(r.ball.x, x, 1e-12);
  near(r.ball.vx, 0, 1e-12);
});
test('a free tilted bar feels the gravity gradient along its length', () => {
  for (const direction of [-1, 1]) {
    const bar = Motors.bar(1, { x: -10, y: 15 - 10 * direction }, { x: 10, y: 15 + 10 * direction });
    const s = P.create(A.paper({ h: 0, flat: false, balls: [] }), { lines: [bar] });
    s.step();
    // Independent midpoint integral of r × a over a 20√2 by 0.28 m rectangle.
    let moment = 0;
    for (let i = 0; i < 400; i++) {
      for (let k = 0; k < 8; k++) {
        const u = 20 * ((i + 0.5) / 400 - 0.5), v = 0.28 * ((k + 0.5) / 8 - 0.5) / Math.SQRT2;
        const x = u - direction * v, y = u * direction + v, height = 6371000 + 15 + P.radius;
        moment -= x * height * 3.986004418e14 / Math.hypot(x, y + height) ** 3 / 3200;
      }
    }
    near(s.rotors[1].speed, P.dt * moment * 12 / (800 + 0.28 ** 2), 1e-12);
  }
});
