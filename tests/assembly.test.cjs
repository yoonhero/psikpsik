const test = require('node:test'),
  assert = require('node:assert/strict');
const { Experiment, Assembly: A, Physics: P, questions } = require('./test-env.cjs');
const close = (a, b, t = 0.003) => assert(Math.abs(a - b) < t, a + ' vs ' + b);
function scene() {
  return A.paper({ balls: [], h: 0, g: 0, groundE: 1 });
}
function run(l) {
  const r = new Experiment(l);
  assert.equal(P.layoutError(A.design(l), r.world), '');
  r.start();
  return r;
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
test('all exam setups can be copied as ungraded, editable experiments with the original dimensions', () => {
  for (const q of questions) {
    const original = structuredClone(q);
    const copy = A.fromQuestion(q);
    assert(copy.free);
    assert.equal(copy.source, q.no);
    const lab = run(copy),
      exam = run(q);
    exam.seek(3000);
    assert(exam.done);
    // A scored shot stops at first contact, partway through a physics tick.
    // Compare the last complete step, then compare the exact interpolated hits.
    const final = exam.tick;
    if (!q.duration) exam.seek(final - 1);
    lab.seek(exam.tick);
    for (const id of copy.balls.map((b) => b.id)) {
      const a = lab.at(id),
        b = exam.at(id);
      close(a.x, b.x, 1e-7);
      close(a.y, b.y, 1e-7);
      if (q.duration) {
        close(a.vx, b.vx);
        close(a.vy, b.vy);
      }
    }
    lab.seek(final);
    exam.seek(final);
    assert.deepEqual(lab.ball.hits, exam.ball.hits);
    assert(!lab.done);
    copy.balls[0].m = 7.25;
    assert.deepEqual(q, original);
  }
});
test('three unequal masses collide in sequence, preserving momentum and energy', () => {
  const l = scene();
  l.balls = [A.ball('A', 1, 2, 2, 6), A.ball('B', 4, 2), A.ball('C', 8, 2, 3)];
  const r = run(l);
  r.seek(600);
  const p = r.points();
  assert.equal(r.ball.pairHits, 3); // A and B meet again after B rebounds from the heavier C.
  close(
    p.reduce((sum, v, i) => sum + l.balls[i].m * v.vx, 0),
    12,
  );
  close(
    p.reduce((sum, v, i) => sum + l.balls[i].m * v.vx ** 2, 0),
    72,
  );
  assert.equal(r.trace.at(-1).length, 6);
  const old = structuredClone(r.at('C'));
  r.seek(300);
  close(r.at('C').x, 8);
  r.seek(600);
  assert.deepEqual(r.at('C'), old);
});
test('a rope lets the masses approach, then pulls them together without pushing', () => {
  const l = scene(),
    a = A.addBall(l, 0, 3),
    b = A.addBall(l, 2, 3);
  a.v = 3;
  A.connect(l, 'rope', a, b);
  const r = run(l);
  r.seek(120);
  close(r.ball.vx, 3);
  close(r.at('B').vx, 0);
  r.seek(520);
  close(distance(...r.points()), 2);
  close(r.ball.vx, 1.5);
  close(r.at('B').vx, 1.5);
});
test('a slack cord catches a falling weight, and its maximum length remains bounded', () => {
  const l = scene();
  l.g = 10;
  const a = A.addBall(l, 3, 5),
    o = A.pin(l, 3, 7);
  A.connect(l, 'rope', o, a).slack = 1.5;
  const r = run(l);
  r.seek(192);
  close(r.ball.y, 4.2);
  for (let k = 0; k < 1200; k++) {
    r.step();
    assert(distance(o, r.ball) <= 3.501);
  }
  close(r.ball.y, 3.5);
  close(r.ball.vy, 0);
});
test('several bars form a rigid frame rotating under an off-center impulse on the third weight', () => {
  const l = scene(),
    a = A.addBall(l, -1, 4),
    b = A.addBall(l, 2, 4, 2),
    c = A.addBall(l, 2, 6);
  A.connect(l, 'rod', a, b).axis = 1 / 3;
  A.connect(l, 'rod', b, c);
  const r = run(l);
  r.addKick(0, 4, 'C');
  r.seek(360);
  close(r.ball.angularSpeed, 8 / 17);
  close(distance(r.ball, r.at('C')), Math.sqrt(13));
  close(distance(r.at('C'), { x: 0, y: 4 }), Math.sqrt(8));
  r.seek(r.removeKick());
  close(r.ball.angularSpeed, 0);
});
test('separate pendulums can share one axis without sharing their angular velocity', () => {
  const l = scene(),
    a = A.addBall(l, -1, 5),
    b = A.addBall(l, 4, 5),
    p = A.pin(l, 1, 5);
  A.connect(l, 'rod', a, p);
  A.connect(l, 'rod', p, b);
  const r = run(l);
  r.addKick(0, -2, 'A');
  r.seek(200);
  close(r.ball.omega, 1);
  close(r.at('B').omega, 0);
});
test('copying a fixed pulley does not hard-code the ratio of its masses', () => {
  const l = A.fromQuestion(questions.find((q) => q.no === 3));
  l.balls[1].m = 4;
  l.links[0].height += 1;
  const r = run(l);
  r.seek(480);
  close(r.ball.y, 3.25 + 5 / 7);
  close(r.ball.y + r.at('B').y, 6.5);
});
test('an incline keeps its own position if the ball moves', () => {
  const l = A.fromQuestion(questions.find((q) => q.no === 8)),
    peak = structuredClone(l.peak);
  l.balls[0].x = 2;
  l.balls[0].y = 5;
  const r = run(l);
  r.seek(200);
  assert.deepEqual(l.peak, peak);
  close(r.ball.vx, 0);
});
test('a tight joining rod can hit a third ball between its endpoints', () => {
  const l = scene(),
    a = A.addBall(l, 0, 4),
    b = A.addBall(l, 4, 4),
    c = A.addBall(l, 2, 1);
  A.connect(l, 'rod', a, b);
  c.angle = 90;
  c.v = 6;
  const r = run(l);
  r.seek(290);
  assert(r.ball.vy > 2);
  assert(r.at('C').vy < 0);
  close(r.ball.y, r.at('B').y);
});
test('a far-away deflector on the floor still receives the ball beyond the usual film length', () => {
  const l = scene();
  l.g = 10;
  l.flat = true;
  A.addBall(l, 0, 0).v = 5;
  const r = new Experiment(l);
  r.world.lines.push({ id: 1, x1: 113.57, y1: -0.43, x2: 113.57, y2: 4, e: 1 });
  r.start();
  r.seek(24 * 480);
  assert.equal(r.ball.lineHits, 1);
  assert(!r.ball.done);
  close(r.ball.vx, -5);
  close(r.ball.x, 106, 0.005);
});
test('a top-down drawing supports a remote device and negative coordinates', () => {
  const l = scene();
  l.plan = true;
  const b = A.addBall(l, 0, -248);
  b.v = 2;
  b.angle = 180;
  const r = new Experiment(l);
  r.world.fans.push({ id: 1, x: -34, y: -248, angle: 90, width: 2, power: 4 });
  r.start();
  r.seek(18 * 480);
  assert(r.ball.windUsed);
  // A crosswind exerts both lateral pressure and drag against the incoming velocity.
  assert(r.ball.x > -36 && r.ball.x < -34);
  assert(r.ball.vx > -2 && r.ball.vx < 0);
  assert(r.ball.vy > 1 && r.ball.vy < 4);
  assert(r.ball.y > -248);
  const mirrored = scene();
  mirrored.plan = true;
  const a = A.addBall(mirrored, 0, -248);
  a.v = 2;
  const mirror = new Experiment(mirrored);
  mirror.world.fans.push({ ...r.world.fans[0], x: 34 });
  mirror.start();
  mirror.seek(18 * 480);
  close(mirror.ball.x, -r.ball.x);
  close(mirror.ball.y, r.ball.y);
});
test('distant launches from rest still hit the same ground at the same time', () => {
  for (const x of [-123456.25, 12004.5]) {
    const l = scene();
    l.flat = true;
    l.g = 10;
    A.addBall(l, x, 5);
    const r = run(l);
    r.seek(580);
    close(r.ball.hits[0].x, x);
    close(r.ball.hits[0].t, 1);
  }
});
