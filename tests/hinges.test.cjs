const test = require('node:test');
const assert = require('node:assert/strict');
const { Assembly: A, Experiment, Motors: M, Physics: P, Rigging: R, Hinges: H } = require('./test-env.cjs');
const near = (a, b, eps = 1e-6) => assert(Math.abs(a - b) < eps, a + ' vs ' + b);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const bar = (id, x, y, x2, y2) => M.bar(id, { x, y }, { x: x2, y: y2 });
function pendulum(g = 10) {
  const r = new Experiment(A.paper({ balls: [], h: 0, g }));
  r.world.lines = [
    { ...bar(1, -2, 7, 0, 7), pivot: 0 },
    { ...bar(2, 0, 7, 2, 7), pivot: 0, parent: 1, seat: 1 },
  ];
  r.nextId = 3;
  return r;
}
function checkHub(r) {
  const a = P.pose(r.world.lines.find((o) => o.id === 1), r.sim);
  const b = P.pose(r.world.lines.find((o) => o.id === 2), r.sim);
  near(distance(H.at(a, b.seat), H.at(b, b.pivot)), 0, 0.00001);
}
function balance(right = 1) {
  const r = new Experiment(A.paper({ balls: [], h: 0, g: 10 }));
  r.world.lines.push({ ...bar(1, -2, 5, 2, 5), pivot: 0.5, mass: 1 });
  r.nextId = 2;
  for (const [t, m] of [[0.25, 2], [1, right]]) {
    const b = A.addBall(r.level, 0, 0, m);
    b.mount = { rod: 1, t };
  }
  H.positionLoads(r.level, r.world);
  assert.equal(P.layoutError(r.level, r.world), '');
  return r;
}
test('turning either arm keeps the same fulcrum and both lever lengths', () => {
  for (const t of [0, 0.25, 0.5, 0.83, 1]) {
    const o = { ...bar(1, -1, 3, 3, 3), pivot: t };
    const hub = H.at(o, t);
    for (const grab of [0, 1]) {
      if (grab === t) continue;
      const from = H.at(o, grab);
      const to = { x: hub.x, y: hub.y + (grab > t ? 2 : -2) };
      const turned = H.swing(o, from, to);
      near(distance(H.at(turned, t), hub), 0);
      near(distance(H.at(turned, 0), hub), t * 4);
      near(distance(H.at(turned, 1), hub), (1 - t) * 4);
      near(turned.y2 - turned.y1, 4);
      assert.equal(H.swing(o, from, hub), o);
    }
  }
});

test('weights on the bar contribute both gravitational torque and point-mass inertia', () => {
  for (const m of [1, 2, 0.5]) {
    const r = balance(m);
    r.start();
    r.seek(12);
    const inertia = (4 ** 2 + (2 * P.rubberRadius) ** 2) / 12 + 2 + 4 * m;
    near(r.sim.rotors[1].speed / r.sim.t, (2 - 2 * m) * 10 / inertia, 0.0002);
    r.seek(480);
    for (const b of r.level.balls)
      near(distance(H.at(P.pose(r.world.lines[0], r.sim), b.mount.t), r.at(b.id)), 0, 1e-5);
    if (m === 1) near(r.sim.rotors[1].turn, 0);
  }
});

test('a mounted weight can carry a rope, follow a move and fall freely on release', () => {
  const r = balance();
  const l = r.level;
  const c = A.addBall(l, 2, 2, 1);
  const rope = A.connect(l, 'rope', l.balls[1], c);
  assert.deepEqual([...R.cluster(l, r.world, rope.id)].sort(), [1, 'A', 'B', 'C', 'j1']);
  const { scene, layout } = R.translate(l, r.world, R.cluster(l, r.world, rope.id), 2, 1);
  assert.equal(P.layoutError(scene, layout), '');
  assert(!r.blocked('lines', r.world.lines[0]));
  const before = r.snapshot();
  const moved = structuredClone(r.world);
  moved.lines[0].x2 = 4;
  near(H.preview(l, moved).balls[1].x, 4);
  assert.deepEqual(r.snapshot(), before);
  r.start();
  r.seek(60);
  assert(r.sim.cords.j1.tension > 0);
  const early = structuredClone(r.sim);
  r.world.lines.length = 0;
  r.change('lines');
  r.seek(120);
  near(r.at('A').vy, early.vy - 1.25, 0.00001);
  const replay = Experiment.replay(l, r.paper());
  replay.seek(120);
  assert.deepEqual(replay.sim, r.sim);
  R.prune(l, r.world);
  assert(l.balls.every((b) => !b.mount));
  assert.equal(l.links[0].id, rope.id);
});
test('turning or resizing an off-centre bar keeps its fulcrum and follows the grabbed tip', () => {
  const o = { ...bar(1, 0, 4, 4, 4), pivot: 0.25 };
  const pivot = H.at(o, o.pivot);
  for (const first of [true, false]) {
    const p = { x: 1, y: 5.5 };
    const free = H.tip(o, p, first);
    near(distance(H.at(free, first ? 0 : 1), p), 0);
    near(distance(H.at(free, o.pivot), pivot), 0);
    const locked = H.tip({ ...o, keepLength: true }, p, first);
    near(distance(H.at(locked, 0), H.at(locked, 1)), 4);
    near(distance(H.at(locked, o.pivot), pivot), 0);
  }
  near(distance(H.at(H.shape(o, Math.PI / 4, 10), o.pivot), pivot), 0);
});
test('two identical rods released horizontally reproduce the double pendulum mass matrix', () => {
  const r = pendulum();
  // Absolute angles. Kinetic energy contains the cross term 2 cos(θ1 - θ2) ω1 ω2.
  const I = (4 + (2 * P.rubberRadius) ** 2) / 12;
  const m11 = I + 5, m22 = I + 1, det = m11 * m22 - 4;
  assert(P.canStart(r.level, r.world));
  r.start();
  r.seek(1);
  near(r.sim.rotors[1].speed / P.dt, (-30 * m22 + 20) / det);
  near(r.sim.rotors[2].speed / P.dt, (-10 * m11 + 60) / det);
  for (let i = 1; i <= 2400; i++) {
    r.step();
    checkHub(r);
    const a = P.pose(r.world.lines[0], r.sim);
    near(distance(H.at(a, 0), { x: -2, y: 7 }), 0, 0.00001);
  }
});
test('a motor between free arms produces equal opposite torques and measures relative speed', () => {
  const r = pendulum(0);
  delete r.world.lines[0].pivot;
  r.world.motors.push(M.drive(3, 2, 180, 0.6));
  r.world.lines.reverse();
  r.start();
  r.seek(1);
  const I = (4 + (2 * P.rubberRadius) ** 2) / 12;
  near(r.sim.rotors[1].speed / P.dt, -0.6 / I);
  near(r.sim.rotors[2].speed / P.dt, 0.6 / I);
  near(r.sim.motors[3].torque, 0.6);
  r.seek(290);
  checkHub(r);
  const { 1: a, 2: b } = r.sim.rotors;
  near(a.vx + b.vx, 0);
  near(a.vy + b.vy, 0);
  near(r.sim.motors[3].speed, b.speed - a.speed);
});
test('a compound arm lifts a load through an overhead pulley and survives edits and replay', () => {
  const r = pendulum(), l = r.level;
  const b = A.addBall(l, 4, 7, 2);
  const w = A.addWheel(l, 3, 11, 1);
  const rope = A.connect(l, 'rope', { rod: 2, t: 1 }, b, [w]);
  r.world.motors.push(M.drive(3, 2, -60, 1));
  assert.equal(P.layoutError(l, r.world), '');
  r.start();
  r.seek(80);
  checkHub(r);
  assert(r.sim.cords[rope.id].tension > 0);
  // Replace the parent body without replacing the child or the material point on it.
  r.world.lines[0] = { ...r.world.lines[0], pivot: null };
  r.change('lines');
  r.seek(190);
  checkHub(r);
  const together = structuredClone(r.sim);
  r.world.lines.shift();
  M.prune(l, r.world);
  r.change();
  assert.equal(r.world.motors.length, 0);
  assert.equal(r.world.lines[0].parent, undefined);
  assert.equal(r.world.lines[0].pivot, undefined);
  r.seek(340);
  assert(r.sim.cords[rope.id]);
  const copy = Experiment.replay(l, r.paper());
  copy.seek(340);
  assert.deepEqual(copy.sim, r.sim);
  copy.seek(190);
  assert.deepEqual(copy.sim.rotors[2], together.rotors[2]);
});
test('the hinge tree realigns descendants in either order and rejects cycles and unrelated overlap', () => {
  const r = pendulum();
  const [a, b] = r.world.lines;
  const c = { ...bar(3, 2, 7, 2, 9), pivot: 0, parent: 2, seat: 1 };
  const layout = H.align([c, b, { ...a, x2: 2 }]);
  near(layout[1].x1, 2);
  near(layout[0].x1, 4);
  assert.equal(H.issue(layout), '');
  assert.equal(H.family(layout, 2).size, 3);
  assert.match(H.issue([{ ...a, parent: 2, seat: 0 }, b]), /막대/);
  assert.match(H.issue([a, { ...b, seat: 0.65 }]), /떨어져/);
  assert(P.clearance(r.level, [a, b], []));
  assert(!P.clearance(r.level, [a, H.release(b)], []));
  assert(!P.clearance(r.level, [a, b, bar(4, 1, 6, 1, 8)], []));
  assert.equal(b.x1, 0);
});
test('dragging a strand moves a whole connected graph once, preserving unrelated objects and undo', () => {
  const r = pendulum(), l = r.level;
  const [a, b] = r.world.lines;
  const w = A.addWheel(l, 2, 7, 1), top = A.addWheel(l, 4, 11, 1);
  w.hub = { rod: b.id, t: 1 };
  const peg = A.pin(l, 1, 11);
  const mass = A.addBall(l, 5, 7);
  const cord = A.connect(l, 'rope', peg, mass, [w, top]);
  A.connect(l, 'rope', mass, { rod: a.id, t: 0 });
  const extra = A.addBall(l, -10, 1);
  r.world.motors.push(M.drive(3, 2));
  const parts = R.cluster(l, r.world, cord.id);
  assert.deepEqual(parts, new Set([1, 2, 3, 'w1', 'w2', 'j1', 'j2', 'A', 'p1']));
  const before = r.snapshot();
  const { scene, layout } = R.translate(l, r.world, parts, 2.4, -0.6);
  assert.equal(P.layoutError(scene, layout), '');
  assert.deepEqual(A.get(scene, extra.id), extra);
  near(R.center(scene, layout, scene.wheels[0]).x, 4.4);
  near(M.bearing(scene, layout, 2).y, 6.4);
  near(R.design(scene, layout, cord).length, R.design(l, r.world, cord).length);
  assert.deepEqual(r.snapshot(), before);
  r.remember(before);
  Object.assign(l, scene);
  Object.assign(r.world, layout);
  r.restore(true);
  assert.deepEqual(r.snapshot(), before);
});
test('a test run keeps drawing history separate from film edits', () => {
  const r = pendulum(), l = r.level;
  r.remember(r.snapshot());
  r.world.lines[0].mass = 3;
  r.start();
  r.seek(20);
  r.world.lines[0].mass = 5;
  r.change('lines');
  r.seek(40);
  const next = new Experiment(l);
  next.world = structuredClone(r.world);
  next.restoreDrawingHistory(r);
  next.restore(true);
  near(next.world.lines[0].mass, 3);
  next.restore(true);
  near(next.world.lines[0].mass, 1);
  next.restore(false);
  next.restore(false);
  near(next.world.lines[0].mass, 5);
});
