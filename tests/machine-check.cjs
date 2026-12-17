// Long release check. Redirect stdout to a CSV for the per-pair results.
// The left example owns gravity, so exercise both orders and self-copies.
const assert = require('node:assert/strict');
const { Physics, Experiment, Rigging, Gears, Couplings, Assembly, practiceExamples } = require('./test-env.cjs');
const linked = process.argv.includes('--linked');
const examples = practiceExamples().filter(Rigging.hasApparatus).filter((e) => !linked || seat(e));
const ticks = Math.round((linked ? 3 : 15) / Physics.dt);
const finite = Number.isFinite;
// Use a material point on each drawing. Drive a crank off-axis, let a
// loose bar turn, or pull the end mass. Sand-only drawings have no seat.
function seat(e, ids) {
  const id = (key) => ids ? ids.get(key) : key;
  const g = e.level.gears.at(-1);
  if (g) return { gear: id(g.id), t: 0.68, angle: ids ? 125 : 55 };
  const bar = e.world.lines.find((o) => o.kind === 'rod' && !o.bend);
  if (bar) return { rod: id(bar.id), t: ids ? 0.08 : 0.92 };
  const mass = e.level.balls.at(ids ? 0 : -1);
  return mass && id(mass.id);
}
function check(a, b) {
  const { scene, layout, nextId, ids } = Rigging.append(a.level, a.world, a.nextId, b);
  let spring, damper, initial, peak = 0, dissipated = 0, stroke = 0;
  if (linked) {
    const u = seat(a), v = seat(b, ids);
    spring = Assembly.connect(scene, 'spring', u, v, [], layout);
    damper = Assembly.connect(scene, 'damper', u, v, [], layout);
    spring.k = 6;
    initial = spring.rest;
    spring.rest = initial - 0.12;
    damper.c = 0.25;
    Assembly.freeGuides(scene);
  }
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
    if (linked) {
      const points = r.points();
      const pin = (p) => Rigging.point(scene, layout, p, s, points);
      const p = pin(spring.a), q = pin(spring.b);
      const length = Math.hypot(p.x - q.x, p.y - q.y);
      const f = s.axial[spring.id], d = s.axial[damper.id];
      assert(Math.abs(f.length - length) < 1e-6 && Math.abs(d.length - length) < 1e-6);
      assert(Math.abs(f.force - spring.k * (length - spring.rest)) < 1e-5);
      assert(d.force * d.rate >= 0);
      peak = Math.max(peak, Math.abs(f.force + d.force));
      stroke = Math.max(stroke, Math.abs(length - initial));
      // Right-endpoint estimate of the heat dissipated by the dashpot.
      dissipated += d.force * d.rate * Physics.dt;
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
  const row = [r.tick, r.sim.t, stretch, slip, rolling, tension, speed];
  if (linked) {
    assert(stroke > 1e-6 && peak > 0 && dissipated > 0, 'no relative motion across drawings');
    row.push(Rigging.tag(spring.a), Rigging.tag(spring.b), stroke, peak, dissipated);
  }
  return row;
}
let passed = 0;
console.log('left,right,ticks,time_s,strut_error_m,mesh_error_m,rack_error_m,max_tension_N,max_speed_m_s' +
  (linked ? ',left_anchor,right_anchor,max_stroke_m,max_axial_force_N,damping_loss_J' : ''));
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
