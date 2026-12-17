const test = require('node:test'),
  assert = require('node:assert/strict');
const { Experiment, Physics, Couplings, Gears, practiceExamples } = require('./test-env.cjs');
const examples = practiceExamples();
for (const [index, s] of examples.entries())
  test('example ' + s.name, () => {
    assert(Physics.canStart(s.level, s.world));
    if (s.level.g > 0) assert(Physics.create(s.level, s.world).planet);
    assert(Physics.clearance(s.level, s.world.lines, s.world.springs));
    const r = new Experiment(s.level);
    r.world = s.world;
    r.start();
    const struts = s.level.links.filter((j) => j.kind === 'strut')
      .map((j) => [j.id, Couplings.span(s.level, s.world, j)]);
    const mesh = Gears.pairs(s.level);
    let maxERR = 0, maxStretch = 0, maxSlip = 0;
    while (!r.sim.done && r.tick < 480 * 80) {
      r.step();
      const { x, y } = r.sim;
      assert(Number.isFinite(x + y));
      if (struts.length) {
        for (const p of r.points()) assert(Number.isFinite(p.x + p.y + p.vx + p.vy));
        for (const [id, initial] of struts) {
          const v = r.sim.axial[id];
          assert(Number.isFinite(v.force));
          maxStretch = Math.max(maxStretch, Math.abs(v.length - initial));
        }
        for (const [a, b] of mesh) {
          const gears = r.sim.gears;
          const drift = Gears.radius(a) * gears[a.id].turn + Gears.radius(b) * gears[b.id].turn;
          maxSlip = Math.max(maxSlip, Math.abs(drift));
        }
      }
      if (!index) maxERR = Math.max(maxERR, Math.abs(Math.hypot(x - 6.5, y - 3.35) - 2.5));
    }
    assert(r.done);
    if (struts.length) {
      assert(r.sim.t >= 15, 'stopped before full run');
      assert(maxStretch < 0.0005, 'strut error ' + maxStretch);
      assert(maxSlip < 0.0005, 'pitch displacement error ' + maxSlip);
    }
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
    if (s.name === '지구 원궤도') {
      assert.equal(r.sim.sky.result, 'orbit');
      assert(!r.sim.planet.satelliteMu);
    }
    if (s.name === '달로 보내기') assert.equal(r.sim.sky.result, 'moon');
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
