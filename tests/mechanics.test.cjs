const test = require('node:test'),
  assert = require('node:assert/strict');
const { Experiment, Physics, Mechanics, questions, edit } = require('./test-env.cjs');
function question(no) {
  const q = questions.find((l) => l.no === no);
  assert(q);
  return q;
}
function start(no, configure = () => {}) {
  const run = new Experiment(question(no));
  configure(run);
  assert(Physics.canStart(run.level, run.world), no + ' has a valid spawn');
  run.start();
  return run;
}
const close = (a, b, e = 0.0049) => assert(Math.abs(a - b) < e, a + ' ≠ ' + b);
const seconds = (t) => Math.round(t / Physics.dt);
const finish = (run) => {
  run.seek(seconds(12));
  return run.sim;
};
const speed = (p) => Math.hypot(p.vx, p.vy);
test('every untouched worksheet agrees with its independent ideal calculation at printed precision', () => {
  assert.equal(questions.length, 10);
  for (const [i, expected] of [8, 4, 2.25, 3, 1.57, 18, 2, 7.5, 8, 10].entries()) {
    const r = start(i + 1),
      q = r.level;
    assert.equal(new Set(q.answers).size, 5);
    assert(q.answers.includes(expected));
    assert.equal(Physics.ideal(q), expected);
    const s = finish(r);
    assert(s.done && !s.stopped);
    close(s.value, expected);
    assert.equal(Physics.grade(s.value, expected, expected).winner, 'both');
    if (q.duration) close(s.t, q.duration, 1e-10);
  }
});
test('an elastic two-body impact conserves momentum and energy through undo and replay', () => {
  const r = start(2);
  r.seek(200);
  const last = structuredClone(r.sim.others[0]);
  const s = finish(r);
  assert.equal(s.pairHits, 1);
  close(s.pairTime, 1, 0.001);
  close(s.vx, -2);
  close(s.others[0].vx, 4);
  close(s.vx + 2 * s.others[0].vx, 6);
  close(s.vx ** 2 + 2 * s.others[0].vx ** 2, 36);
  const end = structuredClone(s);
  r.seek(200);
  assert.deepEqual(r.sim.others[0], last);
  assert.equal(r.sim.pairHits, 0);
  r.seek(500);
  assert.equal(r.sim.pairHits, 1);
  edit(r, (w) => w.fans.push({ x: 4, y: 0, angle: 0, power: 2, width: 3 }));
  // B is travelling faster than the air while A screens it. As A
  // recoils behind the nozzle, the adverse relative wind slows B.
  assert(finish(r).others[0].vx < 4 && r.ball.others[0].vx > 3.8);
  assert(r.ball.windUsed);
  r.restore(true);
  assert.deepEqual(finish(r), end);
});
test('an impulse can hit B; dragging it through contact recalculates which body receives momentum', () => {
  const r = start(2);
  r.seek(50);
  r.addKick(2, 0, 'B');
  const early = finish(r);
  close(early.vx + 2 * early.others[0].vx, 8);
  const snap = r.snapshot();
  r.previewKick(650);
  r.commitKick(snap);
  assert.equal(r.kick.target, 'B');
  const late = finish(r);
  close(late.others[0].vx, 5);
  assert.notEqual(late.value, early.value);
  r.restore(true);
  assert.deepEqual(r.ball, early);
  r.seek(r.removeKick());
  close(finish(r).value, 4);
});
test('a pinned bar transmits the signed torque of a tangential kick to BOTH endpoints', () => {
  const base = finish(start(4));
  close(base.inertia, 6);
  close(base.turn, 2.25);
  const radial = finish(start(4, (r) => r.addKick(8, 0)));
  close(radial.value, 3);
  const plus = finish(start(4, (r) => r.addKick(0, 3)));
  close(plus.value, 4);
  const minus = finish(start(4, (r) => r.addKick(0, 3, 'B')));
  close(minus.value, 2.5);
  close(Math.hypot(minus.x - minus.others[0].x, minus.y - minus.others[0].y), 3, 0.00001);
  close(speed(minus), 2 * speed(minus.others[0]), 0.00001);
});
test('a crank responds to a local fan and a real obstacle instead of following a scripted angle', () => {
  const windy = finish(start(4, (r) => r.world.fans.push({ x: 5.5, y: 0, power: 20, width: 1, angle: 90 })));
  assert(windy.value > 3.2);
  assert(windy.windUsed);
  const blocked = finish(
    start(4, (r) => r.world.lines.push({ x1: 4.8, x2: 6, y1: 4.35, y2: 4.35, id: 2, e: 0 })),
  );
  assert(blocked.lineHits > 0);
  assert(blocked.value < 0.1);
  close(Math.hypot(blocked.x - 3.5, blocked.y - 3.1), 2, 0.003);
});
test('pulley guides preserve cord length, including an off-axis impulse, stops and added forces', () => {
  for (const k of [null, [0, -4, 'A'], [12, 0, 'B'], [0, -7, 'B']]) {
    const r = start(3, (r) => {
      if (k) r.addKick(...k);
    });
    while (!r.done) {
      r.step();
      const p = r.ball;
      close(p.y + p.others[0].y, 6.5, 0.001);
      close(p.x, 3, 0.00001);
      close(p.others[0].x, 6, 0.00001);
      for (const m of [p, p.others[0]]) assert(Math.hypot(m.x - 4.5, m.y - 7.1) >= 1.93 - 0.001);
    }
    if (!k || k[0]) close(r.ball.value, 2.25);
    else if (k[2] === 'A') close(r.ball.value, 7.1 - Math.sqrt(1.93 ** 2 - 1.5 ** 2) - 3.25);
    else close(r.ball.value, 0.15);
  }
  const r = start(3, (r) => r.world.fans.push({ x: 3, y: 0, angle: 90, width: 1, power: 5 }));
  const slowed = finish(r);
  assert(slowed.value > 0 && slowed.value < 2.25 && slowed.windUsed);
  close(slowed.y + slowed.others[0].y, 6.5, 0.001);
  const strong = finish(start(3, (r) => r.world.fans.push({ x: 3, y: 0, angle: 90, width: 1, power: 16 })));
  assert(strong.y > 3.25 && strong.others[0].y < 3.25);
});
test('the guide on the other end stops a pulley when A rests on an inserted plate', () => {
  const r = start(3, (r) => r.world.lines.push({ x1: 2, x2: 4, y1: 1.5, y2: 1.5, id: 1, e: 0 }));
  const s = finish(r);
  close(s.y, 1.5 + 0.43 + 0.14);
  close(s.others[0].y, 6.5 - s.y);
  assert(s.lineHits > 0);
  close(s.vy, 0);
});
test('a circular motion responds to tangential impulses but the pin cancels radial ones', () => {
  for (const [jx, jy] of [
    [0, 0],
    [4, 0],
    [0, -2],
    [0, 4],
    [0, -10],
  ]) {
    const r = start(5, (r) => r.addKick(jx, jy));
    const s = finish(r);
    close(s.t, (Math.PI * 2.5) / Math.abs(5 + jy), 0.001);
    close(s.x, 1);
    close(s.y, 3.15);
    for (let i = 0; i < r.end; i += 40)
      close(Math.hypot(r.poses[i].x - 3.5, r.poses[i].y - 3.15), 2.5, 0.0001);
  }
  const stopped = finish(start(5, (r) => r.addKick(0, -5)));
  assert.equal(stopped.stopped, 'timeout');
  assert.equal(stopped.value, null);
});
test('a pendulum trades gravitational potential for kinetic energy, including a player impulse', () => {
  const r = start(9, (r) => r.addKick(0, -3));
  const s = finish(r);
  close(s.value, Math.sqrt(73));
  close(s.x, 3.5);
  for (let i = 1; i < r.end; i += 40) {
    const p = r.poses[i];
    close(speed(p) ** 2 / 2 + 10 * (p.y - 3), 36.5, 0.015);
  }
});
test('ink on the inclined surface affects the plate by its true tangential component', () => {
  const r = start(8, (r) => {
    for (let i = 0; i < 120; i++) r.world.paint[i] = { strength: 0.2, id: 1 };
  });
  const s = finish(r);
  close(s.value, 1.5 * (5 - 0.2 * 10 * Math.cos(Math.PI / 6)), 0.01);
  assert(s.roughUsed);
  const plane = Mechanics.slope(r.level, Physics.radius);
  close(plane.above(s), Physics.radius, 0.001);
});
test('compound scoring uses the second ball and includes an actual elastic transfer', () => {
  const r = start(10),
    s = finish(r);
  assert.equal(s.pairHits, 1);
  assert.equal(s.hits.length, 1);
  close(s.others[0].x, 10);
  close(s.others[0].y, 0);
  close(s.others[0].vx, 10);
  close(s.vx, 2.5);
  assert(s.y > 4);
  r.seek(seconds(0.55));
  r.addKick(2, 0, 'B');
  const changed = finish(r);
  close(changed.value, 12);
  close(changed.value, changed.others[0].x);
});

test('a pad intercepts the interior of a rod even when both masses pass clear of it', () => {
  const r = start(4, (r) => {
    r.world.lines.push({ x1: 4.25, x2: 4.65, y1: 3.75, y2: 3.75, id: 1, e: 0 });
  });
  const s = finish(r);
  assert(s.rodHit && s.lineHits === 1);
  close(s.value, 0);
  assert(!Physics.overlaps(r.level, 'lines', r.world.lines[0], s));
  assert(!Physics.overlaps(r.level, 'lines', r.world.lines[0], s.others[0]));
});
test('rig placement respects both bodies, the rigid bar and the wheel', () => {
  const r = start(4);
  for (const x of [2.5, 3.5, 4.5, 5.5]) assert(r.blocked('lines', { x1: x, x2: x, y1: 3, y2: 3.3 }));
  assert(!r.blocked('lines', { x1: 4, x2: 4, y1: 4, y2: 5 }));
  r.seek(480);
  assert(!r.blocked('lines', { x1: 4.5, x2: 4.8, y1: 3.1, y2: 3.1 }));
  const p = start(3);
  assert(p.blocked('springs', { x: 4.5, y: 5, angle: 90, length: 2, k: 100 }));
  assert(p.blocked('lines', { x1: 3, x2: 5, y1: 6, y2: 6 }));
});
test('roughening a plan-view surface supplies bounded friction torque and holds at rest', () => {
  const mark = (r, x, y, strength) => r.world.patches.push({ id: 1, size: 1, points: [[x, y]], strength });
  const stopped = finish(start(4, (r) => mark(r, 5.5, 3.1, 1)));
  assert(stopped.roughUsed);
  close(stopped.value, 0);
  const sliding = finish(start(4, (r) => mark(r, 5.5, 3.1, 0.1)));
  assert(sliding.roughUsed && sliding.value > 2.6 && sliding.value < 3);
  const orbit = finish(start(5, (r) => mark(r, 3.5, 5.65, 0.4)));
  assert(orbit.roughUsed && orbit.t > 1.65);
  const miss = finish(start(5, (r) => mark(r, 3.5, 3, 0.7)));
  assert(!miss.roughUsed);
  close(miss.value, 1.57);
});
test('air drag on B changes the motion of A through the rope without creating energy', () => {
  const r = start(3, (r) =>
    r.world.sand.push({
      points: [
        [6, 3],
        [6, 6],
      ],
      strength: 0.9,
      size: 1,
      id: 1,
    }),
  );
  const s = finish(r);
  assert(s.sandUsed && s.value < 2);
  close(s.vy + s.others[0].vy, 0);
});

test('spring caps support the second ball, guided weights and the ends of moving rods without penetration', () => {
  for (const [no, x, y, angle, length, k] of [
    [2, 10, 1, 180, 2, 200],
    [3, 3, -0.43, 90, 2.15, 240],
    [4, 5.5, 6.4, 270, 2, 240],
    [5, 6, 6.2, 270, 1.6, 600],
    [9, 0.3, 1.4, 90, 2, 420],
  ]) {
    const r = start(no, (r) => r.world.springs.push({ id: 1, x, y, angle, length, k }));
    const u = Math.cos((angle * Math.PI) / 180),
      v = Math.sin((angle * Math.PI) / 180);
    while (!r.done) {
      r.step();
      const state = r.ball;
      if (no === 3) close(state.y + state.others[0].y, 6.5, 0.001);
      const p = no === 2 ? state.others[0] : state;
      const dx = p.x - x,
        dy = p.y - y;
      const along = dx * u + dy * v,
        side = dx * v - dy * u;
      if (Math.abs(side) < Physics.halfWidth && along > 0) {
        const cap = length - state.compression[0];
        assert(along - cap - Physics.radius >= -0.001, 'intrusion on question ' + no);
      }
    }
    assert(r.ball.springUsed && r.ball.springPeak > 0.15 && !r.ball.stopped);
  }
});
test('retiming across a recorded change of wind gives the same full result as starting with that timing', () => {
  const trial = (no) =>
    start(no, (r) => {
      r.world.fans.push({ id: 1, x: 5.5, y: 0, angle: 90, power: 4, width: 2 });
      r.world.sand.push({
        id: 2,
        points: [
          [4, 3],
          [6, 3],
        ],
        size: 0.5,
        strength: 0.35,
      });
    });
  function adjust(r) {
    r.seek(249);
    r.world.fans[0].power = 1.5;
    r.change('fans');
  }
  for (const q of questions)
    for (const who of q.second ? ['A', 'B'] : ['A']) {
      for (const [jx, jy] of [
        [1, 4],
        [-1, -4],
        [2, 0],
        [0, 1.93],
      ]) {
        const r = trial(q.no);
        r.seek(45);
        r.addKick(jx, jy, who);
        adjust(r);
        r.seek(1400);
        const before = r.snapshot();
        for (const tick of [300, 666, 82, 482, 190, 402]) r.previewKick(tick);
        r.commitKick(before);
        const direct = trial(q.no);
        adjust(direct);
        direct.seek(402);
        direct.addKick(jx, jy, who);
        assert.deepEqual(finish(r), finish(direct), 'question ' + q.no + ', target ' + who);
      }
    }
});
