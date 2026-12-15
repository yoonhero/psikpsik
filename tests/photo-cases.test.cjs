const test = require('node:test');
const assert = require('node:assert/strict');
const { PhotoCases, Puzzles } = require('./test-env.cjs');

const develop = (page) => {
  const records = PhotoCases.negatives(page.id);
  for (const r of records) {
    r.start();
    r.seek(Infinity);
    assert.ok(r.sim.done && !r.sim.stopped);
  }
  return PhotoCases.develop(page.id, records);
};
const [spring, arc, impulse] = PhotoCases.pages;

test('only one of 24 photograph orders follows the measured motion of the spring', () => {
  const shots = develop(spring);
  let visits = 0;
  const successes = [];
  const visit = (seq) => {
    if (seq.length === 4) {
      visits++;
      if (PhotoCases.judge(spring, shots, seq).pass) successes.push(seq);
      return;
    }
    for (const i of shots.keys()) if (!seq.includes(i)) visit([...seq, i]);
  };
  visit([]);
  assert.equal(visits, 24);
  assert.equal(successes.length, 1);
  const [a, b, c, d] = successes[0].map((i) => shots[i]);
  assert.ok(a.gap > 0.25 && d.gap > 0.25 && Math.abs(a.gap - d.gap) < 0.01);
  assert.ok(b.compression > 0.3 && c.compression > 0.3);
  assert.ok(a.p.vx > 0 && b.p.vx > 0 && c.p.vx < 0 && d.p.vx < 0);
  assert.deepEqual(PhotoCases.pick(spring, [1, 2, 0], 2), [1, 0]);
});

test('the pair of shutters one second apart is unique among the 21 pairs and can be picked in either order', () => {
  const shots = develop(arc), solutions = [];
  for (let i = 0; i < shots.length; i++) for (let j = 0; j < i; j++) {
    const chosen = PhotoCases.pick(arc, [i], j);
    assert.deepEqual(chosen, [j, i]);
    if (PhotoCases.judge(arc, shots, chosen).pass) solutions.push(chosen);
  }
  assert.equal(solutions.length, 1);
  const [a, b] = solutions[0].map((i) => shots[i]);
  assert.ok(Puzzles.same(a.t, 0.5) && Puzzles.same(b.t, 1.5));
  assert.ok(Puzzles.same(a.p.y, 3.75) && Puzzles.same(b.p.y, 3.75));
  assert.ok(a.p.vy > 0 && b.p.vy < 0);
  assert.ok(PhotoCases.judge(arc, shots, [...solutions[0]].reverse()).pass);
  assert.equal(PhotoCases.judge(arc, shots, [1, 1]), null);
  assert.equal(PhotoCases.judge(arc, shots, [1, 99]), null);
});

test('one unforced collision and two genuine impulses are distinguishable from the visible velocity labels', () => {
  const shots = develop(impulse);
  let correct = 0;
  for (const [i, s] of shots.entries()) {
    const pass = PhotoCases.judge(impulse, shots, [i]).pass;
    if (pass) correct++;
    assert.equal(pass, !s.p.kickUsed);
    assert.equal(Math.round(s.p.vx) + 2 * Math.round(s.b.vx), pass ? 6 : 8);
    assert.ok(Puzzles.same(s.total - s.initial, pass ? 0 : 2));
  }
  assert.equal(correct, 1);
  assert.deepEqual(PhotoCases.pick(impulse, [0], 1), [1]);
});
