const test = require('node:test'),
  assert = require('node:assert/strict');
const { Experiment, Physics, q, spring, ramp, edit } = require('./test-env.cjs');
const base = () => {
  let r = new Experiment(q);
  r.world.springs.push({ ...spring });
  r.start();
  return r;
};
test('replaying and random access use the same poses and poses never retain future hits', () => {
  const r = base();
  r.seek(776);
  const x = r.sim.compression[0];
  const t = r.tick;
  const engine = r.solver;
  r.seek(4800);
  const end = r.end,
    actual = r.sim.value;
  for (const f of [1, 0.1, 0.55, 0.95, 0.25, 0, 0.78, 0.4, 1]) {
    r.seek(Math.round(end * f));
    assert.equal(r.sim.hits.length, +(f === 1));
    assert.equal(r.solver, engine);
  }
  r.seek(t);
  assert.equal(r.sim.compression[0], x);
  r.seek(end);
  assert.equal(r.sim.value, actual);
});
test('a past edit while loaded, followed by a second event, agrees with a fresh run', () => {
  const make = (rewind) => {
    const r = base();
    if (rewind) r.seek(3000);
    r.seek(776);
    edit(r, (w) => (w.springs[0].k = 380));
    r.seek(850);
    edit(r, (w) => w.lines.push({ ...ramp }));
    r.seek(4800);
    return r;
  };
  const r = make(true),
    live = make(false);
  assert.equal(r.sim.lineHits, 1);
  assert.deepEqual(r.sim, live.sim);
  assert.deepEqual(r.path, live.path);
  assert.deepEqual(r.impacts, live.impacts);
});
test('discarding future edits keeps undo and redo complete', () => {
  const r = base();
  r.seek(850);
  edit(r, (w) => w.lines.push({ ...ramp }));
  r.seek(4800);
  const result = r.sim.value;
  r.seek(712);
  edit(r, (w) => w.magnets.push({ id: 3, x: 3, y: 2, force: 22 }));
  r.seek(4800);
  assert.equal(r.world.lines.length, 0);
  const b = r.sim.value;
  r.restore(true);
  assert.equal(r.tick, 712);
  r.seek(4800);
  assert.equal(r.sim.value, result);
  r.restore(false);
  assert.equal(r.sim.value, b);
  assert.equal(r.world.lines.length, 0);
});
test('a single intervention at launch or mid-flight survives replay and undo', () => {
  for (const tick of [0, 300]) {
    const r = base();
    r.seek(4800);
    const first = r.sim.value;
    r.seek(tick);
    assert(r.addKick(2, 1));
    r.seek(4800);
    const second = r.sim.value;
    assert.notEqual(first, second);
    r.seek(0);
    assert.equal(r.kick.tick, tick);
    r.seek(4800);
    assert.equal(r.sim.value, second);
    r.restore(true);
    r.seek(4800);
    assert.equal(r.sim.value, first);
    r.restore(false);
    r.seek(4800);
    assert.equal(r.sim.value, second);
  }
});
test('the right piston stays loaded when a different one is removed at the exact playhead', () => {
  const r = new Experiment(q);
  r.world.springs.push({ ...spring, x: 2, id: 9 }, { ...spring });
  r.start();
  r.seek(776);
  const x = r.sim.compression[1];
  assert(x > 0.35);
  edit(r, (w) => w.springs.shift());
  assert.deepEqual(r.sim.compression, [x]);
  r.seek(1110);
  r.seek(776);
  assert.deepEqual(r.sim.compression, [x]);
  r.restore(true);
  assert.deepEqual(r.sim.compression, [0, x]);
  r.restore(false);
  assert.deepEqual(r.sim.compression, [x]);
});
test('bounded work resumes after interrupted seeks and edits, without changing the trajectory', () => {
  const r = base();
  r.seek(4500);
  r.seek(730);
  edit(r, (w) => (w.springs[0].k = 360));
  assert.equal(r.prepare(0), false);
  assert.equal(r.tick, 730);
  r.seek(671);
  edit(r, (w) => w.lines.push({ ...ramp }));
  let turns = 0;
  while (!r.seek(4800, performance.now() + 0.6) && turns < 4000) turns++;
  const fresh = base();
  fresh.seek(671);
  edit(fresh, (w) => w.lines.push({ ...ramp }));
  fresh.seek(4800);
  assert.deepEqual(r.sim, fresh.sim);
  assert(turns > 0);
});
