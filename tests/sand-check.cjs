// Run directly with node tests/sand-check.cjs. Measure moving grains, never
// the input brush. Reuse the actual shelf examples so the checks match play.
const assert = require('node:assert/strict');
const { Experiment, Assembly, Physics, practiceExamples } = require('./test-env.cjs');
const examples = practiceExamples();
function trial(name, edit) {
  const example = examples.find((e) => e.name === name);
  const r = new Experiment(example.level);
  r.world = structuredClone(example.world);
  edit?.(r.world);
  assert(r.playable && !r.level.balls.length);
  r.start();
  return r;
}
function measure(r, seconds) {
  r.seek(seconds / Physics.dt);
  const { grains, grainMass, t } = r.sim;
  assert(Math.abs(t - seconds) < 1e-8);
  assert(grains.length > 0 && grains.length === 2 * grainMass.length);
  assert.deepEqual(grainMass, r.poses[0].grainMass);
  let below = 0, x = 0, top = -Infinity;
  for (let i = 0; i < grains.length; i += 2) {
    const y = grains[i + 1];
    assert(Number.isFinite(grains[i] + y) && y >= -Physics.radius);
    if (y < 3.5) below++;
    x += grains[i];
    top = Math.max(top, y);
  }
  return { seconds, count: grains.length / 2, below, meanX: x / grainMass.length, top };
}
const glass = trial('모래시계');
const flow = [0, 1, 2, 4, 6, 8].map((t) => measure(glass, t));
console.table(flow);
assert.equal(flow[0].below, 0);
for (let i = 1; i < flow.length; i++) assert(flow[i].below > flow[i - 1].below);
assert.equal(measure(glass, 10).below, flow[0].count);
const closed = trial('모래시계', (w) =>
  w.lines.push({ id: 99, x1: 4.5, y1: 3.5, x2: 5.5, y2: 3.5, e: 0 }),
);
assert.equal(measure(closed, 4).below, 0, 'grains went through a sealed neck');
closed.world.lines.pop();
closed.change('lines');
assert(measure(closed, 5).below > 0);
console.log('Closed neck: no leakage in 4 s, flow resumes after opening');

const blowing = trial('바람에 날리는 모래');
const still = trial('바람에 날리는 모래', (w) => { w.fans[0].power = 0; });
const wind = [0, 0.6, 1, 3].map((t) => measure(blowing, t));
const calm = measure(still, 1);
console.table(wind);
assert(wind[1].top > wind[0].top + 0.5);
assert(wind[2].meanX > calm.meanX + 4);
assert(wind[3].top < wind[1].top && wind[3].meanX < 12);
console.log('No fan, mean x at 1 s (m):', calm.meanX);

const speeds = [0, 15, 45, 87, 90, 180].map((angle) => {
  const x = Math.cos(angle * Math.PI / 180), y = Math.sin(angle * Math.PI / 180);
  const level = Assembly.paper({ plan: true, h: 0, balls: [Assembly.ball('A', 0, 0, 1, 8, angle)] });
  const s = Physics.create(level, {
    sand: [{ points: [[-x, -y], [10 * x, 10 * y]], size: 0.2, strength: 1 }],
  });
  for (let i = 0; i < 1 / Physics.dt; i++) s.step();
  assert(s.sandUsed);
  return Math.hypot(s.vx, s.vy);
});
console.log('Rotated narrow strip, speed after 1 s (m/s):', speeds);
assert(Math.max(...speeds) - Math.min(...speeds) < 0.001);
