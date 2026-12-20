const test = require('node:test');
const assert = require('node:assert/strict');
const { Assembly: A, Physics, Experiment, Measures } = require('./test-env.cjs');
const near = (a, b, tolerance = 1e-5) => assert(Math.abs(a - b) < tolerance, a + ' ≠ ' + b);
const dot = (x, y, strength = 1) => ({ id: 1, points: [[x, y]], size: 0.2, strength });
const sheet = (options = {}) => A.paper({ balls: [], h: 0, ...options });
function start(sand, world = {}, options) {
  const r = new Experiment(sheet(options));
  Object.assign(r.world, { sand }, world);
  assert(r.playable);
  r.start();
  return r;
}
const fan = { id: 2, x: -2, y: 3, width: 1.4, angle: 0, power: 24 };
const wall = { id: 3, x1: -1, y1: 0, x2: -1, y2: 6, e: 0.5 };

test('sand readings separate strokes, weight particles by mass and include both outer radii', () => {
  const s = { grains: [0, 1, 3, 5, 100, 50], grainMass: [1, 3, 7], grainIds: [9, 9, 4] };
  const p = Measures.sand(s, 9);
  near(p.x, 2.25);
  near(p.y, 4);
  near(p.mass, 4);
  assert.equal(p.count, 2);
  near(p.width, 3 + 2 * 0.063);
  near(Measures.sand(s, 4).width, 2 * 0.063);
  assert.equal(Measures.sand(s, 2), undefined);
});

test('a sand graph follows the film on rewind and excludes fixed coatings from the CSV', () => {
  const r = start([dot(0, 4), { ...dot(3, 3, 0.5), id: 2 }, { ...dot(8, 5), id: 3, fixed: true }]);
  const [, initialY, secondX] = r.sim.grains;
  r.seek(240);
  const columns = Measures.columns(r);
  const read = (key) => columns.find((c) => c.key === key).read(r.sim);
  near(read('sand1_center_y_m'), r.sim.grains[1] + Physics.radius);
  near(read('sand2_center_x_m'), secondX);
  near(read('sand2_mass_kg'), read('sand1_mass_kg') / 2);
  const header = Measures.csv(r).split('\r\n')[0];
  assert.match(header, /sand1_center_y_m/);
  assert.match(header, /sand2_width_m/);
  assert.doesNotMatch(header, /sand3_/);
  r.seek(0);
  near(read('sand1_center_y_m'), initialY + Physics.radius);
});

test('sand alone falls under the selected gravity, settles and has no hidden ball', () => {
  for (const g of [0, 1.62, 10]) {
    const r = start([dot(0, 4)], {}, { g });
    assert.deepEqual(r.points(), []);
    const [x, y] = r.sim.grains;
    assert.equal(r.sim.grains.length, 2);
    r.seek(240);
    near(r.sim.grains[0], x);
    near(r.sim.grains[1], y - g * 0.5 ** 2 / 2, 0.006);
    if (g) {
      r.seek(1920);
      near(r.sim.grains[1], 0.063 - Physics.radius);
    }
  }
});

test('a tall unsupported column collapses laterally without losing mass', () => {
  const r = start([{ ...dot(0, 0), points: [[0, 0], [0, 4]], size: 1 }]);
  const initial = r.sim.grainMass.slice();
  r.seek(3 / Physics.dt);
  const x = r.sim.grains.filter((_, i) => i % 2 === 0);
  const y = r.sim.grains.filter((_, i) => i % 2 === 1);
  assert.deepEqual(r.sim.grainMass, initial);
  assert(Math.max(...x) - Math.min(...x) > 2);
  assert(Math.min(...y) > -Physics.radius && Math.max(...y) < 2);
});

test('wind moves light grains farther, respects walls and a reversed jet reverses transport', () => {
  const drift = (strength, lines = [], direction = 1) => {
    const fans = [{ ...fan, x: -2 * direction, angle: direction === 1 ? 0 : 180 }];
    const r = start([dot(0, 3, strength)], { fans, lines }, { plan: true });
    const x = r.sim.grains[0];
    r.seek(240);
    return r.sim.grains[0] - x;
  };
  assert(drift(0.3) > drift(1) && drift(1) > 1);
  near(drift(1, [wall]), 0);
  assert(drift(1, [], -1) < -1);
  const r = start([dot(0, 3)], { fans: [fan], lines: [{ ...wall, x1: 1, x2: 1 }] }, { plan: true });
  r.seek(480);
  assert(r.sim.grains[0] < 1 - Physics.rubberRadius && r.sim.grains[0] > 0.6);
});

test('ball and grain exchange equal and opposite impulses and dissipate kinetic energy', () => {
  const r = start([dot(2, 0)], {}, { plan: true, balls: [A.ball('A', 0, 0, 1, 8)] });
  const mass = r.sim.grainMass[0];
  r.seek(240);
  const s = r.sim;
  assert(s.sandUsed && s.vx < 8 && s.grains[0] > 2);
  const vx = (s.grains[0] - r.poses[230].grains[0]) / (10 * Physics.dt);
  const vy = (s.grains[1] - r.poses[230].grains[1]) / (10 * Physics.dt);
  near(s.vx + mass * vx, 8);
  near(s.vy + mass * vy, 0);
  assert(s.vx ** 2 + s.vy ** 2 + mass * (vx ** 2 + vy ** 2) < 64);
  const impulse = r.poses.reduce((sum, p) => sum + (p.sandFx || 0) * Physics.dt, 0);
  near(impulse, s.vx - 8);
  const hit = r.poses.find((p) => p.sandFx);
  near(Physics.fieldAt(r.world, hit).fx, hit.sandFx);
  near(Physics.fieldAt(r.world, { x: 2, y: 0, vx: 8 }).fx, 0);
});

test('rewind, changing fan power and branching preserve the grains already in flight', () => {
  const r = start([dot(0, 3)], { fans: [{ ...fan }] });
  const original = r.sim.grains.slice();
  r.seek(140);
  const before = r.sim.grains.slice();
  r.world.fans[0].power = 0;
  r.change('fans');
  r.seek(340);
  const after = r.sim.grains.slice();
  assert(after[0] > before[0] && after[1] < before[1]);
  r.seek(0);
  assert.deepEqual(r.sim.grains, original);
  r.seek(160);
  r.change();
  r.seek(340);
  assert.deepEqual(r.sim.grains, after);
  r.world.sand.push({ ...dot(1, 6), id: 4 });
  r.change('sand');
  r.step();
  assert.equal(r.sim.grains.length, 4);
  assert(r.sim.grains[0] > after[0]);
  r.world.sand.shift();
  r.change('sand');
  r.step();
  assert.deepEqual(r.sim.grainIds, [4]);
});

test('fixed thin bands use the circular segment area independent of angle', () => {
  const t = 0.1 / Physics.radius;
  const area = 2 * (Math.asin(t) + t * Math.sqrt(1 - t ** 2)) / Math.PI;
  for (let angle = 0; angle < 180; angle++) {
    const x = 3 * Math.cos(angle * Math.PI / 180), y = 3 * Math.sin(angle * Math.PI / 180);
    const band = { ...dot(0, 0), fixed: true, points: [[-x, -y], [x, y]] };
    near(Physics.sandFraction([band], 0, 0), area);
  }
});

test('a falling grain compresses a real spring plate and stays above its face', () => {
  const spring = { id: 3, x: 0, y: -Physics.radius, angle: 90, length: 2, k: 240 };
  const r = start([dot(0, 4)], { springs: [spring] });
  r.seek(800);
  assert(r.sim.springPeak > 0.02);
  for (const s of r.poses)
    assert(s.grains[1] > spring.y + spring.length - s.compression[0] + 0.045);
});

test('a live erasure and density change do not reset the remaining grains', () => {
  const r = start([{ ...dot(0, 4), size: 0.6 }]);
  r.seek(210);
  const { grains, grainIds, grainKeys, grainMass } = r.sim;
  r.world.sand[0].erased = { [grainKeys[0]]: true };
  r.world.sand[0].strength = 0.5;
  r.change('sand');
  r.step();
  assert.equal(r.sim.grainIds.length, grainIds.length - 1);
  assert(!r.sim.grainKeys.includes(grainKeys[0]));
  near(r.sim.grainMass[0], grainMass[1] / 2);
  assert(r.sim.grains[1] < grains[3]);
  near(r.sim.grains[0], grains[2]);
});

test('overpainting a strip neither duplicates grains nor changes the fixed strip area', () => {
  const layer = { ...dot(0, 2), points: [[0, 2], [3, 2]] };
  const low = { ...layer, id: 2, strength: 0.2 };
  const once = start([layer]), twice = start([low, layer]);
  assert.deepEqual(twice.sim.grains, once.sim.grains);
  assert.deepEqual(twice.sim.grainMass, once.sim.grainMass);
  low.points = [[3, 2], [1, 2], [0, 2]];
  near(Physics.sandFraction([layer, low], 1, 2), Physics.sandFraction([layer], 1, 2));
});
test('remote grains keep sub-centimetre separation and cannot be seeded inside Earth or the Moon', () => {
  const { Orbit } = require('./test-env.cjs');
  const l = A.terrestrial({ h: 4, balls: [], withMoon: true });
  const field = Orbit.system(l, Physics.radius), moon = Orbit.moon(field, 0);
  const y = field.cy - Orbit.earth - 1;
  const s = Physics.create(l, {
    sand: [
      dot(-3, y), { ...dot(-2.8, y), id: 2 }, { ...dot(0, field.cy), id: 3 },
      { ...dot(moon.x, moon.y), id: 4 }, { ...dot(moon.x, moon.y + Orbit.lunar + 10), id: 5 },
    ],
  });
  assert.deepEqual(s.grainIds, [1, 2, 5]);
  const original = s.grains;
  near(original[2] - original[0], 0.2, 1e-6);
  near(original[1], y, 0.002);
  near(original[4], moon.x, 0.002);
  near(original[5], moon.y + Orbit.lunar + 10, 0.002);
  for (let i = 0; i < 4; i++) s.step();
  assert(s.grains[1] > original[1]);
  assert(s.grains[5] < original[5]);
});
