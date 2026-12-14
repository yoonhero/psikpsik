const test = require('node:test');
const assert = require('node:assert/strict');
const { create, ideal, grade, overlaps, dt, radius, rubberRadius, cap, halfWidth, shaft } =
  require('./test-env.cjs').Physics;
const range = { v: 8, h: 5, m: 1, kind: 'range', n: 1, span: 14 };
const time = { ...range, v: 6, m: 2, kind: 'time', span: 12 };
const rebound = { ...range, v: 6, n: 2, span: 24 };
const strip = (start, end, mu) => Array(60).fill(null).fill({ type: 'rough', strength: mu }, start, end);
const fan = (x, y, angle, power) => ({ x, y, angle, power });
const spring = (x, y, angle, length, k) => ({ x, y, angle, length, k });
// The paper displays hundredths. Require less than half a printed division of error.
const near = (a, b, epsilon = 0.0049) => assert.ok(Math.abs(a - b) <= epsilon, a + ' ≠ ' + b);

function advance(sim, until = 10) {
  while (!sim.done && sim.t < until - 1e-10) sim.step();
  return sim;
}

test('all three unmodified trajectories agree with the analytic student, including both impacts', () => {
  for (const [q, value, duration] of [
    [range, 8, 1.75],
    [time, 2, 2],
    [rebound, 18, 4],
  ]) {
    const s = advance(create(q, {}));
    assert.equal(ideal(q), value);
    assert.equal(grade(s.value, value, ideal(q)).winner, 'both');
    near(s.value, value);
    near(s.t, duration);
    assert.equal(s.hits.length, q.n);
    assert.equal(s.stopped, false);
    near(s.y, 0);
    near(s.vy, -10);
    near(s.hits[0].x, q.v);
    s.step();
    near(s.t, duration);
  }
});

test('sliding friction changes time by placement, and energy by painted length', () => {
  const early = advance(create(range, { paint: strip(0, 40, 0.35) }));
  const late = advance(create(range, { paint: strip(20, 60, 0.35) }));
  assert.equal(early.roughUsed, true);
  near(early.value, 6);
  near(late.value, 6);
  near(early.t, 4 / 7 + 2 / 6 + 1);
  near(late.t, 2 / 8 + 4 / 7 + 1);
  const paint = strip(0, 1, 0.9).fill({ type: 'rough', strength: 0.3 }, 59);
  near(advance(create(range, { paint })).value, Math.sqrt(64 - 2.4));
  near(advance(create(time, { paint: strip(0, 50, 0.2) })).value, 2.25);
});

test('stops inside a cell, at a boundary and at the edge finish after a grace period', () => {
  for (const [start, mu, x] of [
    [0, 0.9, -6 + 32 / 9],
    [0, 0.8, -2],
    [20, 0.8, 0],
  ]) {
    const run = advance(create(range, { paint: strip(start, start + 40, mu) }));
    assert.equal(run.stopped, 'table');
    assert.equal(run.value, null);
    assert.deepEqual(run.hits, []);
    near(run.x, x);
    near(run.vx, 0);
    near(run.t, 8 / (mu * 10) + start / 80 + 0.7, dt);
  }
});

test('late wind can restart or reverse a halted body before the grace period expires', () => {
  for (const angle of [0, 180]) {
    const world = { paint: strip(0, 60, 0.8), fans: [] };
    const run = advance(create(range, world), 1.2);
    near(run.vx, 0);
    assert.equal(run.done, false);
    world.fans.push(fan(run.x, 5, angle, 12));
    advance(run, 1.5);
    assert((angle === 0 ? run.vx : -run.vx) > 2 && Math.abs(run.vx) < 12);
    assert.equal(run.windUsed, true);
    advance(run);
    assert.equal(run.stopped, false);
    assert.equal(run.hits.length, 1);
    assert(angle === 0 ? run.x > 0 : run.x < -8);
  }
});

test('wind has a finite inlet, drag responds to relative velocity and the table can recover contact', () => {
  const wrong = advance(create(range, { fans: [fan(-7, 5, 180, 5), fan(0, 7, 0, 5)] }));
  assert.equal(wrong.windUsed, false);
  near(wrong.value, 8);
  const full = advance(create(range, { fans: [fan(-6, 5, 0, 4)] }));
  assert(full.vx > 0 && full.vx < 8);
  const air = advance(create(range, { fans: [fan(0, 5, 0, 4)] }));
  assert(air.vx > full.vx && air.vx < 8);
  const fast = advance(create(range, { fans: [fan(-6, 5, 0, 20)] }), 0.2);
  assert(fast.vx > 8 && fast.vx < 20);
  const lift = advance(create(range, { fans: [fan(-6, 5, 90, 12)] }), 0.1);
  assert.equal(lift.onTable, false);
  assert(lift.y > 5 && lift.vy > 0);
  advance(lift, 0.6);
  assert.equal(lift.onTable, true);
  near(lift.y, 5);
});

test('paint and pad changes before contact matter, and changes behind the ball do not', () => {
  const world = { paint: [], pads: [] };
  const run = advance(create(rebound, world), 0.55);
  world.paint = strip(0, 30, 1);
  advance(run, 1.8);
  assert.equal(run.roughUsed, false);
  world.pads[60] = { type: 'pad', strength: 0.25 };
  advance(run, 2.25);
  assert.equal(run.padUsed, true);
  near(run.y, 0.3125);
  near(run.vy, 0);
  near(run.vx, 6);
  world.pads[60].strength = 1;
  near(advance(run).value, 9);
  near(run.t, 2.5);
});

test('a vertical prismatic plate compresses and returns energy according to its stiffness', () => {
  for (const k of [200, 400]) {
    const run = advance(create(range, { springs: [spring(7, -radius, 90, 2, k)] }));
    assert.equal(run.springUsed, true);
    // After inelastic capture by the 40 g plate, the ball supplies the gravitational work.
    const energy = 30 / 1.04;
    const peak = (10 + Math.sqrt(100 + 2 * k * energy)) / k;
    near(run.springPeak, peak, 0.001);
    near(run.vx, 8);
    assert.ok(run.vy < -9.7 && run.vy > -10);
    assert.ok(run.value > 21);
    near(run.compression[0], 0);
  }
});

test('glancing contact with a plate rim redirects the finite ball outside the plate centerline', () => {
  const run = advance(create(range, { springs: [spring(8, -radius, 90, 2, 400)] }), 1.6);
  assert.equal(run.lastContact.kind, 'spring');
  assert.ok(run.lastContact.nx < 0 && run.lastContact.ny > 0);
  assert.ok(run.vx < 5 && run.compression[0] > 0.3);
  advance(run);
  near(run.compression[0], 0);
});

test('spring base, rear, shaft and side surfaces are solid, and an angled plate redirects the ball', () => {
  for (const rig of [spring(-2, 5, 90, 2, 100), spring(-2, 4, 90, 2, 100), spring(-2, 5, 0, 2, 100)]) {
    const run = advance(create(range, { springs: [rig] }));
    assert.equal(run.springUsed, true);
    assert.equal(run.stopped, false);
    assert.ok(run.x < -8 && run.vx < 0);
    near(run.value, Math.abs(run.x));
  }
  const hard = advance(create(range, { springs: [spring(7, -radius, 90, 2, 20)] }));
  near(hard.springPeak, (2 - 2 * cap) / 2);
  const angle = advance(create(range, { springs: [spring(-1, 4, 150, 2, 300)] }), 0.7);
  assert.ok(angle.springUsed && angle.y > 5 && angle.vx < 0);
});

test('both sides of a rubber capsule reflect on the surface with tangential speed preserved', () => {
  const line = { x1: 4, y1: 3, x2: 4, y2: 5, e: 0.5 };
  for (const reflector of [line, { ...line, y1: 5, y2: 3 }]) {
    const run = advance(create(range, { lines: [reflector] }), 1.3);
    assert.equal(run.lineHits, 1);
    assert.equal(run.hits.length, 0);
    near(run.lastContact.x, 4 - rubberRadius);
    near(run.lastContact.nx, -1);
    near(run.lastContact.t, (6 + 4 - rubberRadius - radius) / 8);
    near(run.vx, -4);
    near(run.vy, -5.5);
    assert.equal(advance(run).hits.length, 1);
    near(run.vy, -10);
  }
  const wall = advance(create(range, { lines: [{ ...line, e: 1 }] }));
  near(wall.vx, 8);
  near(wall.value, 2);
});

test('rubber tips are rounded and visible at a shallow approach in either order', () => {
  for (const [y1, y2] of [
    [4.647, 7],
    [7, 4.647],
  ]) {
    const line = { x1: 3.424, y1, x2: 3.424, y2, e: 0.8 };
    const run = advance(create(range, { lines: [line] }), 1.2);
    assert.equal(run.lineHits, 1);
    assert.ok(run.lastContact.nx < 0 && run.lastContact.ny < 0);
    near(Math.hypot(run.lastContact.x - 3.424, run.lastContact.y - 4.647), rubberRadius, 0.00001);
    const miss = advance(create(range, { lines: [{ ...line, y1: 5.5, y2: 7 }] }));
    assert.equal(miss.lineHits, 0);
  }
});

test('bullet CCD catches a capsule even when one solver substep travels beyond its diameter', () => {
  const line = { x1: -1, y1: 4, x2: -1, y2: 6, e: 0.8 };
  const run = advance(create({ ...range, v: 4000 }, { lines: [line] }), 0.02);
  assert.equal(run.lineHits, 1);
  near(run.vx, -3200);
  near(run.lastContact.x, -1 - rubberRadius);
  advance(run);
  assert.equal(run.hits.length, 1);
  assert(run.x < -3000);
  near(run.value, -run.x);
});

test('fast shots cannot push through a compressed plate at its travel limit', () => {
  for (const v of [20, 32, 54, 70, 150, 670]) {
    const run = create({ ...range, v }, { springs: [spring(-1, 5, 180, 2, 200)] });
    while (!run.done) {
      run.step();
      const face = -3 + run.compression[0];
      assert.ok(run.x + radius - face < 0.01);
    }
    near(run.springPeak, (2 - 2 * cap) / 2);
    assert.ok(run.vx < 0);
  }
});

test('a narrow corridor has resolved finite wall contacts on both sides', () => {
  const lines = [-6.65, -5.35].map((x) => ({ x1: x, x2: x, y1: 4, y2: 6, e: 1 }));
  const run = create(range, { lines });
  for (let i = 0; i < 120; i++) {
    run.step();
    assert.ok(Math.abs(run.x + 6) <= 0.65 - radius - rubberRadius + 0.00001);
  }
  assert.ok(run.lineHits >= 12);
});

test('rubber coating edits apply friction only to the contacted device', () => {
  const line = { id: 9, x1: 4, y1: 3, x2: 4, y2: 5, e: 0.6 };
  const smooth = advance(create(range, { lines: [line] }), 1.3);
  const world = { lines: [line] };
  const rough = advance(create(range, world), 1);
  world.lines = [{ ...line, mu: 0.25 }];
  advance(rough, 1.3);
  assert.equal(rough.roughUsed, true);
  assert.equal(smooth.roughUsed, false);
  near(rough.vx, smooth.vx);
  near(rough.vy - smooth.vy, 0.25 * 8 * 1.6);
});

test('overlap checks include the rounded endpoint, plate corners, shaft and foot, allowing tangency', () => {
  const line = { x1: 0, y1: 0, x2: 1, y2: 0 };
  const margin = radius + rubberRadius;
  assert.equal(overlaps(range, 'lines', line, { x: 0.3, y: margin }), false);
  assert.equal(overlaps(range, 'lines', line, { x: 1 + margin - 0.001, y: 0 }), true);
  const rig = spring(0, 0, 45, 3, 160);
  const check = (u, v) =>
    overlaps(range, 'springs', rig, { x: (u - v) / Math.SQRT2, y: (u + v) / Math.SQRT2 });
  assert.equal(check(3 + radius, 0), false);
  assert.equal(check(3 + 0.3, halfWidth + 0.3), true);
  assert.equal(check(1.5, shaft + radius), false);
  assert.equal(check(1.5, shaft + radius - 0.001), true);
  assert.equal(check(0.05, 1.3), true);
});

test('a high launch continues through apogee, beyond the old timeout and all the way to touchdown', () => {
  const run = create(range, {});
  run.step({ tick: 0, jx: 0, jy: 80 });
  advance(run, 10);
  assert.equal(run.done, false);
  assert(run.y > 300);
  advance(run, 17);
  assert(run.done && !run.stopped);
  near(run.high, 325, 0.015);
  const analytic = (80 + Math.sqrt(6500)) / 10;
  near(run.t, analytic, 0.001);
  near(run.value, 8 * analytic - 6, 0.005);
});

test('live changes produce deterministic replays, even if a spring is added in flight', () => {
  function replay() {
    const world = { fans: [fan(-6, 5, 0, 12)], springs: [] };
    const run = advance(create(range, world), 0.2);
    Object.assign(world.fans[0], fan(0, 5, 180, 5));
    advance(run, 0.4);
    world.fans[0].power = 0;
    advance(run, 1.3);
    world.springs.push(spring(6.9, -radius, 90, 2, 400));
    advance(run);
    assert.ok(run.springUsed && run.windUsed);
    return JSON.stringify(run);
  }
  assert.equal(replay(), replay());
});

test('a body in a closed elastic cavity times out at 10 s', () => {
  const run = advance(create(range, { lines: [-7, -1].map((x) => ({ x1: x, x2: x, y1: 4, y2: 6, e: 1 })) }));
  assert.equal(run.stopped, 'timeout');
  near(run.t, 10);
  assert.ok(run.lineHits > 10);
});

test('a sloping reflector crossing the ledge never pushes the point inside the solid', () => {
  const lines = [{ x1: -4, y1: 5.2, x2: 0, y2: 4.8, e: 0.5 }];
  const run = advance(create(range, { lines }), 1);
  assert.equal(run.lineHits, 1);
  near(run.y, 5);
  assert(run.vx < 0);
  advance(run);
  assert.equal(run.hits.length, 1);
  assert(run.x < -8);
  near(run.value, -run.x);
  assert.ok(run.vx < 0);
});

test('grading uses displayed hundredths and distinguishes shared answers from ties', () => {
  assert.deepEqual(grade(6.005, 6, 8), { winner: 'me', error: 0.01, npcError: 1.99 });
  assert.deepEqual(grade(7.001, 6, 8), { winner: 'tie', error: 1, npcError: 1 });
  assert.deepEqual(grade(7.95, 6, 8), { winner: 'npc', error: 1.95, npcError: 0.05 });
  assert.deepEqual(grade(8.004, 8, 8), { winner: 'both', error: 0, npcError: 0 });
  assert.deepEqual(grade(7, 8, 8), { winner: 'tie', error: 1, npcError: 1 });
  assert.deepEqual(grade(null, 8, 8), { winner: 'npc', error: null, npcError: null });
});

test('magnetic forces pull and repel radially; a symmetric crossing conserves energy', () => {
  for (const force of [12, -12]) {
    const run = create(range, { magnets: [{ x: -3, y: 5, force }] });
    advance(run, 0.1);
    assert.equal(run.magnetUsed, true);
    advance(run, 0.35);
    assert.equal(run.magnetUsed, true);
    assert.ok((run.vx - range.v) * force > 0);
    // Immediately beyond the opposite edge of the table, potential is
    // the same as at launch. The magnet still acts during the subsequent fall.
    while (run.x < 0) run.step();
    near(run.vx, 8, 0.005);
    advance(run);
    assert.ok((1.75 - run.t) * force > 0);
  }
  const centered = create(range, { magnets: [{ x: -6, y: 5, force: 20 }] });
  centered.step();
  assert.ok(centered.vx > 7.99 && centered.vx < 8);
});

test('a moving magnet can lift the ball and a later polarity reversal pushes it down', () => {
  const world = { magnets: [{ x: 12, y: 7, force: 25 }] };
  const run = advance(create(range, world), 0.25);
  assert.equal(run.magnetUsed, false);
  Object.assign(world.magnets[0], { x: -4, y: 5.5 });
  run.step();
  run.step();
  assert.ok(run.vy > 0 && !run.onTable);
  world.magnets[0].force *= -1;
  run.step();
  assert.ok(run.vy < 0);
});

test('a half-covered ball samples both sides of a stroke and takes strongest density on overlap', () => {
  const sand = [
    {
      points: [
        [-7, 5],
        [0, 5],
      ],
      strength: 0.4,
    },
    {
      points: [
        [-7, 6],
        [-7, 5.48],
        [0, 5.48],
      ],
      strength: 0.8,
    },
    {
      points: [
        [-7, 5.481],
        [0, 5.481],
      ],
      strength: 1,
    },
  ].map((stroke) => ({ ...stroke, fixed: true }));
  const run = advance(create(time, { sand }), 0.2);
  assert.equal(run.sandUsed, true);
  const lower = advance(create(time, { sand: [sand[0]] }), 0.2);
  const upper = advance(create(time, { sand: [{ ...sand[0], strength: 1 }] }), 0.2);
  assert(upper.vx < run.vx && run.vx < lower.vx);
  near(advance(create(time, { sand: sand.concat(sand) }), 0.2).vx, run.vx, 1e-8);
  const dot = create(range, { sand: [{ points: [[-6, 5]], strength: 0.5 }] });
  dot.step();
  assert.ok(dot.vx < 8);
});

test('new sand in flight damps both axes and can be removed mid-flight', () => {
  const world = { sand: [] };
  const run = advance(create(range, world), 1);
  near(run.vy, -2.5);
  world.sand.push({
    points: [
      [2, 4.7],
      [4, 4.3],
    ],
    strength: 1,
  });
  advance(run, 1.1);
  assert(run.vx < 8 && run.vx > 0);
  assert(run.vy > -3.5 && run.vy < 0);
  assert(run.sandUsed);
  const { vx, vy } = run;
  world.sand.length = 0;
  advance(run, 1.2);
  near(run.vx, vx);
  near(run.vy, vy - 1);
});

test('the single impulse applies once before contact and scales by mass', () => {
  const run = create(time, {});
  run.step({ tick: 0, jx: 2, jy: 4 });
  assert.ok(run.kickUsed && !run.onTable);
  near(run.vx, 7);
  near(run.vy, 2 - 10 * dt);
  advance(run, 3 * dt);
  run.step({ tick: 3, jx: -6, jy: 0 });
  near(run.vx, 7);
  const down = create(range, {});
  down.step({ tick: 0, jx: 0, jy: -6 });
  assert.ok(down.onTable);
  near(down.y, 5);
});
test('a kick can save a halted ball, or turn it back at the lip of the table', () => {
  const halted = advance(create(range, { paint: strip(0, 40, 0.8) }), 1.2);
  near(halted.vx, 0);
  halted.step({ tick: 576, jx: 4, jy: 0 });
  near(advance(halted).value, 4);
  const reversed = advance(create(range, {}), 360 * dt);
  reversed.step({ tick: 360, jx: -12, jy: 0 });
  advance(reversed, 1);
  near(reversed.x, -1);
  near(reversed.y, 5);
  assert(reversed.onTable);
});

function loadedSpring() {
  const world = { springs: [{ id: 11, ...spring(6.9, -radius, 90, 2, 400) }] };
  const run = advance(create(range, world), 1.6);
  assert.ok(run.compression[0] > 0.4);
  return { run, world };
}

test('contact persists through new snapshot objects, reordered plates and changes in k', () => {
  const control = advance(loadedSpring().run);
  const { run, world } = loadedSpring();
  const snapshot = structuredClone(world);
  snapshot.springs.unshift({ id: 12, ...spring(30, 0, 90, 1, 30) });
  Object.assign(world, snapshot);
  run.step();
  assert.equal(run.compression[0], 0);
  assert.ok(run.compression[1] > 0.4);
  assert.equal(advance(run).value, control.value);
  const softer = loadedSpring();
  const edit = structuredClone(softer.world);
  edit.springs[0].k = 160;
  Object.assign(softer.world, edit);
  softer.run.step();
  assert.ok(softer.run.compression[0] > 0.4);
  assert.ok(advance(softer.run).value < control.value && softer.run.value > 17);
});

test('moving or removing a compressed spring resets contact without creating a phantom impulse', () => {
  for (const action of ['move', 'remove']) {
    const { run, world } = loadedSpring();
    const replacement = { springs: [{ ...world.springs[0], x: 12 }] };
    const vy = run.vy;
    if (action === 'move') world.springs[0].x += 4;
    else world.springs.length = 0;
    run.step();
    near(run.vy, vy - 10 * dt);
    Object.assign(world, replacement);
    run.step();
    assert.equal(run.compression[0], 0);
    near(run.vy, vy - 20 * dt);
  }
});

test('live snapshot replays with a spring, reflector, impulse, magnet and sand are deterministic', () => {
  function replay() {
    const { run, world } = loadedSpring();
    const edit = structuredClone(world);
    edit.lines = [{ x1: 8, y1: 0.2, x2: 8, y2: 7, e: 0.4 }];

    edit.magnets = [{ x: 6.5, y: 3, force: 5 }];
    edit.sand = [
      {
        points: [
          [6, 1.6],
          [7, 2],
        ],
        strength: 0.2,
      },
    ];
    Object.assign(world, structuredClone(edit));
    run.step({ tick: 768, jx: 1, jy: 1 });
    advance(run, 1.9);
    edit.lines[0].x1 = edit.lines[0].x2 = 15;
    Object.assign(world, structuredClone(edit));
    advance(run);
    assert.ok(run.lineHits > 0 && run.springUsed && run.sandUsed && run.magnetUsed && run.kickUsed);
    assert.equal(run.stopped, false);
    return JSON.stringify(run);
  }
  assert.equal(replay(), replay());
});
