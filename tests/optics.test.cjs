const test = require('node:test'),
  assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const Horizon = Function(readFileSync(__dirname + '/../src/horizon.js', 'utf8') + ';return Horizon')();
test('a thin disk has an occluded centre, a lensed far side and differential rotation', () => {
  const q = Horizon.bake(52);
  assert(q.reflected > 1000 && q.reflected < q.cells.length * 0.5);
  assert(!q.cells.includes(Math.floor(q.H / 2) * q.W + q.W / 2));
  assert(q.buffer[Math.floor(q.H / 2) * q.W + q.W / 2] === 0xff000000);
  const k = (y) =>
    q.cells.findIndex(
      (v) => Math.abs((v % q.W) - q.W / 2) < 2 && Math.abs(Math.floor(v / q.W) - q.H / 2 - y * q.radius) < 2,
    );
  assert(k(-1.4) > 0);
  assert(k(1.35) > 0);
  assert(k(0.3) > 0);
  assert(q.speed.every((s, i) => s > 0 && (!i || s < q.speed[i - 1])));
  for (let i = 0; i < q.cells.length; i++) {
    assert(q.cells[i] < q.W * q.H);
    assert(q.radial[i] < q.speed.length && q.angles[i] < 1024);
    assert(q.energy[i] > 0);
  }
});
