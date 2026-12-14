const test = require('node:test');
const assert = require('node:assert/strict');
const { Physics: P, Orbit: O, Assembly: A, Air, Magnet } = require('./test-env.cjs');

const remote = 50_000_000;
const r0 = 6_371_000 + 4.43;
const mu = 3.986004418e14;
const close = (actual, expected, eps) => assert(Math.abs(actual - expected) < eps, actual + ' ≠ ' + expected);
function launch(world, m = 1, v = 11200, angle = 90) {
  const l = A.terrestrial({ h: 0, balls: [A.ball('A', -6, 4, m, v, angle)] });
  const s = P.create(l, world);
  for (let i = 0; i < 61000 && !s.done; i++) s.step();
  assert(s.done);
  return s;
}

test('a fan blowing away from the path still allows a complete orbit or escape', () => {
  const fan = { id: 3, x: 100, y: 60, angle: 90, width: 2, power: 32 };
  const orbit = launch({ fans: [fan] }, 1, Math.sqrt(mu / r0), 0);
  assert.equal(orbit.sky.result, 'orbit');
  close(orbit.t, 2 * Math.PI * Math.sqrt(r0 ** 3 / mu), 0.001);
  const flight = launch({ fans: [{ ...fan, angle: 0 }] });
  assert.equal(flight.sky.result, 'escape');
  close(O.conic(flight.planet, flight).energy, 11200 ** 2 / 2 - mu / r0, 0.001);
  for (const s of [flight, orbit]) {
    assert.equal(s.windUsed, false);
    close(s.flowDistance[3], fan.power * s.t, 1e-6);
  }
});

test('a distant jet can recapture a positive-energy launch on the way out', () => {
  // Reference from an independent DOP853 integration in coordinates centred
  // on the jet. Resolve both crossings (outgoing and much wider incoming)
  // and stop at r = 6371000.43 m. Test times are in physical seconds.
  for (const [m, power, width, time, x, vx] of [
    [0.1, 20, 1, 33646.306284943, 69416.344095, -50.8269674],
    [1, 26, 2, 68487.344719475, 70998.797106, -64.0415425],
    [20, 32, 4, 1294082.910659, 13852.388897, -14.9049631],
  ]) {
    const fan = { id: 2, x: -7, y: remote, angle: 0, width, power };
    const s = launch({ fans: [fan] }, m);
    assert.equal(s.sky.result, 'return');
    assert(s.windUsed && !s.sky.outbound);
    close(s.t, time, 0.002);
    close(s.x, x, 0.002);
    close(s.vx, vx, 2e-6);
    close(s.flowDistance[2], s.t * power, 2e-6);
  }
});

test('a stationary shield casts the same wind shadow during a long step as on the launch pad', () => {
  const fan = { id: 1, x: -12, y: remote, angle: 0, width: 2, power: 26 };
  const wall = { id: 2, x1: -9, y1: remote - 10, x2: -9, y2: remote + 10, e: 1 };
  const exposed = launch({ fans: [fan] });
  const sheltered = launch({ fans: [fan], lines: [wall] });
  assert.equal(exposed.sky.result, 'return');
  assert.equal(sheltered.sky.result, 'escape');
  assert(!sheltered.windUsed && !sheltered.lineHits);
  close(O.conic(sheltered.planet, sheltered).energy, 11200 ** 2 / 2 - mu / r0, 0.001);
});

test('passing a distant magnet conserves mechanical energy including its potential', () => {
  for (const [m, force] of [[0.1, -90], [1, 90], [20, 25]]) {
    const magnet = { id: 2, x: -7, y: remote, force };
    const s = launch({ magnets: [magnet] }, m);
    assert.equal(s.sky.result, 'escape');
    assert(s.magnetUsed && s.vx * force < 0 && s.y > remote);
    const d2 = (s.x - magnet.x) ** 2 + (s.y - magnet.y) ** 2;
    const potential = -force * (1 + 1.35 ** 2) ** 2.5 / (3 * m * (d2 + 1.35 ** 2) ** 1.5);
    close(O.conic(s.planet, s).energy + potential, 11200 ** 2 / 2 - mu / r0, 0.001);
  }
});

test('the outward work bounds cover the full wind profile and both magnetic polarities', () => {
  const fan = { x: 0, y: 0, power: 32, width: 4, angle: 0 };
  const f = Air.nozzle(fan);
  for (const x of [0.01, 2, 47, 800, 50000, 1e8]) {
    for (const lane of [0, 0.1, -0.5, 1, -1.5, 4, 18]) {
      const y = lane * Air.width(fan, x);
      const sample = Air.sample(f, x, y);
      assert((x * x + y * y) * sample.fill <= Air.tail(fan));
    }
    for (const force of [90, -90]) {
      const magnet = { x: 0, y: 0, force };
      const { fx } = P.fieldAt({ magnets: [magnet] }, { x, y: 0 });
      assert(Math.abs(fx) * x ** 4 <= Magnet.tail(magnet) * (1 + 1e-14));
    }
  }
});
