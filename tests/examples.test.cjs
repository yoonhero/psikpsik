const test = require('node:test'),
  assert = require('node:assert/strict');
const { Experiment, Physics, Assembly } = require('./test-env.cjs');
const fs = require('node:fs');
const examples = Function(
  'Assembly',
  'Experiment',
  'Physics',
  fs.readFileSync(__dirname + '/../src/rigs.js', 'utf8') +
    '\n' +
    fs.readFileSync(__dirname + '/../src/examples.js', 'utf8') +
    '\nreturn practiceExamples()',
)(Assembly, Experiment, Physics);
for (const [index, s] of examples.entries())
  test('example ' + s.name, () => {
    assert(Physics.canStart(s.level, s.world));
    assert(Physics.clearance(s.level, s.world.lines, s.world.springs));
    const r = new Experiment(s.level);
    r.world = s.world;
    r.start();
    let maxERR = 0;
    while (!r.sim.done && r.tick < 480 * 80) {
      r.step();
      const { x, y } = r.sim;
      assert(Number.isFinite(x + y));
      if (!index) maxERR = Math.max(maxERR, Math.abs(Math.hypot(x - 6.5, y - 3.35) - 2.5));
    }
    assert(r.done);
    if (index === 0) assert(maxERR < 0.005, 'radius error ' + maxERR);
    else if (index < 3) {
      assert(r.sim.springPeak > 0.04);
      assert(r.sim.hingeUsed);
    }
    if (index === 3) {
      assert(r.ball.pairHits >= 4);
      assert(r.poses.slice(0, 960).some((s) => s.others[3].x > 7));
    }
    if (index === 4) assert(r.poses.some((s) => s.others[0].x > 6));
    if (index === 5) {
      assert(r.ball.t > 16.66 && r.sim.springPeak > 0.4 && r.sim.vx < 0);
      assert(Math.abs(r.sim.lastContact.x - 200.93) < 0.004);
    }
    if (index === 2) assert(r.sim.windUsed);
    console.log(
      s.name,
      't',
      r.sim.t,
      'hits',
      r.sim.hits.length,
      'boards',
      r.sim.lineHits,
      'spring',
      r.sim.springPeak,
      'drift',
      maxERR,
    );
  });
