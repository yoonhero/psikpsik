const test = require('node:test');
const assert = require('node:assert/strict');
const { Assembly: A, Experiment, Motors, Physics: P, Rigging: R, Printing, Measures, questions, practiceExamples } = require('./test-env.cjs');
const near = (a, b, eps = 1e-6) => assert(Math.abs(a - b) <= eps, a + ' vs ' + b);
const blank = (g = 10) => new Experiment(A.paper({ balls: [], h: 0, g }));
function run(r) {
  assert.equal(P.layoutError(r.level, r.world), '');
  r.start();
  return r;
}
function lever(mass = 3) {
  const r = blank();
  const bar = Motors.bar(1, { x: -5, y: 4 }, { x: -1, y: 4 });
  bar.pivot = 0.5;
  bar.mass = mass;
  r.world.lines.push(bar);
  const b = A.addBall(r.level, 1, 4, 2);
  const w = A.addWheel(r.level, 0, 8, 1);
  A.connect(r.level, 'rope', { rod: 1, t: 1 }, b, [w]);
  return r;
}
function current(r, j) {
  const spec = R.design(r.level, r.design, j);
  const at = (end) => R.point(r.level, r.world, end, r.sim, r.points());
  const wheels = spec.wheels.map((w) => R.center(r.level, r.world, w, r.sim, r.points()));
  return R.path(at(j.a), at(j.b), wheels, r.sim.cords[j.id].turns);
}

test('rethreading uses the closest free span or the selected end, retaining winding choices', () => {
  const r = blank(), l = r.level;
  const a = A.addBall(l, -5, 2), b = A.addBall(l, 5, 2);
  const p = A.addWheel(l, -4, 7, 1), q = A.addWheel(l, 4, 7, 1), w = A.addWheel(l, 0, 8, 1);
  const j = A.connect(l, 'rope', a, b, [{ ...p, side: -1 }, q]);
  const [x, y] = j.via;
  const z = { id: w.id };
  assert.deepEqual(R.thread(l, r.world, j, w), [x, z, y]);
  assert.deepEqual(R.thread(l, r.world, j, w, 'a'), [z, x, y]);
  assert.deepEqual(R.thread(l, r.world, j, w, 'b'), [x, y, z]);
  assert.deepEqual(R.thread(l, r.world, j, q), [{ id: p.id, side: -1 }]);
  assert.deepEqual(j.via, [x, y]);
});

test('tangents and contact arcs reproduce the two parallel runs and semicircle', () => {
  const r = lever();
  const j = r.level.links[0];
  for (const link of [j, { ...j, a: j.b, b: j.a }]) {
    const { initial, wheels, length } = R.design(r.level, r.world, link);
    near(length, 8 + Math.PI);
    near(initial.turns[0], Math.PI);
    near(initial.spans[0].v, 1);
    near(initial.spans[1].v, -1);
    assert.equal(wheels[0].side, link === j ? -1 : 1);
  }
});

test('alignment follows the vertical tangent in both construction orders and leaves distant points alone', () => {
  const r = blank(), l = r.level;
  const w = A.addWheel(l, 1, 7, 0.75);
  const load = R.align(l, r.world, { x: 0.32, y: 2 }, 0.15, {});
  near(load.x, 0.25);
  assert.equal(load.guides.length, 1);
  A.remove(l, w.id);
  A.addBall(l, 0.25, 2);
  const hub = R.align(l, r.world, { x: 1.1, y: 7 }, 0.15, { radius: 0.75 });
  near(hub.x, 1);
  const free = R.align(l, r.world, { x: 1.2, y: 7 }, 0.15, { radius: 0.75 });
  near(free.x, 1.2);
  const rod = R.align(l, r.world, { x: 4, y: 3.12 }, 0.15, { origin: { x: 0, y: 3 } });
  near(rod.y, 3);
});

test('oblique routing around unequal wheels agrees with numerical length derivatives', () => {
  const a = { x: -4, y: 1 }, b = { x: 7.25, y: 3.4 };
  const wheels = R.orient(a, b, [{ x: -2, y: 5, r: 1.4 }, { x: 4, y: 6, r: 0.8 }]);
  const { spans, length } = R.path(a, b, wheels);
  for (const [i, w] of wheels.entries()) {
    for (const [span, p] of [[spans[i], spans[i].b], [spans[i + 1], spans[i + 1].a]]) {
      const dx = p.x - w.x, dy = p.y - w.y;
      near(Math.hypot(dx, dy), w.r);
      near(dx * span.u + dy * span.v, 0);
    }
  }
  for (const [p, span, sign] of [[a, spans[0], -1], [b, spans.at(-1), 1]]) {
    for (const k of ['x', 'y']) {
      p[k] += 1e-6;
      near((R.path(a, b, wheels).length - length) / 1e-6, sign * span[k === 'x' ? 'u' : 'v']);
      p[k] -= 1e-6;
    }
  }
});

test('a strand can clear the rim and touch it again without jumping a full circumference', () => {
  const w = [{ x: 0, y: 3, r: 1, side: -1 }];
  let previous = [0];
  for (const y of [3.9, 3.99, 4.01, 4.3, 4.002, 3.998, 3.8]) {
    const path = R.path({ x: -2, y }, { x: 2, y }, w, previous);
    near(path.length, 4, 0.03);
    assert.equal(path.active.length, y < 4 ? 1 : 0);
    previous = path.turns;
  }
});

test('3 and 2 kg over one or multiple fixed pulleys give a = 2 and T = 24', () => {
  for (const multi of [true, false]) {
    const r = blank(), l = r.level;
    const a = A.addBall(l, -1, 4, 3), b = A.addBall(l, multi ? 6 : 1, 4, 2);
    const wheels = [A.addWheel(l, 0, 8, 1)];
    if (multi) wheels.push(A.addWheel(l, 5, 8, 1));
    const j = A.connect(l, 'rope', a, b, wheels);
    run(r).seek(480);
    near(r.ball.y, 3, 0.0004);
    near(r.at('B').y, 5, 0.0004);
    near(r.ball.vy, -2);
    near(r.at('B').vy, 2);
    near(r.ball.cords[j.id].tension, 24);
    near(current(r, j).length, 8 + Math.PI + (multi ? 5 : 0));
  }
});

test('a cable transfers load to the actual moment arm of a massive hinged bar', () => {
  const r = lever();
  const m = 2, arm = 2;
  const I = 3 * (4 ** 2 + (2 * P.rubberRadius) ** 2) / 12;
  const alpha = (m * 10 * arm) / (I + m * arm ** 2);
  run(r).seek(1);
  near(r.sim.rotors[1].speed / P.dt, alpha, 0.0001);
  near(r.sim.cords.j1.tension, m * (10 - alpha * arm), 0.0002);
  const j = r.level.links[0];
  for (let i = 0; i < 500; i++) {
    r.step();
    const value = r.sim.cords.j1;
    near(current(r, j).length + value.slack, value.length, 1e-5);
    assert(value.tension >= 0);
    near(r.sim.rotors[1].x, -3);
    near(r.sim.rotors[1].y, 4);
  }
});

test('the tension peak as a lever passes dead centre agrees with an independent energy calculation', () => {
  const g = 9.82, r = blank(g), l = r.level;
  r.world.lines.push({ ...Motors.bar(1, { x: -1, y: 3.32 }, { x: 3.25, y: 3.32 }), pivot: 0.5 });
  const ball = A.addBall(l, 4.75, 3.32);
  A.connect(l, 'rope', ball, { rod: 1, t: 1 }, [A.addWheel(l, 4, 6.22)]);
  const I = (4.25 ** 2 + 0.28 ** 2) / 12;
  // Independent right triangle from tip to centre and contact point.
  // y(q) is the height of the hanging mass when the bar turns through q.
  const height = (q) => {
    const x = 2.125 * Math.cos(q) - 2.875, y = 2.125 * Math.sin(q) - 2.9;
    const d = Math.hypot(x, y);
    const arc = 2 * Math.PI + Math.atan2(y, x) - Math.acos(0.75 / d);
    return 6.22 + Math.sqrt(d * d - 0.75 ** 2) + 0.75 * arc - (5.8 + Math.PI * 0.75);
  };
  let expected = 0, peak = 0;
  const h = 1e-4;
  run(r);
  for (let tick = 1; tick <= 420; tick++) {
    r.seek(tick);
    const { turn: q, speed } = r.sim.rotors[1];
    const y = height(q), left = height(q - h), right = height(q + h);
    const dy = (right - left) / (2 * h), ddy = (left - 2 * y + right) / (h * h);
    const omega2 = 2 * g * (3.32 - y) / (I + dy * dy);
    const T = I * (g + ddy * omega2) / (I + dy * dy);
    expected = Math.max(expected, T);
    peak = Math.max(peak, r.sim.cords.j1.tension);
    near(r.sim.y, y, 1e-6);
    near((I * speed ** 2 + r.sim.vy ** 2) / 2 + g * (y - 3.32), 0, 0.06);
  }
  near(peak, expected, expected * 0.003);
});

test('an offset bar, motor and payload obey the torque balance until the string goes slack', () => {
  // Both tangents start vertical. CCW lifts the knot and lowers the
  // payload. A rigid two-way constraint would incorrectly push the
  // payload down for high positive torques.
  for (const pivot of [0.25, 0.5, 0.75]) {
    for (const torque of [0, 5, 24, -24, -64]) {
      const r = blank(), l = r.level;
      const bar = { ...Motors.bar(1, { x: -1, y: 4 }, { x: 3, y: 4 }), mass: 1, pivot };
      r.world.lines.push(bar);
      const wheel = A.addWheel(l, 4, 7, 1);
      const load = A.addBall(l, 5, 4, 1);
      const rope = A.connect(l, 'rope', { rod: 1, t: 1 }, load, [wheel]);
      if (torque) r.world.motors.push(Motors.drive(2, 1, Math.sign(torque) * 120, Math.abs(torque)));
      const d = 2 - 4 * pivot, arm = 4 * (1 - pivot);
      const I = bar.mass * ((16 + (2 * P.rubberRadius) ** 2) / 12 + d * d);
      const applied = torque - bar.mass * l.g * d;
      const coupled = (applied + load.m * l.g * arm) / (I + load.m * arm * arm);
      const tension = Math.max(0, load.m * (l.g - coupled * arm));
      const alpha = tension ? coupled : applied / I;
      run(r).seek(1);
      near(r.sim.rotors[1].speed / P.dt, alpha, 0.0002);
      near(r.sim.cords[rope.id].tension, tension, 0.0004);
      near(r.at(load.id).vy / P.dt, tension / load.m - l.g, 0.0005);
      if (torque) near(r.sim.motors[2].torque, torque);
      r.seek(48);
      const hub = Motors.bearing(l, r.world, 1, r.sim);
      near(hub.x, -1 + pivot * 4, 0.00001);
      near(hub.y, 4, 0.00001);
      assert(r.sim.cords[rope.id].tension >= 0);
      if (!tension) {
        near(r.sim.cords[rope.id].tension, 0);
        assert(r.sim.cords[rope.id].slack > 0);
      }
    }
  }
});

test('the lever example releases a weight, then picks it up with the measured impulse', () => {
  const driven = (limit) => {
    const example = practiceExamples().find((e) => e.slug === 'lever');
    const r = new Experiment(example.level);
    r.world = example.world;
    r.world.motors.push(Motors.drive(example.nextId, r.world.lines[0].id, 120, limit));
    return run(r);
  };
  const r = driven(24);
  const { g, balls: [load], links: [link] } = r.level;
  const [bar] = r.world.lines;
  const cord = (trial) => trial.sim.cords[link.id];
  // The knot starts 3 m from the bearing. The last positive tension
  // occurs when the knot's upward acceleration reaches g at release.
  const length = bar.x2 - bar.x1;
  const offset = length * (0.5 - bar.pivot), arm = length * (1 - bar.pivot);
  const inertia = bar.mass * ((length ** 2 + (2 * P.rubberRadius) ** 2) / 12 + offset ** 2);
  const limit = bar.mass * g * offset + inertia * g / arm;
  near(limit, 17.48, 0.005);
  for (const torque of [17.4, 17.5]) {
    const trial = driven(torque);
    trial.seek(Math.round(0.1 / P.dt));
    assert.equal(cord(trial).tension > 0, torque < limit);
    assert.equal(cord(trial).slack > 0.0001, torque > limit);
  }
  r.seek(Math.round(0.35 / P.dt));
  near(cord(r).slack, 0.479, 0.001);
  near(r.at(load.id).vy, -g * 0.35, 0.0001);
  // The load is vertically below the right tangent. At take-up the
  // impulse of the rope minus the weight impulse must equal Δp_y.
  let vy;
  for (let tick = r.tick + 1; tick * P.dt <= 0.65 && !cord(r).tension; tick++) {
    vy = r.at(load.id).vy;
    r.seek(tick);
  }
  near(r.tick * P.dt, 0.61, 0.005);
  near(cord(r).slack, 0);
  assert(vy < 0 && r.at(load.id).vy > 0);
  near((cord(r).tension - load.m * g) * P.dt, load.m * (r.at(load.id).vy - vy), 1e-6);
});

test('drawn slack keeps its arc length outside the pulley rims', () => {
  const rim = { x: 0, y: 4, r: 1, side: -1 };
  for (const [a, b] of [
    [{ x: -1, y: 0 }, rim],
    [rim, { x: 1, y: 0 }],
    [rim, { x: 5, y: 3, r: 0.75, side: -1 }],
    [rim, { x: 5, y: 3, r: 0.75, side: 1 }],
    [{ x: 3, y: 0 }, { x: -1, y: 0 }],
    [{ x: 0, y: 5 }, { x: 0, y: 0 }],
    [{ x: 0, y: 0 }, { x: 3, y: 4 }],
  ]) {
    const span = R.tangent(a, b);
    for (const extra of [0.002, 0.5, 2]) {
      let length = 0, last = span.a;
      // Independent polygonal approximation of the painted curve.
      for (const [control, end] of Printing.drape(span, extra, a.side, b.side)) {
        const start = last;
        for (let i = 1; i <= 1024; i++) {
          const t = i / 1024;
          const p = A.between(A.between(start, control, t), A.between(control, end, t), t);
          for (const w of [a, b]) if (w.r) assert(Math.hypot(p.x - w.x, p.y - w.y) >= w.r - 1e-8);
          length += Math.hypot(p.x - last.x, p.y - last.y);
          last = p;
        }
      }
      near(length, span.length + extra, 0.00001);
      near(last.x, span.b.x);
      near(last.y, span.b.y);
    }
  }
});

test('a loose strand neither pushes the mass nor moves the lever before take-up', () => {
  const r = lever();
  r.level.links[0].slack = 0.25;
  run(r).seek(96);
  near(r.sim.cords.j1.tension, 0);
  near(r.sim.cords.j1.slack, 0.05, 0.0004);
  near(r.sim.rotors[1].turn, 0);
  near(r.ball.vy, -2);
  r.seek(144);
  assert(r.sim.cords.j1.tension > 0 && r.sim.rotors[1].speed > 0);
});

test('a specified total length leaves slack when closing the gap and rejects an impossible drawing', () => {
  const r = lever();
  const j = r.level.links[0];
  j.fixedLength = 8 + Math.PI;
  r.level.balls[0].y -= 0.1;
  assert.match(P.layoutError(r.level, r.world), /실 1이 짧습니다/);
  r.level.balls[0].y += 0.35;
  const design = R.design(r.level, r.world, j);
  near(design.slack, 0.25);
  run(r).seek(96);
  near(r.sim.cords.j1.length, j.fixedLength);
  near(r.sim.cords.j1.tension, 0);
  near(r.sim.cords.j1.slack, 0.05, 0.0004);
});

test('a side impulse is free to swing the bob without violating the length constraint', () => {
  const r = lever();
  run(r);
  r.addKick(4, 0, 'A');
  r.seek(240);
  assert(r.ball.x > 1.7);
  near(current(r, r.level.links[0]).length, r.sim.cords.j1.length, 0.00001);
});

test('two cords on opposite arms balance a level lever and pull at different tensions', () => {
  const r = blank(), l = r.level;
  r.world.lines = [{ ...Motors.bar(1, { x: 0, y: 6 }, { x: 4, y: 6 }), pivot: 0.5 }];
  A.connect(l, 'rope', { rod: 1, t: 0.25 }, A.addBall(l, 1, 3, 2));
  A.connect(l, 'rope', { rod: 1, t: 1 }, A.addBall(l, 4, 3, 1));
  run(r).seek(960);
  near(r.sim.cords.j1.tension, 20, 0.0001);
  near(r.sim.cords.j2.tension, 10, 0.0001);
  near(r.sim.rotors[1].turn, 0, 0.0001);
  near(r.at('A').y, 3, 0.0001);
});

test('both ends of a rope on a single body include both forces in the effective mass', () => {
  const r = blank();
  const bar = Motors.bar(1, { x: -1, y: 3 }, { x: 1, y: 3 });
  bar.mass = 3;
  r.world.lines.push(bar);
  const w = A.addWheel(r.level, 0, 6, 1);
  A.connect(r.level, 'rope', { rod: 1, t: 0 }, { rod: 1, t: 1 }, [w]);
  run(r).seek(480);
  near(r.sim.rotors[1].y, 3);
  near(r.sim.rotors[1].turn, 0);
  near(r.sim.cords.j1.tension, 15);
});

test('a knot partway along a massless frame follows its member and transmits torque', () => {
  const r = blank(), l = r.level;
  const j = A.connect(l, 'rod', A.addBall(l, -3, 4), A.addBall(l, 1, 4));
  j.axis = 0.5;
  const rope = A.connect(l, 'rope', { rod: j.id, t: 0.25 }, A.addBall(l, -2, 2));
  run(r).seek(1);
  near(r.sim.cords[rope.id].tension, 80 / 9, 1e-5);
  near(r.ball.omega / P.dt, 10 / 9, 1e-5);
  r.seek(240);
  near(current(r, rope).length, 2, 1e-5);
  A.remove(l, 'A');
  assert.equal(l.links.length, 0);
});

test('adding a bar to a copied pulley releases the guide but retains the original wheel', () => {
  const l = A.fromQuestion(questions.find((q) => q.no === 3)), original = structuredClone(l);
  const { x, y, r } = A.wheel(l, l.links[0]);
  const a = l.balls[0], c = A.addBall(l, a.x - 3, a.y);
  A.connect(l, 'rod', c, a).axis = 0.5;
  assert.equal(l.links[0].kind, 'rope');
  assert.deepEqual(l.wheels[0], { id: 'w1', kind: 'wheel', x, y, r });
  assert.equal(original.links[0].kind, 'pulley');
  const trial = run(new Experiment(l));
  trial.seek(200);
  near(trial.ball.omega, 0);
  near(trial.ball.cords.j1.tension, 20);
  near(current(trial, l.links[0]).length, trial.ball.cords.j1.length, 1e-5);
  c.m = 2;
  const altered = run(new Experiment(l));
  altered.seek(200);
  assert(altered.ball.omega > 0.01);
  near(current(altered, l.links[0]).length, altered.ball.cords.j1.length, 1e-5);
});

test('a shared mass can carry two different pulley ropes', () => {
  const r = blank(), l = r.level;
  const a = A.addBall(l, -4, 3), b = A.addBall(l, 0, 3), c = A.addBall(l, 4, 3);
  A.connect(l, 'rope', a, b, [A.addWheel(l, -2, 6, 1)]);
  A.connect(l, 'rope', b, c, [A.addWheel(l, 2, 6, 1)]);
  run(r).seek(240);
  near(r.at('B').x, 0);
  near(r.ball.cords.j1.tension, r.ball.cords.j2.tension, 0.0001);
  assert(r.ball.cords.j1.tension > 0);
});

test('a moving pulley carries twice the tension and moves half as far, in either direction', () => {
  for (const M of [3, 4, 5]) {
    const r = blank(), l = r.level, m = 2;
    const a = A.addBall(l, 0, 3, M), b = A.addBall(l, 3, 3, m);
    const moving = A.addWheel(l, 0, 3, 1), fixed = A.addWheel(l, 2, 7, 1);
    moving.hub = a.id;
    const j = A.connect(l, 'rope', A.pin(l, -1, 7), b, [moving, fixed]);
    run(r).seek(480);
    const accel = (M - 2 * m) * 10 / (M + 4 * m);
    near(r.ball.vy, -accel);
    near(r.at('B').vy, 2 * accel);
    near(r.ball.y, 3 - accel / 2, 0.0003);
    near(r.at('B').y - 3, -2 * (r.ball.y - 3));
    near(r.sim.cords.j1.tension, m * (10 + 2 * accel));
    near(current(r, j).length, r.sim.cords.j1.length);
    const copy = Experiment.replay(l, r.paper());
    copy.seek(480);
    assert.deepEqual(copy.sim, r.sim);
    A.remove(l, a.id);
    assert.deepEqual(l.wheels, [fixed]);
    assert.equal(l.links.length, 0);
  }
});

test('the middle load and both free ends of a single rope share one solver island', () => {
  const r = blank(), l = r.level;
  const a = A.addBall(l, -3, 3, 1), b = A.addBall(l, 3, 3, 2), c = A.addBall(l, 0, 3, 2);
  const moving = A.addWheel(l, 0, 3, 1);
  moving.hub = c.id;
  const j = A.connect(l, 'rope', a, b, [A.addWheel(l, -2, 7, 1), moving, A.addWheel(l, 2, 7, 1)]);
  run(r).seek(240);
  const T = 40 / (1 / a.m + 1 / b.m + 4 / c.m);
  near(r.sim.cords.j1.tension, T);
  near(r.at('A').vy, (T / a.m - 10) / 2);
  near(r.at('B').vy, (T / b.m - 10) / 2);
  near(r.at('C').vy, (2 * T / c.m - 10) / 2);
  near(current(r, j).length, r.sim.cords.j1.length);
});

test('a moving pulley on a lever transmits the torque of both strands to its axle', () => {
  const r = blank(), l = r.level;
  const bar = Motors.bar(1, { x: -4, y: 3 }, { x: 0, y: 3 });
  bar.pivot = 0.5;
  bar.mass = 3;
  r.world.lines.push(bar);
  const moving = A.addWheel(l, 0, 3, 1), fixed = A.addWheel(l, 2, 7, 1);
  moving.hub = { rod: 1, t: 1 };
  const b = A.addBall(l, 3, 3, 2);
  const j = A.connect(l, 'rope', A.pin(l, -1, 7), b, [moving, fixed]);
  const I = bar.mass * (4 ** 2 + (2 * P.rubberRadius) ** 2) / 12;
  const alpha = (4 * b.m * 10) / (I + b.m * 4 ** 2);
  run(r).seek(1);
  near(r.sim.rotors[1].speed / P.dt, alpha, 0.0001);
  near(r.sim.cords.j1.tension, b.m * (10 - 4 * alpha), 0.0002);
  r.seek(200);
  near(current(r, j).length, r.sim.cords.j1.length, 0.00001);
  r.world.lines.length = 0;
  r.change('lines');
  r.seek(300);
  assert(!r.sim.cords.j1);
  const copy = Experiment.replay(l, r.paper());
  copy.seek(300);
  assert.deepEqual(copy.sim, r.sim);
});

test('falling grains on either rim transmit opposite torque to the supporting bar', () => {
  for (const x of [-2, 2]) {
    const r = blank(), l = r.level;
    r.world.lines = [{ ...Motors.bar(1, { x: -2, y: 4 }, { x: 2, y: 4 }), pivot: 0.5 }];
    A.addWheel(l, x, 4, 1).hub = { rod: 1, t: x < 0 ? 0 : 1 };
    r.world.sand = [{ id: 2, points: [[x, 6]], size: 0.5, strength: 1, fixed: false }];
    run(r).seek(160);
    near(r.sim.rotors[1].speed, 0);
    r.seek(260);
    assert(x * r.sim.rotors[1].speed < -1);
  }
});

test('a long orbital step cannot skip a distant fixed wheel or certify escape before contact', () => {
  for (const h of [100000, 50000000]) {
    const l = A.terrestrial({ h: 0, balls: [A.ball('A', 0, 0, 1, 11200, 90)] });
    A.addWheel(l, 0, h, 1);
    const s = P.create(l, {});
    for (let i = 0; i < 8000 && !s.done && s.vy >= 0; i++) s.step();
    assert.notEqual(s.sky?.result, 'escape');
    near(s.y, h - 1 - P.radius, 0.001);
    assert(s.vy <= 0);
  }
});

test('the graph and CSV keep full revolutions of a massless arm in either direction', () => {
  for (const dir of [-1, 1]) {
    const r = blank(0), l = r.level;
    const b = A.addBall(l, 2, 5);
    Object.assign(b, { v: 8, angle: dir * 90 });
    const j = A.connect(l, 'rod', A.pin(l, 0, 5), b);
    run(r).seek(1920);
    const angle = Measures.columns(r).find((c) => c.key === 'j1_angle_rad');
    for (const s of r.poses) near(angle.read(s), dir * 4 * s.t);
    near(Measures.spin(r, r.sim, j).speed, dir * 4);
    const rows = Measures.csv(r).trim().split('\r\n');
    const column = rows[0].split(',').indexOf(angle.key);
    near(+rows.at(-1).split(',')[column], dir * 16);
    r.seek(480);
    near(Measures.spin(r, r.sim, j).angle, dir * 4);
  }
});

test('the data table includes initial geometry, omits unknown forces and stops at the playhead', () => {
  const r = lever();
  run(r).seek(7);
  r.world.lines.length = 0;
  r.change('lines');
  r.seek(24);
  function rows() {
    const [names, ...data] = Measures.csv(r).trim().split('\r\n').map((line) => line.split(','));
    return data.map((row) => Object.fromEntries(names.map((name, i) => [name, row[i]])));
  }
  const table = rows();
  assert.equal(table.length, 25);
  near(+table[0].j1_length_m, 8 + Math.PI);
  assert.equal(table[0].j1_slack_m, '0');
  assert.equal(table[0].j1_tension_N, '');
  assert(+table[1].j1_tension_N > 0);
  assert(+table[1].bar1_omega_rad_s > 0);
  assert.equal(table[24].j1_length_m, '');
  assert.equal(table[24].bar1_omega_rad_s, '');
  r.seek(5);
  assert.deepEqual(rows(), table.slice(0, 6));
});

test('a motor added after the cursor has a future trace but no earlier or exported values', () => {
  const r = lever();
  run(r).seek(24);
  r.world.motors = [Motors.drive(2, 1, -120, 12)];
  r.change('motors');
  r.seek(48);
  r.seek(8);
  const motor = Measures.columns(r, r.log.length).find((c) => c.key === 'motor2_torque_Nm');
  assert(motor);
  assert.equal(motor.read(r.sim), undefined);
  assert(Number.isFinite(motor.read(r.poses[48])));
  assert(!Measures.csv(r).includes('motor2_'));
});

test('the plot cursor uses physical time and compression keeps impacts and gaps', () => {
  const poses = [0, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 30, 240].map((t) => ({ t, v: 1 }));
  poses[1].v = -10;
  poses[2].v = 74;
  delete poses[5].v;
  const line = Measures.trace(poses, poses.length - 1, (p) => p.v, 300);
  assert.deepEqual(line.map((p) => p?.i), [0, 1, 2, 4, undefined, 6, 7, 8]);
  assert.equal(Measures.closest(poses, 8, 20), 7);
  assert.equal(Measures.closest(poses, 8, 159), 8);
  assert.equal(Measures.closest(poses, 4, 20), 4);
});

test('plot zoom spans elapsed time across a change in the integrator step', () => {
  const poses = [0, 0.002, 0.004, 0.006, 0.01, 10, 20, 40, 50, 60, 80, 90, 100].map((t) => ({ t }));
  const span = (i) => Measures.interval(poses, poses.length - 1, i).map((k) => poses[k].t);
  assert.deepEqual(span(2), [0, 20]);
  assert.deepEqual(span(8), [40, 60]);
  assert.deepEqual(span(12), [80, 100]);
});

test('moving an anchor in a film can use slack without stretching a physical rope', () => {
  const r = lever();
  r.level.links[0].slack = 0.5;
  const bar = r.world.lines[0];
  run(r).seek(1);
  const move = (dy) => new Map([[1, { ...bar, y1: bar.y1 + dy, y2: bar.y2 + dy }]]);
  assert.equal(R.liveIssue(r, move(-0.49)), '');
  assert.match(R.liveIssue(r, move(-0.51)), /길이를 넘습니다/);
});

test('replay preserves a loaded motor and tension after live edits, removal and rewind', () => {
  const r = lever();
  r.world.motors = [Motors.drive(2, 1, -120, 12)];
  run(r).seek(99);
  const early = structuredClone(r.sim);
  r.seek(100);
  r.world.motors = [];
  r.change('motors');
  r.seek(140);
  r.world.lines[0] = { ...r.world.lines[0], pivot: null };
  r.change('lines');
  r.seek(249);
  const late = structuredClone(r.sim);
  assert(late.cords.j1.tension > 0);
  r.seek(250);
  r.world.lines.length = 0;
  r.change('lines');
  assert.equal(r.sim.cords.j1, undefined);
  const separated = structuredClone(r.sim);
  r.seek(400);
  assert(!r.sim.cords.j1);
  const copy = Experiment.replay(r.level, r.paper());
  copy.seek(400);
  assert.deepEqual(copy.sim, r.sim);
  copy.seek(250);
  assert.deepEqual(copy.sim, separated);
  copy.seek(249);
  assert.deepEqual(copy.sim, late);
  copy.seek(99);
  assert.deepEqual(copy.sim, early);
});

test('a copied mechanism has independent bars, point masses, motors, wheels, pins and thread IDs', () => {
  const r = lever(), l = r.level;
  const extra = Motors.bar(3, { x: -5, y: 4 }, { x: -6, y: 2 });
  r.world.lines.push({ ...extra, parent: 1, seat: 0, pivot: 0 });
  r.world.motors.push(Motors.drive(2, 3));
  const b = A.addBall(l, -6, 2, 2);
  b.mount = { rod: 3, t: 1 };
  const w = A.addWheel(l, -6, 2, 0.75);
  w.hub = b.id;
  const pin = A.pin(l, -6.75, 6);
  const j = A.connect(l, 'rope', pin, { rod: 1, t: 0.75 }, [w]);
  j.via[0].side = 1;
  j.fixedLength = 12;
  const parts = R.cluster(l, r.world, j.id);
  const before = r.snapshot();
  const { scene, layout, ids, nextId } = R.duplicate(l, r.world, parts, 4, 12, 0);
  assert.equal(P.layoutError(scene, layout), '');
  assert.equal(nextId, 7);
  const copy = R.cluster(scene, layout, ids.get(j.id));
  assert.deepEqual(copy, new Set(ids.values()));
  assert.equal(copy.size, parts.size);
  assert([...copy].every((id) => !parts.has(id)));
  assert.deepEqual(r.snapshot(), before);
  const doubled = new Experiment(scene);
  Object.assign(doubled.world, layout);
  run(doubled).seek(125);
  for (const b of l.balls) {
    near(doubled.at(ids.get(b.id)).x, 12 + doubled.at(b.id).x, 1e-5);
    near(doubled.at(ids.get(b.id)).y, doubled.at(b.id).y, 1e-5);
  }
  near(doubled.sim.cords.j1.tension, doubled.sim.cords[ids.get('j1')].tension, 1e-5);
});

test('validation and undo keep references attached to their intended objects', () => {
  const r = lever(), l = r.level;
  const j = l.links[0], w = l.wheels[0];
  assert.equal(P.layoutError(l, r.world), '');
  j.via.push({ id: w.id });
  assert.match(P.layoutError(l, r.world), /두 번/);
  j.via.pop();
  j.a.t = 1.1;
  assert.match(P.layoutError(l, r.world), /실 끝/);
  j.a.t = 1;
  const before = r.snapshot();
  r.remember(before);
  r.world.lines = [];
  r.change('lines');
  assert.equal(l.links.length, 0);
  r.restore(true);
  assert.deepEqual(r.snapshot(), before);
  A.remove(l, w.id);
  assert.equal(l.links.length, 0);
  assert.equal(l.wheels.length, 0);
  assert.equal(l.balls.length, 1);
});

test('joining drawings retains both inherited and explicit ball material settings', () => {
  const host = blank(), saved = blank();
  host.level.restitution = 0.9;
  A.addBall(host.level, 0, 2);
  saved.level.restitution = 0.6;
  A.addBall(saved.level, 1, 2);
  A.addBall(saved.level, 3, 2).restitution = 0.25;
  const { scene } = R.append(host.level, host.world, host.nextId, saved);
  assert.deepEqual(scene.balls.map((b) => b.restitution ?? scene.restitution), [0.9, 0.6, 0.25]);
  assert.equal(saved.level.balls[0].restitution, undefined);
});

test('dropping a load on either end of a single cord replaces only that support', () => {
  for (const swap of [false, true]) {
    const r = blank(), l = r.level;
    const a = A.addBall(l, -1, 3, 2);
    const pin = A.pin(l, 1, 3);
    const wheel = A.addWheel(l, 0, 7, 1);
    const ends = swap ? [pin, a] : [a, pin];
    const j = A.connect(l, 'rope', ...ends, [wheel]);
    j.fixedLength = R.design(l, r.world, j).length;
    const expected = structuredClone(j);
    const b = A.addBall(l, 6, 2);
    assert.equal(A.endThread(l, pin.id), j);
    assert(A.tieLoad(l, pin.id, b));
    assert.deepEqual([b.x, b.y], [pin.x, pin.y]);
    assert.deepEqual(l.pins, []);
    expected[swap ? 'a' : 'b'] = b.id;
    assert.deepEqual(j, expected);
    run(r).seek(96);
    assert(r.at(a.id).vy < 0 && r.at(b.id).vy > 0);
    const columns = Measures.columns(r);
    const read = (key) => columns.find((c) => c.key === key).read(r.sim);
    near(read('w1_j1_tension_N'), read('j1_tension_N'));
    near(read('j1_tension_N'), 40 / 3, 0.02);
    near(read('w1_y_m'), wheel.y + P.radius);
    near(read('B_speed_m_s'), Math.hypot(r.at(b.id).vx, r.at(b.id).vy));
    assert(!Measures.csv(r).includes('w1_j1_tension_N'));
  }
});

test('shared supports and attached masses cannot be silently reassigned', () => {
  const r = blank(), l = r.level;
  const pin = A.pin(l, 1, 6), a = A.addBall(l, 1, 3), b = A.addBall(l, 2, 4);
  A.connect(l, 'rope', pin, a);
  A.connect(l, 'spring', pin, b);
  const c = A.addBall(l, 4, 3);
  const before = structuredClone(l);
  assert(!A.endThread(l, pin.id));
  assert(!A.tieLoad(l, pin.id, c));
  assert.deepEqual(l, before);
  const p = A.pin(l, 2, 6);
  A.connect(l, 'rope', p, c);
  assert(!A.tieLoad(l, p.id, b));
  assert(!A.tieLoad(l, p.id, c));
  assert.equal(l.pins.length, 2);
});

test('a ball pair uses the lower rebound setting regardless of fixture order and inherits legacy papers', () => {
  for (const [a, b, expected] of [[0.25, 0.8, 0.25], [0.8, 0.25, 0.25], [0, 1, 0], [null, null, 0.6]]) {
    const r = blank(0), l = r.level;
    l.restitution = 0.6;
    const one = A.addBall(l, 0, 3), two = A.addBall(l, 2, 3);
    one.v = 4;
    if (a != null) one.restitution = a;
    if (b != null) two.restitution = b;
    run(r).seek(240);
    near(r.at('A').vx + r.at('B').vx, 4);
    near(r.at('B').vx - r.at('A').vx, 4 * expected);
  }
});

test('time-window decimation keeps impacts within its bounds and excludes those outside', () => {
  const poses = Array.from({ length: 101 }, (_, i) => ({ t: i / 10, v: i === 6 ? 100 : i === 50 ? 9 : 0 }));
  const line = Measures.trace(poses, 70, (p) => p.v, 3, 30);
  assert.equal(line[0].i, 30);
  assert.equal(line.at(-1).i, 70);
  assert.equal(Math.max(...line.map((p) => p.v)), 9);
});
