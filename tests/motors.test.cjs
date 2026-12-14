const test = require('node:test'),
  assert = require('node:assert/strict');
const { Motors: M, Physics, Experiment, Assembly: A, questions } = require('./test-env.cjs');
const near = (a, b, e = 0.0001) => assert(Math.abs(a - b) < e, a + ' ≠ ' + b);
function stand(mass, pivot, tau = 4) {
  const level = A.paper({ h: 0, g: 0, balls: [A.ball('A', -6, 3)] });
  const r = new Experiment(level);
  const rod = M.bar(1, { x: 2, y: 4 }, { x: 6, y: 4 });
  rod.mass = mass;
  if (pivot != null) {
    rod.pivot = pivot;
    r.world.motors.push(M.drive(2, 1, 720, tau));
  }
  r.world.lines.push(rod);
  return r;
}
test('a plain rod falls, strikes the floor and never receives an implicit hinge or drive', () => {
  const r = stand(1, null);
  r.level.g = 10;
  r.start();
  r.seek(240);
  near(r.sim.rotors[1].y, 4 - 1.25, 0.002);
  near(r.sim.rotors[1].speed, 0);
  r.seek(670);
  assert(r.sim.rotors[1].y > 0.6);
  r.seek(2500);
  near(r.sim.rotors[1].y, Physics.rubberRadius - Physics.radius, 0.003);
  assert(!r.sim.motorUsed);
});
test('load, shaft displacement and torque give the predicted initial angular acceleration', () => {
  for (const pivot of [0, 0.25, 0.5, 0.79, 1])
    for (const m of [0.4, 1, 5]) {
      const r = stand(m, pivot);
      r.start();
      r.seek(120);
      const I = m * ((16 + 0.28 ** 2) / 12 + (4 * pivot - 2) ** 2);
      near(r.sim.rotors[1].speed, (4 * 0.25) / I, 0.001);
      near(r.sim.motors[2].torque, 4);
      const p = Physics.pose(r.world.lines[0], r.sim);
      near(p.x1 + (p.x2 - p.x1) * pivot, 2 + 4 * pivot);
      near(p.y1 + (p.y2 - p.y1) * pivot, 4);
    }
});
test('a motor drives an imported problem using its actual weighted moment of inertia', () => {
  for (const load of [1, 2, 6]) {
    const l = A.fromQuestion(questions.find((q) => q.no === 4));
    l.balls[1].m = load;
    const r = new Experiment(l);
    r.world.motors.push(M.drive(3, 'j1', -180, 24));
    r.start();
    r.seek(240);
    near(r.ball.angularSpeed, ((12 - 24) * 0.5) / (4 + load));
    near(r.ball.motors[3].torque, -24);
    assert.equal(r.ball.motorUsed, true);
    near(Math.hypot(r.ball.x - r.ball.others[0].x, r.ball.y - r.ball.others[0].y), 3);
  }
});
test('a powered brake stops the rod whereas disconnecting the exact same motor preserves angular momentum', () => {
  const r = stand(1, 0.5, 24);
  r.world.motors[0].spin = 90;
  r.start();
  r.seek(240);
  near(r.ball.motors[2].speed, Math.PI / 2);
  r.world.motors[0].enabled = false;
  r.change('motors');
  r.seek(480);
  near(r.ball.rotors[1].speed, Math.PI / 2);
  near(r.ball.motors[2].torque, 0);
  r.seek(240);
  r.world.motors[0].enabled = true;
  r.world.motors[0].spin = 0;
  r.change('motors');
  r.seek(480);
  near(r.ball.rotors[1].speed, 0);
  const end = structuredClone(r.ball);
  r.seek(100);
  r.seek(480);
  assert.deepEqual(r.ball, end);
});
test('a frame gets only one motor, and deleting a joint removes the orphan', () => {
  const l = A.paper(),
    b = A.addBall(l, -3, 4),
    c = A.addBall(l, -1, 4);
  const j = A.connect(l, 'rod', l.balls[0], b);
  j.axis = 0.5;
  const j2 = A.connect(l, 'rod', b, c);
  const w = { motors: [M.drive(1, j.id), M.drive(2, j2.id)] };
  M.prune(l, w);
  assert.equal(w.motors.length, 1);
  assert.equal(M.mounted(l, w, j2.id).id, 1);
  A.remove(l, j.id);
  M.prune(l, w);
  assert.equal(w.motors.length, 0);
});
test('the motor cannot force a rod through a static stop', () => {
  const r = stand(1, 0.5, 150);
  r.world.lines.push({ id: 4, x1: 5, y1: 5, x2: 7, y2: 5, e: 0, mu: 0.2 });
  r.start();
  for (let i = 0; i < 580; i++) {
    r.step();
    assert(r.sim.rotors[1].turn < 0.5);
  }
  near(r.ball.motors[2].speed, 0, 0.001);
  near(r.ball.motors[2].torque, 150);
});
test('a drawing with rods only runs without placeholder balls, can be replayed and cleared', () => {
  const r = new Experiment(A.paper({ h: 0, balls: [], observe: null }));
  assert(!r.playable);
  const rod = M.bar(1, { x: 2, y: 4 }, { x: 5, y: 4 });
  rod.pivot = 0;
  r.world.lines.push(rod);
  r.world.motors.push(M.drive(2, 1));
  assert(r.playable);
  r.start();
  r.seek(400);
  assert.equal(r.points().length, 0);
  assert.equal(r.trace.length, 0);
  assert(r.ball.angularSpeed > 0);
  const original = structuredClone(r.sim);
  r.seek(0);
  r.seek(400);
  assert.deepEqual(r.sim, original);
  r.world.lines = [];
  M.prune(r.level, r.world);
  r.change();
  r.seek(600);
  assert(!Object.keys(r.sim.rotors).length);
  assert(!r.playable);
});
test('changing the mass of a disconnected rotating bar conserves angular momentum', () => {
  const r = stand(1, 0.5, 24);
  r.world.motors[0].spin = 180;
  r.start();
  r.seek(240);
  r.world.motors[0].enabled = false;
  r.change('motors');
  r.seek(300);
  const { speed, turn } = r.sim.rotors[1];
  near(speed, Math.PI);
  r.world.lines[0].mass = 2;
  r.change('lines');
  r.seek(301);
  near(r.sim.rotors[1].speed, speed * 0.5);
  near(r.sim.rotors[1].turn, turn + speed * 0.5 * Physics.dt);
});
test('friction and drive limits act independently on an attached frame', () => {
  const l = A.fromQuestion(questions.find((q) => q.no === 4));
  l.balls[0].drive = 0;
  const r = new Experiment(l);
  r.world.motors.push(M.drive(3, 'j1', 360, 2));
  r.world.patches.push({ strength: 0.6, size: 6, points: [[4, 3]] });
  r.start();
  r.seek(240);
  near(r.sim.angularSpeed, 0);
  assert(r.sim.roughUsed);
  r.world.patches.length = 0;
  r.change('patches');
  r.seek(480);
  near(r.sim.angularSpeed, 1 / 6, 0.0005);
});
