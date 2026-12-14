const test = require('node:test');
const assert = require('node:assert/strict');
const { Physics: P, Experiment, Assembly: A, Orbit: O } = require('./test-env.cjs');
const close = (actual, expected, eps = 0.004) =>
  assert(Math.abs(actual - expected) < eps, actual + ' ≠ ' + expected);
const sheet = (speed, angle, options = {}) =>
  A.terrestrial({ h: 0, balls: [A.ball('A', -6, 4, 1, speed, angle)], ...options });
const R = 6371000, mu = 3.986004418e14;
const r0 = R + 4 + P.radius;
const escape = Math.sqrt(2 * mu / r0), circular = escape / Math.SQRT2;
const period = (a) => 2 * Math.PI * Math.sqrt(a ** 3 / mu);
function simulate(l, world = {}) {
  const s = P.create(l, world);
  for (let t = 0; !s.done && t < 65000; t++) s.step();
  assert(s.done);
  return s;
}
test('Earth and Moon use measured SI parameters, independent of the camera, speed and lab mass', () => {
  const l = sheet(0, 0, { withMoon: true });
  const s = O.system(l, P.radius);
  assert.equal(O.earth, R);
  assert.equal(O.lunar, 1737400);
  assert.equal(O.distance, 384400000);
  assert.equal(s.mu, mu);
  assert.equal(s.satelliteMu, 4.902800118e12);
  close(l.g, 9.820250487, 1e-8);
  close(2 * Math.PI * Math.sqrt(O.distance ** 3 / (s.mu + s.satelliteMu)) / 86400, 27.285, 0.005);
  close(O.speeds(mu, R).escape, 11186.13569, 0.00001);
  close(O.speeds(mu, R).circular, 7909.79240, 0.00001);
  close(O.speeds(mu, 2 * R).escape, Math.sqrt(mu / R), 1e-10);
  close(O.speeds(mu, R + 400000).circular, 7672.599, 0.01);
  const initial = P.create(sheet(0, 0), {});
  close(O.conic(initial.planet, initial).escape, 11186.131802, 0.00001);
  const high = O.conic(s, { x: s.cx, y: s.cy + 2 * R, vx: 0, vy: 8000 });
  assert.equal(high.apo, Infinity);
  close(high.peri, 0);
});
test('a 200 m/s launch stays near Earth and reaches the energy-predicted altitude', () => {
  for (const angle of [90, 0]) {
    const s = P.create(sheet(200, angle), {});
    let top = 0;
    for (let i = 0; i < 21000 && !s.hits.length; i++) {
      s.step();
      assert(!s.sky);
      top = Math.max(top, O.conic(s.planet, s).r - R);
    }
    assert.equal(s.hits.length, 1);
    if (angle === 90) {
      close(top, 1 / (1 / r0 - 200 ** 2 / (2 * mu)) - R, 0.0001);
      close(s.hits[0].t, 40.77, 0.002);
    } else {
      close(s.hits[0].x + 6, 180.57, 0.01);
      close(top, 4.43, 0.0001);
    }
  }
});
test('11 km/s vertically returns in days while 11.2 km/s escapes from the same level', () => {
  const bound = simulate(sheet(11000, 90));
  assert.equal(bound.sky.result, 'return');
  const a = 1 / (2 / r0 - 11000 ** 2 / mu);
  const fall = (r) => {
    const z = r / (2 * a);
    return 2 * Math.sqrt(a ** 3 / mu) * (Math.acos(Math.sqrt(z)) + Math.sqrt(z * (1 - z)));
  };
  close(bound.t, fall(r0) + fall(R + P.radius), 0.001);
  close(bound.y, 0, 1e-6);
  const unbound = simulate(sheet(11200, 90));
  assert.equal(unbound.sky.result, 'escape');
  close(O.conic(unbound.sky, unbound).energy, 11200 ** 2 / 2 - mu / r0, 0.0001);
  assert(unbound.vy > 0);
});
test('an ellipse preserves energy and angular momentum across the camera transition and obeys Kepler III', () => {
  const s = P.create(sheet(8500, 0), {});
  const E = 8500 ** 2 / 2 - mu / r0, a = -mu / (2 * E);
  let apogee = 0, prior = 0;
  for (let i = 0; !s.done && i < 21000; i++) {
    s.step();
    assert(s.t > prior);
    prior = s.t;
    const x = s.x + 6, y = s.y + R + P.radius, r = Math.hypot(x, y);
    close((s.vx ** 2 + s.vy ** 2) / 2 - mu / r, E, 1e-5);
    close(x * s.vy - y * s.vx, -r0 * 8500, 0.005);
    apogee = Math.max(apogee, r);
  }
  assert.equal(s.sky.result, 'orbit');
  close(apogee, 2 * a - r0, 0.5);
  close(s.t, period(a), 0.00001);
  close(Math.abs(s.sky.sweep), Math.PI * 2, 1e-9);
  assert.equal(s.hits.length, 0);
});
test('tangential launch at the surface, 400 km and geostationary altitude works in either direction', () => {
  for (const altitude of [P.radius, 400000, 35786000]) {
    const r = R + altitude;
    for (const angle of [0, 180]) {
      const s = simulate(sheet(0, 0, { balls: [A.ball('A', 0, altitude - P.radius, 1, Math.sqrt(mu / r), angle)] }));
      assert.equal(s.sky.result, 'orbit');
      close(s.t, period(r), 1e-5);
      assert.equal(s.hits.length, 0);
      close(s.y + P.radius, altitude, 1e-5);
    }
  }
});
test('an angled launch intersects the sphere, and a table can catch a returning ball', () => {
  const back = simulate(sheet(8500, 30)), table = simulate(sheet(5100, 90, { h: 4 }));
  assert.equal(back.sky.result, 'return');
  close(Math.hypot(back.x - back.sky.cx, back.y - back.sky.cy), R + P.radius, 1e-6);
  assert.equal(table.sky.result, 'return');
  assert(table.sky.landed);
  close(table.y, 4, 0.006);
});
test('parabolic escape counts, a bound trajectory beyond the chart is still bound, and inbound motion is not escape', () => {
  for (const angle of [0, 45, 90]) {
    const marginal = simulate(sheet(escape, angle));
    assert.equal(marginal.sky.result, 'escape');
    close(O.conic(marginal.sky, marginal).energy, 0, 0.0001);
  }
  const bound = simulate(sheet(escape - 0.01, 90));
  assert.equal(bound.sky.result, 'distant');
  assert(O.conic(bound.sky, bound).energy < 0);
  close(bound.t - bound.sky.entered, 30 * 86400, 0.001);
  const incoming = simulate(sheet(0, 0, { balls: [A.ball('A', 0, 50000000, 1, 12000, 270)] }));
  assert.equal(incoming.sky.result, 'return');
});
test('positive Earth-only energy is insufficient in the presence of the Moon', () => {
  const f = O.system(sheet(0, 0, { withMoon: true }), P.radius);
  const moon = O.moon(f, 0), speed = Math.hypot(moon.vx, moon.vy);
  const u = moon.vx / speed, v = moon.vy / speed;
  const r = 2 * O.distance, w = Math.sqrt(2 * mu / r) + 1;
  const p = { x: f.cx + r * u, y: f.cy + r * v, vx: w * u, vy: w * v };
  assert(O.conic(f, p).energy > 0);
  assert(!O.escaping(f, p, moon));
  assert(O.escaping(f, { ...p, vx: 1200 * u, vy: 1200 * v }, moon));
  assert.equal(simulate(sheet(escape, 90, { withMoon: true })).sky.result, 'distant');
});

test('an incoming ball beyond six Earth radii can turn an escaping launch back toward Earth', () => {
  const encounter = (offset) => simulate(A.terrestrial({ h: 0, balls: [
    A.ball('A', 0, 200000, 1, 11200, 90), A.ball('B', offset, 60000000),
  ] }));
  // Independent DOP853 integration of both radial free falls, exchanging
  // the velocities of equal masses when the centres are 0.86 m apart.
  const headOn = encounter(0);
  assert.equal(headOn.pairHits, 1);
  close(headOn.pairTime, 10097.378306649, 1e-5);
  close(headOn.lastContact.y, 55274460.2326, 0.001);
  assert.equal(headOn.sky.result, 'return');
  close(headOn.t, 29690.549770065, 1e-5);
  close(headOn.vy, -10635.710595103, 1e-5);
  assert(O.conic(headOn.planet, headOn.others[0]).energy > 0);
  const miss = encounter(25);
  assert.equal(miss.pairHits, 0);
  assert.equal(miss.sky.result, 'escape');
  assert(miss.y > miss.others[0].y + 2 * P.radius);
});

test('a faster ball behind the traveller must finish overtaking before escape is confirmed', () => {
  const s = simulate(A.terrestrial({ h: 0, balls: [
    A.ball('A', 0, 35000000, 2, 6000, 90), A.ball('B', 0, 33000000, 1, 8000, 90),
  ] }));
  assert.equal(s.pairHits, 1);
  close(s.pairTime, 1003.603949202, 1e-5);
  assert.equal(s.sky.result, 'escape');
  close(s.vy, 7122.08762015, 1e-5);
  close(s.others[0].vy, 5132.45500235, 1e-5);
});

test('diverging unbound paths and companions resting on Earth still allow timely escape', () => {
  for (const b of [
    A.ball('B', 0, -2 * (R + P.radius) - 200000, 1, 11200, 270),
    A.ball('B', 0, 60000000, 1, 6000, 90),
    A.ball('B', 0, 0),
  ]) {
    const s = simulate(A.terrestrial({ h: 0, balls: [A.ball('A', 0, 200000, 1, 11200, 90), b] }));
    assert.equal(s.sky.result, 'escape');
    assert(s.y > 5 * R - P.radius && s.y < 5.01 * R);
    assert.equal(s.pairHits, 0);
  }
});
test('free fall from 1200 km obeys the inverse square law immediately', () => {
  const high = simulate(sheet(0, 0, { balls: [A.ball('A', 0, 1200000)] }));
  const start = 1200000 + R + P.radius, u = (R + P.radius) / start;
  const time = Math.sqrt(start ** 3 / (2 * mu)) * (Math.acos(Math.sqrt(u)) + Math.sqrt(u * (1 - u)));
  assert.equal(high.sky.result, 'return');
  close(high.t, time, 1e-6);
});
test('lunar arrival requires actual contact, a flyby can return to Earth or escape', () => {
  const hit = simulate(sheet(11100, 90, { withMoon: true })),
    miss = simulate(sheet(11110, 90, { withMoon: true })),
    far = simulate(sheet(11200, 90, { withMoon: true }));
  const m = O.moon(hit.sky, hit.t);
  assert.equal(hit.sky.result, 'moon');
  close(Math.hypot(hit.x - m.x, hit.y - m.y), O.lunar + P.radius, 1e-5);
  assert.notEqual(m.x, O.moon(hit.sky, 0).x);
  // Independent DOP853 reference in the inertial barycentric frame:
  // evolve both centres, plus a test mass under their direct attraction.
  // Initial relative primary velocity is sqrt((mu + muMoon) / distance)
  // perpendicular to the separation vector, with the same initial phase.
  close(hit.t, 296722.949449058, 0.001);
  close(Math.hypot(hit.vx, hit.vy), 1754.341658295, 0.00001);
  assert.equal(miss.sky.result, 'return');
  close(miss.t, 803973.26827398, 0.001);
  close(Math.hypot(miss.vx, miss.vy), 11099.555530407, 0.00001);
  assert(miss.sky.closest > O.lunar + P.radius && miss.sky.closest < 10 * O.lunar);
  assert.equal(far.sky.result, 'escape');
  assert.equal(O.moon(P.create(sheet(50, 90), {}).planet, 0), null);
});
test('in the rotating Earth–Moon system the Jacobi integral is conserved over nine days', () => {
  const s = P.create(sheet(11110, 90, { withMoon: true }), {});
  const f = s.planet, d = O.distance, omega = Math.sqrt((mu + f.satelliteMu) / d ** 3);
  function integral() {
    const m = O.moon(f, s.t), x = s.x - f.cx, y = s.y - f.cy;
    const tidal = f.satelliteMu * (x * (m.x - f.cx) + y * (m.y - f.cy)) / d ** 3;
    const potential = -mu / Math.hypot(x, y) - f.satelliteMu / Math.hypot(s.x - m.x, s.y - m.y) + tidal;
    return 0.5 * (s.vx ** 2 + s.vy ** 2) + potential - omega * (x * s.vy - y * s.vx);
  }
  const initial = integral();
  for (let i = 0; !s.done && i < 20000; i++) {
    s.step();
    close(integral(), initial, 0.0001);
  }
  assert(s.done && s.t > 9 * 86400);
  assert(Math.abs(O.conic(f, s).energy - (11110 ** 2 / 2 - mu / r0)) > 1000);
});
test('the accelerated phase returns to the contact solver before a small obstacle at 100 km', () => {
  const line = { id: 1, x1: -9, x2: -3, y1: 100000, y2: 100000, e: 1 };
  const s = simulate(sheet(11000, 90), { lines: [line] });
  assert.equal(s.sky.result, 'return');
  assert.equal(s.lineHits, 1);
  assert(s.vy < -10999 && s.t < 20);
  close(s.lastContact.y, line.y1 - P.rubberRadius, 0.001);
});
test('a kick in orbit changes the conic and can be removed or replayed at the same instant', () => {
  const r = new Experiment(sheet(circular, 0));
  r.start();
  r.seek(2 * 480);
  const before = structuredClone(r.ball),
    { vx, vy } = before;
  const d = Math.hypot(vx, vy);
  r.addKick((-vx * 11) / d, (-vy * 11) / d);
  r.seek(480 * 62);
  assert.equal(r.ball.sky.result, 'return');
  const fallen = structuredClone(r.ball);
  const t = r.removeKick();
  r.seek(t);
  r.seek(480 * 62);
  assert.equal(r.ball.sky.result, 'orbit');
  r.restore(true);
  assert.deepEqual(r.ball, fallen);
  r.seek(2 * 480);
  assert.deepEqual(r.ball, before);
});
test('explicit flat mode keeps uniform gravity at all speeds and heights', () => {
  const r = new Experiment(A.paper({ balls: [A.ball('A', -6, 4, 0.2, 10)] }));
  r.addKick(0, 12);
  r.start();
  r.seek(6 * 480);
  assert(!r.ball.sky && !r.ball.planet);
  close(r.ball.y, 184, 0.02);
  r.seek(13 * 480);
  assert.equal(r.ball.hits.length, 1);
  const h = simulate(sheet(200, 0, { flat: true }));
  assert(!h.sky);
  assert(!P.create(sheet(200, 0, { g: 0 }), {}).planet);
  assert(!P.create(sheet(200, 0, { plan: true }), {}).planet);
});
test('neither a high initial speed nor a large impulse triggers the black hole cartoon', () => {
  const fast = simulate(sheet(15000, 0));
  assert.equal(fast.sky.result, 'escape');
  const r = new Experiment(sheet(0, 0));
  r.level.balls[0].m = 0.1;
  r.addKick(0, 10);
  r.start();
  r.seek(480 * 21);
  assert(!r.ball.sky && r.ball.kickUsed);
  r.seek(0);
  r.seek(r.removeKick());
  r.seek(2000);
  assert(!r.ball.sky);
});
test('the optional cartoon can be rewound without changing positions, inputs or the experiment', () => {
  const source = new Experiment(sheet(5, 45));
  source.addKick(0, 10);
  const before = source.snapshot();
  const r = source.inkPreview();
  assert.equal(r.inkSource, source);
  r.seek(r.durationTicks);
  assert.equal(r.ball.sky.result, 'ink');
  close(r.ball.t, 9);
  assert.equal(r.trace.length, 0);
  assert(!r.ball.kickUsed);
  assert.deepEqual(source.snapshot(), before);
  assert.equal(source.undo.length, 1);
  assert(!source.sim);
  assert.deepEqual(r.world, before.world);
  r.seek(0);
  assert(r.ball.sky.ink && !r.ball.done);
  close(r.ball.x, -6);
  close(r.ball.y, 4);
});
function secondBall(height, fixed = false) {
  const l = sheet(0, 0, { h: fixed ? 0 : 4 });
  l.balls[0].fixed = fixed;
  const r = R + P.radius + height, dy = Math.sqrt(r ** 2 - 8 ** 2);
  const b = A.addBall(l, 2, dy - R - P.radius);
  b.v = Math.sqrt(mu / r);
  b.angle = -Math.atan2(8, dy) * 180 / Math.PI;
  return l;
}
test('different masses share one centre and the choice of observer cannot change gravity', () => {
  const l = secondBall(8);
  l.balls[1].m = 5;
  l.observe = 'B';
  const s = simulate(l);
  assert.equal(s.sky.id, 'B');
  assert.equal(s.sky.cx, -6);
  assert.equal(s.sky.result, 'orbit');
  close(s.x, -6);
  close(s.y, 4);
  close(s.t, 2 * Math.PI * Math.sqrt((r0 + 4) ** 3 / mu), P.dt / 6);
});
test('crossing the atan2 seam before the chart opens still ends at the first revolution in either direction', () => {
  const r = R + 10;
  for (const sign of [-1, 1]) {
    const theta = sign * (Math.PI - 0.0005);
    const l = sheet(0, 0, { observe: 'B' });
    l.balls[0].y = 0;
    l.balls[0].fixed = true;
    const b = A.addBall(l, -6 + r * Math.cos(theta), -R - P.radius + r * Math.sin(theta));
    b.v = Math.sqrt(mu / r);
    b.angle = (theta * 180 / Math.PI + sign * 90 + 360) % 360;
    assert.equal(P.layoutError(l, {}), '');
    const s = simulate(l);
    assert.equal(s.sky.id, 'B');
    assert.equal(s.sky.result, 'orbit');
    close(s.sky.sweep, sign * 2 * Math.PI, 0.0001);
    close(s.t, 2 * Math.PI * Math.sqrt(r ** 3 / mu), P.dt / 6);
  }
});
test('the satellite can collide with a stationary lab mass on its way back', () => {
  const s = P.create(secondBall(4, true), {});
  for (let i = 0; i < 27 * 480 && !s.pairHits && !s.done; i++) s.step();
  assert.equal(s.sky.id, 'B');
  assert(s.pairHits > 0);
  assert(s.others[0].vx < 0);
});
test('a coating on the curved surface reflects the ball along the local normal at the drawn location', () => {
  const l = sheet(0, 0, { observe: 'B' });
  l.balls[0].fixed = true;
  const start = R + 5 + P.radius;
  A.addBall(l, -6 + 0.6 * start, -R - P.radius + 0.8 * start, 2);
  const pads = Object.fromEntries([0, 1, -1].map(i => 10 * (0.6 * R - 6) + i).map(i => [i, { id: 1, strength: 0.35 }]));
  assert.equal(P.layoutError(l, { pads }), '');
  const s = P.create(l, { pads });
  for (let i = 0; i < 960 && !s.hits.length; i++) s.step();
  assert(s.padUsed);
  assert(!s.sky);
  close(s.hits[0].x, 0.6 * R - 6);
  close(s.hits[0].y, -0.2 * R - P.radius);
  close(s.lastContact.nx, 0.6);
  close(s.lastContact.ny, 0.8);
  const v = 0.35 * Math.sqrt(2 * mu * (1 / (R + P.radius) - 1 / start));
  close(s.others[0].vx, 0.6 * v, 0.02);
  close(s.others[0].vy, 0.8 * v, 0.02);
});
test('grains also fall toward the same centre with no ball on the drawing', () => {
  const l = sheet(0, 0, { balls: [] });
  const s = P.create(l, { sand: [{ id: 1, points: [[20, 8]], size: 0.2, strength: 1 }] });
  const [x, y] = s.grains;
  const k = -mu / Math.hypot(x, y + R + P.radius) ** 3;
  for (let i = 0; i < 24; i++) s.step();
  close(s.grains[0] - x, 0.5 * k * x * s.t ** 2, 0.0001);
  close(s.grains[1] - y, 0.5 * k * (y + R + P.radius) * s.t ** 2, 0.0003);
});
test('placing an object on either hemisphere leaves points beyond the limb alone', () => {
  const field = O.system(sheet(0, 0), P.radius);
  for (const gap of [0, P.radius]) {
    const x = field.cx + 0.6 * (R + gap);
    for (const sign of [1, -1]) {
      const y = field.cy + sign * 0.8 * (R + gap);
      close(O.outsideY(field, x, y - sign, gap), y, 1e-8);
      close(O.outsideY(field, x, y + sign, gap), y + sign, 1e-8);
      close(O.outsideY(field, x, y + 0.1 * sign, gap, 0.2), y, 1e-8);
      close(O.outsideY(field, field.cx + R + 10, y, gap), y, 1e-8);
    }
  }
});
test('vertical pulley guides follow the globe and preserve cord length below the launch tangent', () => {
  for (const [x, y, wheelY] of [[8000, 0.4, 10], [8000, -2, 3], [R + 100, -4, -1]]) {
    const l = sheet(0, 0, { groundE: 0, balls: [A.ball('A', 0, 0)] });
    l.balls[0].fixed = true;
    const b = A.addBall(l, x, y, 4), c = A.addBall(l, x + 2, y, 1);
    A.connect(l, 'pulley', b, c).height = wheelY;
    assert.equal(P.layoutError(l, {}), '');
    const s = P.create(l, {});
    const [heavy, light] = s.others;
    for (let i = 0; i < 960; i++) {
      s.step();
      close(heavy.y + light.y, 2 * y, 1e-5);
      close(heavy.x, x, 1e-5);
      close(light.x, x + 2, 1e-5);
    }
    if (x < O.earth) {
      close(heavy.y, Math.sqrt((R + P.radius) ** 2 - x ** 2) - R - P.radius, 1e-5);
    } else {
      close(light.y, wheelY - Math.sqrt((1 + P.radius) ** 2 - 1), 1e-5);
    }
  }
});
test('loose rods, links and pulleys respect the position of the moving Moon', () => {
  const l = sheet(0, 0, { withMoon: true });
  const globe = O.system(l, P.radius);
  const m = O.moon(globe, 0);
  const bar = { id: 1, kind: 'rod', mass: 1, x1: m.x - 2, y1: m.y, x2: m.x + 2, y2: m.y, e: 1 };
  assert(!P.clearance(l, [bar], []));
  assert(P.clearance(l, [bar], [], 3600));
  const b = A.addBall(l, m.x - 2000, m.y + O.lunar - 0.1);
  const c = A.addBall(l, m.x + 2000, m.y + O.lunar - 0.1);
  A.connect(l, 'rod', b, c);
  assert.match(P.layoutError(l, {}), /달/);
  l.links.length = 0;
  b.x = m.x - 1;
  c.x = m.x + 1;
  b.y = c.y = m.y - O.lunar - 40;
  A.connect(l, 'pulley', b, c).height = m.y - O.lunar;
  assert.match(P.layoutError(l, {}), /달/);
});

test('moving or deleting the first ball cannot move Earth or the Moon', () => {
  const l = sheet(0, 0, { withMoon: true });
  const s = O.system(l, P.radius), m = O.moon(s, 0);
  A.addBall(l, 4000000, 0);
  l.balls[0].x += 1000000;
  assert.deepEqual(O.system(l, P.radius), s);
  l.balls.shift();
  assert.deepEqual(O.system(l, P.radius), s);
  assert.deepEqual(O.moon(O.system(l, P.radius), 0), m);
  const empty = A.terrestrial({ h: 0, balls: [] });
  A.addBall(empty, -R - 1, -R);
  assert.equal(O.system(empty, P.radius).cx, 0);
});

test('a companion falling to rest away from the launch point does not truncate a full orbit', () => {
  const l = sheet(circular, 0);
  A.addBall(l, 7, 1);
  const s = simulate(l);
  const other = s.others[0];
  assert.equal(s.sky.result, 'orbit');
  close(s.t, period(r0), 0.001);
  close(Math.hypot(other.x - s.planet.cx, other.y - s.planet.cy), R + P.radius, 0.00001);
  close(other.x, 7, 0.00001);
  assert(Math.hypot(other.vx, other.vy) < 0.002);
});

test('a distant board or resistance layer can prevent an apparent escape', () => {
  const y = 50_000_000;
  const line = { id: 1, x1: -8, y1: y, x2: -4, y2: y, e: 1 };
  const sand = { id: 2, points: [[-8, y], [-4, y]], size: 1, strength: 0.2, fixed: true };
  const reflected = simulate(sheet(11200, 90), { lines: [line] });
  assert.equal(reflected.sky.result, 'return');
  assert.equal(reflected.lineHits, 1);
  close(reflected.lastContact.y, y - P.rubberRadius, 0.001);
  close(reflected.vy, -Math.sqrt(11200 ** 2 + 2 * mu * (1 / (R + P.radius) - 1 / r0)), 0.001);
  const slowed = simulate(sheet(11200, 90), { sand: [sand] });
  assert.equal(slowed.sky.result, 'return');
  assert(slowed.sandUsed && Math.abs(slowed.vy) < 11200);
});

test('fast travellers resolve the joints of remote springs and pinned bars before impact', () => {
  const y = 100_000;
  const spring = { id: 1, x: -6, y: y + 6, angle: 270, length: 2, k: 230 };
  const bar = { id: 1, kind: 'rod', mass: 2, pivot: 0.5, x1: -8, y1: y, x2: -4, y2: y, e: 1 };
  for (const world of [{ springs: [spring] }, { lines: [bar] }]) {
    const s = P.create(sheet(11200, 90), world);
    for (let t = 0; t < 5000 && !s.springPeak && !s.lineHits && !s.done; t++) s.step();
    assert(s.vy < 0 && s.t > 8.9 && s.t < 9);
    if (world.lines) {
      assert.equal(s.lineHits, 1);
      close(s.rotors[1].x, -6);
      close(s.rotors[1].y, y);
      close(s.rotors[1].speed, 0, 1e-5);
    } else assert(s.springPeak > 0.1 && s.springPeak <= 0.86);
  }
});
