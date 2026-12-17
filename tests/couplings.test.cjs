const test = require('node:test');
const assert = require('node:assert/strict');
const { Assembly: A, Experiment, Motors, Physics: P, Rigging: R, Couplings: C,
  Measures, Gears: G, practiceExamples } = require('./test-env.cjs');
function near(a, b, epsilon = 1e-7) {
  assert.ok(Math.abs(a - b) <= epsilon, a + ' vs ' + b + ' ± ' + epsilon);
}
const blank = (g = 0) => new Experiment(A.paper({ h: 0, balls: [], g, plan: !g }));
function run(r, t) {
  assert.equal(P.layoutError(r.level, r.world), '');
  r.start();
  r.seek(Math.round(t / P.dt));
  return r.sim;
}
function oscillator(k, c, rest = 3) {
  const r = blank(), l = r.level;
  const a = A.pin(l, 0, 0), b = A.addBall(l, 4, 0);
  b.guide = 0;
  if (k) Object.assign(A.connect(l, 'spring', a, b), { k, rest });
  if (c) A.connect(l, 'damper', a, b).c = c;
  return r;
}
test('undamped oscillator agrees with the period, force sign and energy on both sides', () => {
  const r = oscillator(16, 0);
  run(r, 10);
  for (const s of r.poses) {
    const x = Math.cos(4 * s.t), v = -4 * Math.sin(4 * s.t);
    near(s.x, 3 + x, 0.0008);
    near(s.vx, v, 0.00002);
    near(s.y, 0);
    near(s.vx ** 2 / 2 + 8 * (s.x - 3) ** 2, 8, 0.006);
    near(Measures.axial(r, s, r.level.links[0]).force, 16 * (s.x - 3));
  }
});
test('parallel dashpot and spring reproduce underdamped, critical and overdamped solutions', () => {
  for (const c of [2, 8, 10]) {
    const r = oscillator(16, c);
    run(r, 3);
    let energy = 8;
    for (const s of r.poses.slice(1)) {
      const t = s.t, w = Math.sqrt(15);
      const u = c === 2 ? Math.exp(-t) * (Math.cos(w * t) + Math.sin(w * t) / w)
        : c === 8 ? (1 + 4 * t) * Math.exp(-4 * t) : (4 * Math.exp(-2 * t) - Math.exp(-8 * t)) / 3;
      near(s.x, 3 + u, 0.0006);
      near(s.axial.j2.force, c * s.vx);
      const next = s.vx ** 2 / 2 + 8 * (s.x - 3) ** 2;
      assert(next <= energy + 1e-7);
      energy = next;
    }
  }
});
test('a dashpot has no restoring force or transverse drag; large damping does not reverse velocity', () => {
  const r = oscillator(0, 2000);
  const b = r.level.balls[0];
  b.m = 0.1;
  b.v = 4;
  const s = run(r, 0.5);
  near(s.vx, 0);
  near(s.x, 4 + b.m * b.v / 2000, 1e-12);
  assert(r.poses.every((p) => p.vx >= -1e-14 && p.x >= 4));
  const q = oscillator(0, 50);
  const ball = q.level.balls[0];
  delete ball.guide;
  ball.v = 5;
  ball.angle = 90;
  const u = run(q, P.dt);
  near(u.vy, 5, 0.00001);
  near(u.x, 4, 0.00001);
});
test('free sockets exchange equal and opposite impulses, including torques at an off-centre bar seat', () => {
  const r = blank(), l = r.level;
  const bar = Motors.bar(1, { x: -2, y: 0 }, { x: 2, y: 0 });
  bar.mass = 2;
  r.world.lines.push(bar);
  const b = A.addBall(l, 2, 3, 3);
  const j = A.connect(l, 'spring', { rod: 1, t: 1 }, b, [], r.world);
  near(j.rest, 3);
  Object.assign(j, { rest: 2, k: 12 });
  A.connect(l, 'damper', { rod: 1, t: 1 }, b, [], r.world).c = 1;
  run(r, 3);
  const I = 2 * (16 + (2 * P.rubberRadius) ** 2) / 12;
  near(r.poses[1].rotors[1].speed * I / P.dt, 24, 0.1);
  for (const s of r.poses.slice(1)) {
    const d = s.rotors[1];
    near(3 * s.vx + 2 * d.vx, 0);
    near(3 * s.vy + 2 * d.vy, 0);
    near(3 * (s.x * s.vy - s.y * s.vx) + 2 * (d.x * d.vy - d.y * d.vx) + I * d.speed, 0);
  }
});
test('symmetric suspension balances weight and remains level on both ends', () => {
  const r = blank(10), l = r.level;
  const beam = Motors.bar(4, { x: -3, y: 3 }, { x: 3, y: 3 });
  beam.mass = 4;
  r.world.lines.push(beam);
  for (const t of [0, 1]) {
    const pin = A.pin(l, t ? 3 : -3, 6);
    Object.assign(A.connect(l, 'spring', pin, { rod: 4, t }, [], r.world), { rest: 2, k: 20 });
  }
  const s = run(r, 3);
  near(s.rotors[4].y, 3);
  near(s.rotors[4].turn, 0);
  near(s.axial.j1.force, 20);
  near(s.axial.j2.force, 20);
});
test('a pin-ended strut preserves pendulum energy even in compression and across many swings', () => {
  for (const angle of [4, 75, 110]) {
    const r = blank(10), l = r.level, a = angle * Math.PI / 180, h = 2 * (1 - Math.cos(a));
    const p = A.pin(l, 0, 4), b = A.addBall(l, 2 * Math.sin(a), 4 - 2 * Math.cos(a));
    A.connect(l, 'strut', p, b);
    run(r, 15);
    if (angle > 90) assert(r.poses[1].axial.j1.force < 0);
    // The complete elliptic integral K(sin(a/2)) equals π / (2 AGM(1, cos(a/2))).
    // Compare successive crossings in one direction, not the small-angle period.
    let x = 1, y = Math.cos(a / 2);
    for (let i = 0; i < 6; i++) [x, y] = [(x + y) / 2, Math.sqrt(x * y)];
    const period = 2 * Math.PI * Math.sqrt(2 / 10) / x;
    const crossings = [];
    for (let i = 1; i < r.poses.length; i++) {
      const u = r.poses[i - 1], v = r.poses[i];
      if (u.x > 0 && v.x <= 0) crossings.push(u.t + P.dt * u.x / (u.x - v.x));
    }
    assert(crossings.length >= 4);
    for (let i = 1; i < crossings.length; i++)
      near(crossings[i] - crossings[i - 1], period, 0.002);
    for (const s of r.poses.slice(1)) {
      near(s.axial.j1.length, 2, 1e-8);
      near(((s.vx ** 2 + s.vy ** 2) / 2 + 10 * (s.y - 2)) / (10 * h), 1, 0.002);
    }
  }
});
test('a rotating strut carries the centripetal force from the first tick, including a parallel preload', () => {
  for (const speed of [2, 10]) for (const preload of [false, true]) {
    const r = blank(), l = r.level;
    const p = A.pin(l, 0, 0), b = A.addBall(l, 2, 0, 1);
    b.v = speed;
    b.angle = 90;
    A.connect(l, 'strut', p, b);
    if (preload) {
      A.connect(l, 'damper', b, p).c = 2000;
      Object.assign(A.connect(l, 'spring', p, b), { k: 8, rest: 2.25 });
    }
    run(r, 1);
    for (const { axial: f, vx, vy } of r.poses.slice(1)) {
      near(Math.hypot(vx, vy), speed, 0.00001);
      if (preload) {
        near(f.j2.force, 0);
        near(f.j3.force, -2);
      }
      near(f.j1.force + (f.j3?.force ?? 0), speed ** 2 / 2, 0.00005);
    }
  }
});
test('a free double pendulum starts with the acceleration from the two coupled equations', () => {
  const r = blank(10), l = r.level;
  const p = A.pin(l, 0, 5), a = A.addBall(l, 2, 5), b = A.addBall(l, 2, 3);
  A.connect(l, 'strut', p, a);
  A.connect(l, 'strut', a, b);
  const s = run(r, P.dt);
  near(s.vy / P.dt, -10, 1e-4);
  near(s.others[0].vy / P.dt, -10, 1e-4);
  // The right angle at release would be preserved by a welded frame.
  assert.equal(s.frameTurn, undefined);
  r.seek(480);
  const first = r.at('A'), other = r.at('B');
  assert(Math.abs(first.x * (other.x - first.x) + (first.y - 5) * (other.y - first.y)) > 0.1);
});
test('an oblique ideal slider constrains only normal motion and feels the correct downhill acceleration', () => {
  const r = blank(10), l = r.level;
  const b = A.addBall(l, 0, 5);
  b.guide = -30;
  const s = run(r, 1);
  near(s.vx, 5 * Math.cos(Math.PI / 6));
  near(s.vy, -2.5);
  near(s.y - 5, -s.x / Math.sqrt(3));
});
function driveTrain(torque = 1) {
  const r = blank(), l = r.level;
  const a = G.add(l, 0, 0, 24), b = G.add(l, 3, 0, 12);
  r.world.motors.push(Motors.drive(1, a.id, 120, torque));
  r.nextId = 2;
  return { r, l, a, b };
}
test('the driver sees reflected inertia; angular speed, work and rotation sign follow the tooth ratio', () => {
  const { r, a, b } = driveTrain();
  assert(r.playable);
  const s = run(r, 1), u = s.gears.g1, v = s.gears.g2;
  near(u.speed, 1 / (G.inertia(a) + 4 * G.inertia(b)));
  near(v.speed, -2 * u.speed);
  near(2 * u.turn + v.turn, 0);
  near((G.inertia(a) * u.speed ** 2 + G.inertia(b) * v.speed ** 2) / 2, u.turn, 3e-5);
  near(s.motors[1].torque, 1);
  near(Measures.columns(r).find((c) => c.key === 'g2_omega_rad_s').read(s), v.speed);
  r.world.motors[0] = { ...r.world.motors[0], enabled: false };
  r.change('motors');
  r.seek(960);
  near(r.sim.gears.g1.speed, u.speed);
  near(r.sim.gears.g2.speed, v.speed);
  near(r.sim.motors[1].torque, 0);
});
test('a train of unequal gears reflects the full inertia back to the motor', () => {
  const r = blank(), l = r.level;
  let x = 0, previous = 0;
  for (let i = 0; i < 12; i++) {
    const teeth = [24, 12, 18, 10][i % 4];
    x += previous + teeth / 12;
    G.add(l, x, 0, teeth, 1 + 0.33 * i);
    previous = teeth / 12;
  }
  r.world.motors.push(Motors.drive(1, 'g1', 120, 1));
  const reflected = l.gears.reduce((sum, g) => sum + (24 / g.teeth) ** 2 * G.inertia(g), 0);
  const s = run(r, 1);
  for (const [i, g] of l.gears.entries()) {
    const ratio = (-1) ** i * 24 / g.teeth;
    near(s.gears[g.id].speed, ratio / reflected);
    near(s.gears[g.id].turn, s.gears.g1.turn * ratio);
  }
});
test('changing the middle gear preserves the powered shaft, branch bearings and each mesh', () => {
  const { r, l, a, b } = driveTrain();
  const c = G.add(l, 5, 0, 12), top = G.add(l, 3, 2, 12);
  const other = G.add(l, 18, 0, 12);
  for (const n of [18, 9, 24]) {
    assert(G.resize(l, b, n, r.world.motors));
    near(a.x, 0);
    near(b.x, 2 + n / 12);
    near(c.x, 3 + 2 * n / 12);
    near(top.x, b.x);
    near(top.y, 1 + n / 12);
    near(other.x, 18);
    assert.equal(G.pairs(l).length, 3);
    assert.equal(A.issue(l), '');
  }
  assert(G.resize(l, a, 18, r.world.motors));
  near(a.x, 0);
  const s = run(r, 1);
  near(s.gears.g3.speed, 1.5 * s.gears.g1.speed);
  near(s.gears.g4.speed, s.gears.g3.speed);
  near(s.gears.g5.speed, 0);
});
test('an even loop keeps all four external contacts when a gear is resized', () => {
  const r = blank(), l = r.level;
  const gears = [[0, 0], [2, 0], [2, 2], [0, 2]].map(([x, y]) => G.add(l, x, y, 12));
  r.world.motors.push(Motors.drive(1, 'g1', 120, 1));
  assert(G.resize(l, gears[1], 18, r.world.motors));
  assert.equal(G.pairs(l).length, 4);
  const s = run(r, 1);
  for (const [a, b] of G.pairs(l))
    near(s.gears[a.id].turn * G.radius(a) + s.gears[b.id].turn * G.radius(b), 0);
});
test('a weight on an eccentric crank slows both gears; detaching the mesh releases the second gear', () => {
  const { r, l } = driveTrain();
  const b = A.addBall(l, 4, 0, 3);
  b.mount = { gear: 'g2', t: 1, angle: 0 };
  const s = run(r, 1);
  near(s.gears.g1.speed, 1 / (4 + 4 * (1 + 3)), 1e-5);
  const q = driveTrain();
  q.b.x += 0.1;
  const detached = run(q.r, 1);
  near(detached.gears.g2.speed, 0);
  near(detached.gears.g1.speed, 0.25);
});
test('a horizontal rack rolls without slip; a force at its hub drives both rotation and translation', () => {
  const r = blank(), l = r.level;
  const wheel = G.add(l, 0, 1, 12, 3);
  wheel.rack = true;
  const axle = { gear: wheel.id, t: 0, angle: 0 };
  Object.assign(A.connect(l, 'spring', axle, A.pin(l, 4, 1)), { k: 4.5, rest: 3 });
  const s = run(r, 1), p = s.gears.g1;
  near(p.travel, 1 - Math.cos(1), 0.0002);
  near(p.speed, -Math.sin(1), 0.00001);
  near(p.turn + p.travel, 0);
  near(R.point(l, r.world, axle, s).x, p.travel);
});
test('a rolling wheel and moving pulley agree with the coupled equation of motion and tension', () => {
  // The rope leaves the axle horizontally, goes over the fixed pulley,
  // under the load, and up to the ceiling. The load drops x/2 as the
  // axle rolls right by x. M = wheel mass + I/R² + load mass / 4.
  const g = 9.81, loadMass = 4, wheelMass = 2, k = 16;
  const M = 1.5 * wheelMass + loadMass / 4;
  const equilibrium = loadMass * g / (2 * k), w2 = k / M;
  for (const c of [0, 4, 16, 20]) {
    const r = blank(g), l = r.level;
    // Match the guide's coordinates. Its height scale starts at the floor.
    const y = 9 - P.radius;
    const wheel = G.add(l, 0, y, 12, wheelMass);
    wheel.rack = true;
    const axle = { gear: wheel.id, t: 0, angle: 0 };
    const load = A.addBall(l, 8, y - 5, loadMass);
    load.guide = 90;
    const fixed = A.addWheel(l, 6, y - 1, 1), moving = A.addWheel(l, 8, y - 5, 1);
    moving.hub = load.id;
    const rope = A.connect(l, 'rope', axle, A.pin(l, 9, y - 1),
      [{ id: fixed.id, side: -1 }, { id: moving.id, side: 1 }], r.world);
    const wall = A.pin(l, -4, y);
    A.connect(l, 'spring', wall, axle, [], r.world).k = k;
    if (c) A.connect(l, 'damper', wall, axle, [], r.world).c = c;
    run(r, 15);
    // Independent step response of M x'' + c x' + k x = loadMass * g / 2.
    const a = c / (2 * M), h = w2 - a * a, b = Math.sqrt(Math.abs(h));
    let prev = 0;
    for (const s of r.poses.slice(1)) {
      const t = s.t, e = Math.exp(-a * t);
      const cos = !h ? 1 : h > 0 ? Math.cos(b * t) : Math.cosh(b * t);
      const sin = !h ? t : (h > 0 ? Math.sin(b * t) : Math.sinh(b * t)) / b;
      const x = equilibrium * (1 - e * (cos + a * sin)), v = equilibrium * w2 * e * sin;
      const p = s.gears[wheel.id];
      near(p.travel, x, 0.0005);
      near(-p.speed, v, 0.0004);
      near(p.travel, -p.turn);
      near(p.travel, 2 * (load.y - s.y));
      // The meter reports the average over the most recent solver tick.
      near(s.cords[rope.id].tension, loadMass / 2 * (g - (v - prev) / (2 * P.dt)), 0.005);
      prev = v;
    }
  }
});
test('gears snap to tangency and odd external loops are diagnosed before play', () => {
  const r = blank(), l = r.level;
  const a = G.add(l, 0, 0, 12), b = G.add(l, 2.04, 0, 12);
  Object.assign(b, G.snap(l, b, b, 0.1));
  near(b.x, 2);
  assert.equal(A.issue(l), '');
  G.add(l, 1, Math.sqrt(3), 12);
  assert.match(A.issue(l), /기어/);
  b.x = 1.9;
  assert.match(A.issue(l), /겹/);
  assert.equal(G.get(l, a.id), a);
});
test('harmonic force integrates to the expected impulse, including phase', () => {
  const r = blank(), b = A.addBall(r.level, 0, 0, 2);
  b.driveForce = { force: 12, angle: 90, hz: 1, phase: -90 };
  const s = run(r, 0.5);
  near(s.vx, 0);
  near(s.vy, 6 / Math.PI, 2e-6);
  near(s.y, 1.5 / Math.PI, 0.0004);
});
test('reversing q or B reverses the Lorentz rotation; magnetic field does no work', () => {
  for (const sign of [-1, 1]) {
    const r = blank(), b = A.addBall(r.level, 0, 0, 2);
    b.charge = sign * 2;
    b.v = 5;
    r.level.induction = 2;
    const s = run(r, 2);
    near(s.vx, 5 * Math.cos(4), 0.00001);
    near(s.vy, -sign * 5 * Math.sin(4), 0.00001);
    for (const p of r.poses) near(Math.hypot(p.vx, p.vy), 5, 1e-9);
  }
});
test('a finite magnetic strip bends a trajectory only between its edges, even for a substep crossing', () => {
  for (const width of [2, 0.001]) {
    for (const dir of [1, -1]) {
      const r = blank(), b = A.addBall(r.level, dir > 0 ? -2 : width + 2, 0, 2);
      b.charge = 1.5;
      b.angle = dir > 0 ? 0 : 180;
      b.v = 8;
      r.level.induction = 2;
      r.level.fieldBox = { x: 0, y: -2, width, height: 4 };
      const s = run(r, 0.9);
      const f = Measures.columns(r).find((c) => c.key === 'A_magnetic_y_N');
      near(f.read(r.poses[60]), 0);
      near(f.read(s), 0);
      if (width > 1) assert(dir * f.read(r.poses[160]) < -20);
      // Integrate m dvy = -q B dx along the full path across the strip.
      near(s.vy, -dir * width * 1.5, width < 1 ? 1e-6 : 0.002);
      near(Math.hypot(s.vx, s.vy), 8, 1e-8);
      near(s.vx, r.poses[340].vx, 1e-10);
    }
  }
});
test('duplication preserves mesh, crank offsets and separate springs; removal prunes just one assembly', () => {
  const { r, l, a } = driveTrain();
  const b = A.addBall(l, 4, 0, 3);
  b.mount = { gear: 'g2', t: 1, angle: 0 };
  const j = A.connect(l, 'spring', { gear: a.id, t: 0.75, angle: 90 }, b);
  const parts = R.cluster(l, r.world, j.id);
  assert.equal(parts.size, 5);
  const { scene, layout, ids } = R.duplicate(l, r.world, parts, 2, 13, 0);
  assert.equal(P.layoutError(scene, layout), '');
  assert.equal(G.pairs(scene).length, 2);
  assert.equal(scene.links[1].a.gear, ids.get(a.id));
  assert.equal(scene.balls[1].mount.gear, ids.get('g2'));
  assert.equal(layout.motors[1].target, ids.get(a.id));
  A.remove(scene, 'g1');
  Motors.prune(scene, layout);
  assert.equal(scene.links.length, 1);
  assert.equal(layout.motors.length, 1);
  A.remove(scene, ids.get('g2'));
  assert(!scene.balls[1].mount);
  assert(scene.balls[0].mount);
});
test('a live strut teleport is refused and removing a support invalidates its measurement', () => {
  const r = blank(), l = r.level;
  const bar = Motors.bar(1, { x: 0, y: 0 }, { x: 2, y: 0 });
  r.world.lines.push(bar);
  const b = A.addBall(l, 2, 3);
  const j = A.connect(l, 'strut', { rod: 1, t: 1 }, b, [], r.world);
  run(r, 0.2);
  assert.match(R.liveIssue(r, new Map([[1, { ...bar, y1: -1, y2: -1 }]])), /진자봉/);
  r.world.lines = [];
  r.change('lines');
  assert(!r.sim.axial[j.id]);
  r.seek(240);
  assert(!r.sim.axial[j.id]);
  R.prune(l, r.world);
  assert.equal(l.links.length, 0);
});
test('parallel springs and dashpots retain their individual forces and equivalent stiffness', () => {
  const r = blank(), l = r.level, p = A.pin(l, 0, 0), b = A.addBall(l, 4, 0, 2);
  b.v = 1.5;
  Object.assign(A.connect(l, 'spring', p, b), { k: 20, rest: 2 });
  Object.assign(A.connect(l, 'spring', b, p), { k: 60, rest: 3 });
  A.connect(l, 'damper', b, p).c = 2;
  A.connect(l, 'damper', p, b).c = 3;
  const s = run(r, 0.3);
  const equivalent = blank(), other = equivalent.level;
  const fixed = A.pin(other, 0, 0), load = A.addBall(other, 4, 0, 2);
  load.v = b.v;
  Object.assign(A.connect(other, 'spring', fixed, load), { k: 80, rest: 2.75 });
  A.connect(other, 'damper', fixed, load).c = 5;
  const q = run(equivalent, 0.3);
  near(s.x, q.x);
  near(s.vx, q.vx);
  near(s.axial.j1.force + s.axial.j2.force, q.axial.j1.force);
  near(s.axial.j3.force + s.axial.j4.force, q.axial.j2.force);
  near(Measures.axial(r, r.poses[0], l.links[2]).force, 3);
  near(Measures.axial(r, r.poses[0], l.links[3]).force, 4.5);
});
test('power reaches the far beam, tackle and roller only through the cross springs', () => {
  function trial(enabled, connected) {
    const o = practiceExamples().find((s) => s.name === '연결 실험실');
    if (!connected) o.level.links.splice(-6);
    o.world.motors[0].enabled = enabled;
    const r = new Experiment(o.level);
    r.world = o.world;
    run(r, 3);
    return r;
  }
  for (const connected of [false, true]) {
    const a = trial(true, connected), b = trial(false, connected);
    const diff = (id) => Math.hypot(a.at(id).x - b.at(id).x, a.at(id).y - b.at(id).y);
    const previous = Measures.capture(a, Measures.columns(a).find((c) => c.key === 'AC_y_m'));
    near(Measures.separation(b, b.sim, previous), connected ? 2.513449 : 0, 0.0001);
    assert(diff('N') > 0.1);
    for (const d of [diff('A'), diff('S'), diff('AC'), Math.abs(a.sim.gears.g3.travel - b.sim.gears.g3.travel)]) {
      if (connected) assert(d > 0.01);
      else near(d, 0, 0.0001);
    }
  }
});
test('a saved comparison ends at the cursor and reads past positions without retaining the trial', () => {
  const before = oscillator(16, 0), after = oscillator(4, 0);
  run(before, 1);
  before.seek(240);
  const ref = structuredClone(Measures.capture(before, Measures.columns(before).find((c) => c.key === 'A_y_m')));
  assert.equal(ref.samples.length, 241);
  run(after, 1);
  const end = after.poses[240];
  near(Measures.separation(after, end, ref), Math.abs(before.sim.x - end.x));
  assert.equal(Measures.separation(after, after.sim, ref), undefined);
  before.sim.x = 100;
  assert.notEqual(Measures.sample(ref, end).x, 100);
  const rows = Measures.csv(after, ref).trim().split('\r\n').map((row) => row.split(','));
  assert.equal(rows[0].length, new Set(rows[0]).size);
  const gap = rows[0].indexOf('A_gap_m');
  near(+rows[241][gap], Measures.separation(after, end, ref));
  assert.equal(rows[242][gap], '');
  assert.equal(rows[242][rows[0].indexOf('base_A_x_m')], '');
  after.level.plan = false;
  assert.equal(Measures.csv(after, ref), Measures.csv(after));
});
test('a force baseline uses the common time stamps and leaves readings across time jumps blank', () => {
  const r = oscillator(16, 0);
  run(r, 0.25);
  const ref = Measures.capture(r, Measures.columns(r).find((c) => c.key === 'j1_force_N'));
  assert.equal(ref.ball, false);
  ref.samples.splice(1, 118);
  assert.equal(Measures.sample(ref, r.poses[35]), undefined);
  near(Measures.sample(ref, r.sim).v, r.sim.axial.j1.force);
  const rows = Measures.csv(r, ref).trim().split('\r\n');
  assert.equal(rows[0].split(',').at(-1), 'base_j1_force_N');
  assert.equal(rows[36].split(',').at(-1), '');
  near(+rows.at(-1).split(',').at(-1), r.sim.axial.j1.force);
});
test('all stages of the coupled mechanisms run on the same physics clock, rewind and replay exactly', () => {
  for (const o of practiceExamples().filter((s) => s.level.links.some(C.has))) {
    const r = new Experiment(o.level);
    r.world = o.world;
    r.nextId = o.nextId;
    const s = run(r, 2);
    const trial = Experiment.replay(structuredClone(o.level), r.paper());
    trial.seek(960);
    assert.deepEqual(trial.sim, s);
    r.seek(240);
    r.seek(960);
    assert.deepEqual(r.sim, s);
    assert.equal(Object.keys(s.axial).length, o.level.links.filter(C.has).length);
    const csv = Measures.csv(r);
    assert(csv.includes('_force_N'));
    assert(csv.includes('_energy_J'));
    if (o.level.gears.length) assert(csv.includes('g1_omega_rad_s'));
    assert(!csv.includes('NaN'));
    if (o.name === '연결 실험실') {
      const group = R.cluster(o.level, o.world, o.level.balls[0].id);
      for (const key of ['balls', 'links', 'pins', 'wheels', 'gears'])
        assert(o.level[key].every((o) => group.has(o.id)), 'disconnected ' + key);
      assert(o.world.lines.every((o) => group.has(o.id)));
    }
  }
});
