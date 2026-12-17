// Long release check. Redirect stdout to a CSV for the per-pair results.
// The left example owns gravity, so exercise both orders and self-copies.
const assert = require('node:assert/strict');
const { Physics, Experiment, Rigging, Gears, Couplings, practiceExamples } = require('./test-env.cjs');
const examples = practiceExamples().filter(Rigging.canAppend);
const ticks = Math.round(15 / Physics.dt);
const finite = Number.isFinite;
function check(a, b) {
  const { scene, layout, nextId } = Rigging.append(a.level, a.world, a.nextId, b);
  assert.equal(Physics.layoutError(scene, layout), '');
  const r = new Experiment(scene);
  r.world = layout;
  r.nextId = nextId;
  const links = scene.links.filter((j) => j.kind === 'strut').map((j) => [j.id, Couplings.span(scene, layout, j)]);
  const pairs = Gears.pairs(scene), rollers = scene.gears.filter((g) => g.rack);
  let stretch = 0, slip = 0, rolling = 0, tension = 0, speed = 0;
  r.start();
  for (let i = 0; i < ticks && !r.done; i++) {
    r.step();
    const s = r.sim;
    for (const p of r.points()) {
      if (!finite(p.x + p.y + p.vx + p.vy)) throw Error(p.id + ' invalid pose at ' + s.t);
      speed = Math.max(speed, Math.hypot(p.vx, p.vy));
    }
    for (const [id, d] of links) stretch = Math.max(stretch, Math.abs(s.axial[id].length - d));
    for (const [u, v] of pairs) {
      const dx = s.gears[u.id].turn * Gears.radius(u) + s.gears[v.id].turn * Gears.radius(v);
      slip = Math.max(slip, Math.abs(dx));
    }
    for (const g of rollers) {
      const p = s.gears[g.id];
      rolling = Math.max(rolling, Math.abs(p.travel + Gears.radius(g) * p.turn));
    }
    for (const value of Object.values(s.axial ?? {})) {
      if (!finite(value.force + value.rate + value.length)) throw Error('Invalid axial reading at ' + s.t);
    }
    for (const c of Object.values(s.cords ?? {})) {
      if (!(c.tension >= 0 && finite(c.tension + c.length + c.slack))) throw Error('Invalid strand at ' + s.t);
      tension = Math.max(tension, c.tension);
    }
  }
  assert.equal(r.tick, ticks);
  assert(stretch < 0.001, 'strut error ' + stretch);
  assert(slip < 0.001, 'pitch error ' + slip);
  assert(rolling < 0.001, 'rolling error ' + rolling);
  return [r.tick, r.sim.t, stretch, slip, rolling, tension, speed];
}
let passed = 0;
console.log('left,right,ticks,time_s,strut_error_m,mesh_error_m,rack_error_m,max_tension_N,max_speed_m_s');
for (const a of examples) {
  for (const b of examples) {
    try {
      const row = check(a, b);
      console.log([a.name, b.name, ...row].join(','));
      passed++;
    } catch (error) {
      console.error(a.name, '+', b.name, error.message);
      process.exitCode = 1;
    }
  }
  console.error(a.name, passed + '/' + examples.length ** 2);
}
