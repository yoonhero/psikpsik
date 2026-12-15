const test = require('node:test');
const assert = require('node:assert/strict');
const { printedValue, expectedWin, pendulum, arrival } = require('./puzzle-models.cjs');
const { Puzzles, Notebook, Prediction, SecondTry, Margin, Evidence, Physics, Assembly, questions } = require('./test-env.cjs');

const examples = {
  1: { surface: 0, length: 2 },
  2: { ball: 1, when: 1.2 },
  3: { clip1: 1, clip2: 0, clip4: 2 },
  4: { arm: 0.5 },
  5: { dir: 0 },
  6: { bounce: 0.5, grip: 0 },
  7: { offset: 0, when: 1.25 },
  8: { distance: 3, stiffness: 100 },
  9: { position: 1.5, strength: 40 },
  10: { extra: 3, when: 0.5 },
};
const high = { bounce: 1, grip: 0.15 };
function run(n, input = examples[n]) {
  const r = Puzzles.prepare(n, input);
  r.start();
  r.seek(4800);
  assert.equal(r.sim.done, true, n + ' did not finish');
  return r;
}
const near = (a, b, epsilon = 0.005) => assert.ok(Math.abs(a - b) < epsilon, a + ' ≠ ' + b);

test('the ten printed questions survive the guided exam unchanged, including the two-body finish', () => {
  const before = structuredClone(questions);
  for (const n of Notebook.pages) {
    const plain = run(n, Puzzles.defaults(n)), r = run(n);
    assert.equal(Puzzles.evaluate(plain).pass, false, 'starts solved on ' + n);
    assert.equal(Puzzles.evaluate(r).pass, true, 'hint is wrong on ' + n);
    assert.equal(Margin.problems[n].hints.length, 3);
  }
  assert.deepEqual(questions, before);
  assert.equal(Puzzles.question(10).measureBoth, undefined);
});

test('1, 2 and 3 distinguish friction before landing, impulse order, and signed displacement', () => {
  near(run(1).sim.hits[0].x, Math.sqrt(8 ** 2 - 2 * 0.7 * 10 * 2));
  near(run(1, { surface: 1, length: 4 }).sim.hits[0].x, 8);
  const early = run(2, { ball: 1, when: 0.6 }).sim, late = run(2).sim;
  assert.ok(early.kickTime < early.pairTime && late.kickTime > late.pairTime);
  near(early.value, 13 / 3);
  near(late.value, 5);
  const up = run(3), down = run(3, Puzzles.defaults(3));
  near(up.sim.value, down.sim.value);
  assert.ok(up.sim.y > up.level.spawn.y && down.sim.y < down.level.spawn.y);
  assert.equal(Margin.measure(3, run(3, { ...Puzzles.defaults(3), clip1: 2 }).sim), 'A 0.00 m');
});

test('4 and 5 trade torque against inertia and distinguish the two senses of rotation', () => {
  for (const arm of Puzzles.controls[4][0].values) {
    const r = run(4, { arm });
    near(r.sim.value, 6 * 1.5 * (3 - arm) / ((3 - arm) ** 2 + 2 * arm ** 2));
    assert.equal(Puzzles.evaluate(r).pass, arm === 0.5);
  }
  const lap = run(5), radial = run(5, { dir: 6 });
  assert.ok(lap.sim.turn < 0 && radial.sim.turn > 0);
  near(lap.sim.t, Math.PI);
  near(radial.sim.t, Math.PI / 2);
});

test('6 needs two physically different arcs and 7 needs both distance and elapsed time', () => {
  for (const [a, height, t] of [[examples[6], 1.25, 3], [high, 5, 4]]) {
    const r = run(6, a);
    near(r.sim.hits[0].x, 6);
    near(r.sim.hits[1].x, 12);
    near(r.sim.t, t);
    near(Puzzles.evaluate(r).peak, height);
  }
  for (const a of [examples[7], { offset: 1.5, when: 1.5 }]) {
    const r = run(7, a);
    near(r.sim.t, 2.5);
    near(r.sim.hits[0].x, 6);
    assert.equal(Puzzles.evaluate(r).pass, true);
  }
});

test('8 and 9 require a free uphill return and a peak ahead of the lowest point', () => {
  const spring = run(8), pendulum = run(9);
  const decoy = run(8, Puzzles.defaults(8));
  near(decoy.sim.value, 5, 0.15);
  assert.ok(decoy.sim.vx > 0 && !Puzzles.evaluate(decoy).pass);
  assert.ok(spring.sim.springUsed && spring.sim.compression[0] < 0.001 && spring.sim.vx < 0);
  assert.match(Prediction.create(spring, examples[8]).insight, /떠났어/);
  const touching = run(8, { distance: 3.75, stiffness: 100 });
  near(touching.sim.value, 5, 0.15);
  assert.ok(touching.sim.vx < 0 && !Puzzles.evaluate(touching).pass && !Puzzles.separated(touching));
  near(spring.sim.value, 5, 0.15);
  const { peak } = Puzzles.evaluate(pendulum);
  assert.ok(peak > 12);
  near(pendulum.sim.value, 10, 0.2);
  assert.ok(pendulum.poses.find((p) => Puzzles.speed(p) === peak).x < pendulum.level.pivot.x);
});

test('10 records the first touchdown per body without leaking the future while rewinding', () => {
  const r = run(10);
  const { A, B } = r.sim.landings;
  near(A.x, 5);
  near(B.x, 5);
  assert.ok(B.t < A.t);
  const first = r.poses.findIndex((s) => s.landings);
  r.seek(first - 1);
  assert.equal(r.sim.landings, undefined);
  r.seek(first);
  assert.deepEqual(r.sim.landings, { B });
  assert.throws(() => Puzzles.evaluate(r));
  r.seek(r.end);
  assert.deepEqual(r.sim.landings, { A, B });
  const miss = run(10, { extra: 1, when: 0.35 });
  assert.equal(miss.sim.landings.A, undefined);
  assert.match(Margin.measure(10, miss.sim), /미착지/);
  assert.equal(Puzzles.evaluate(miss).pass, false);
});

test('the choice of problems is real and a repeated route cannot buy another mark', () => {
  let book = Notebook.read();
  const win = (n, data = examples[n]) => Notebook.mark(book, n, data, Puzzles.evaluate(run(n, data)));
  assert.deepEqual(win(10), { first: false, gained: false });
  assert.deepEqual(win(1), { first: true, gained: true });
  assert.ok(Notebook.open(book, 4) && !Notebook.open(book, 5));
  win(4);
  assert.equal(Notebook.pending(book), Notebook.chapter(2));
  win(2);
  assert.equal(Notebook.next(book, 2), 5);
  assert.deepEqual(win(6), { first: true, gained: false });
  assert.deepEqual(win(6), { first: false, gained: false });
  win(7);
  assert.equal(Notebook.open(book, 8), false);
  book = Notebook.read(JSON.parse(JSON.stringify(book)));
  assert.deepEqual(book.answers[6].low, examples[6]);
  assert.deepEqual(win(6, high), { first: true, gained: true });
  win(9);
  assert.equal(Notebook.next(book, 9), 10);
  win(10);
  assert.equal(Notebook.count(book), 7);
  assert.equal(Notebook.pending(book), undefined);
  assert.equal(Notebook.next(book, 10), 3);
  for (const n of [8, 3, 5]) win(n);
  assert.equal(Notebook.count(book), 10);
  assert.equal(Notebook.next(book, 10), undefined);
});

test('older or damaged records and out-of-range settings cannot unlock a closed chapter', () => {
  const book = Notebook.read({
    answers: { 1: { win: { surface: 1, length: 99 } }, 6: { low: high }, 10: { win: examples[10] } },
    drafts: { 2: examples[2], 1: { ...examples[1], arbitraryProperty: 42 } },
    last: 10,
  });
  assert.deepEqual(book, { answers: {}, drafts: { 1: examples[1] }, last: 1 });
  const invalid = Notebook.read({ answers: { 1: { win: Puzzles.defaults(1) }, 2: { win: examples[2] } } });
  assert.deepEqual(invalid.answers, {});
  const swapped = Notebook.read({ answers: {
    1: { win: examples[1] }, 2: { win: examples[2] }, 4: { win: examples[4] }, 6: { low: high, high: examples[6] },
  } });
  assert.equal(swapped.answers[6], undefined);
  assert.throws(() => Puzzles.prepare(1, { surface: '0', length: 1 }));
  for (const code of [null, '<img>', 'P1-B-00', 'P1-1-Z3', 'P1-5-10', 'P1-5-', 'P1-0-X', 'P1-6-12abc'])
    assert.equal(Prediction.decode(code), null);
});

test('the evidence follows the applied impulse even at contact, then distinguishes the two final landings', () => {
  const a = { ball: 1, when: 1 };
  const r = run(2, a);
  const [kick, contact] = Evidence.moments(r, a);
  assert.deepEqual([kick.label, contact.label], ['B 튕김', '충돌']);
  assert.equal(kick.tick + 1, contact.tick);
  assert.match(kick.detail, /1.00 m.s/);
  assert.match(contact.detail, /4.33 m.s/);
  assert.match(Margin.observation(2, r.sim), /튕김 → 충돌/);
  const last = run(10);
  const marks = Evidence.moments(last, examples[10]);
  assert.deepEqual(marks.map((m) => m.label), ['충돌', 'B 튕김', 'B 이탈', 'B 착지', 'A 착지']);
  assert.equal(marks[3].time, last.sim.landings.B.t);
  assert.equal(marks[4].time, last.sim.landings.A.t);
  assert.deepEqual(Evidence.moments(run(8, Puzzles.defaults(8)), Puzzles.defaults(8)).map((m) => m.label),
    ['접촉', '촬영']);
  assert.deepEqual(Evidence.moments(run(8), examples[8]).map((m) => m.label), ['접촉', '반전', '분리', '촬영']);
});

test('saved wins skip replays on the same build, changed settings and versions are rechecked', (t) => {
  const book = Notebook.read();
  for (const n of Notebook.pages) for (const a of n === 6 ? [examples[n], high] : [examples[n]]) {
    Notebook.mark(book, n, a, Puzzles.evaluate(run(n, a)));
  }
  const saved = JSON.parse(Notebook.serialize(book));
  const spy = t.mock.method(Puzzles, 'replay');
  assert.deepEqual(Notebook.read(saved), book);
  assert.equal(spy.mock.callCount(), 0);
  assert.deepEqual(Notebook.read({ ...saved, revision: 'outdated' }), book);
  assert.equal(spy.mock.callCount(), 11);
  saved.answers[6].low = high;
  const changed = Notebook.read(saved);
  assert.deepEqual(changed.answers[6], { high });
  assert.equal(spy.mock.callCount(), 12);
  saved.answers[1].win.surface = 1;
  assert.deepEqual(Notebook.read(saved).answers, {});
  assert.equal(spy.mock.callCount(), 13);
});

test('old films, current films and a correct guess lead to the intended questions', () => {
  const r = run(6, high);
  const old = Prediction.create(r, high, 1);
  assert.equal(old.code, 'P1-6-33');
  assert.deepEqual(old.choices, ['12.00', '13.50', '15.00', '16.50', '18.00']);
  assert.equal(old.correct, 0);
  assert.equal(Prediction.decode('P3-6-33'), null);
  assert.deepEqual(Prediction.decode('p1-6-33'), { n: 6, input: high, version: 1 });
  const q = Prediction.create(r, high);
  assert.equal(q.code, 'P2-6-33');
  assert.equal(q.correct, 2);
  assert.equal(SecondTry.task(q, 4).value, '18.00');
  assert.equal(SecondTry.task(q, q.correct).reachable, false);
  const two = Prediction.create(run(2), examples[2]);
  const stuck = SecondTry.task(two, two.choices.indexOf('2.67'));
  assert.match(stuck.feedback, /붙어/);
  assert.equal(stuck.reachable, false);
  assert.notEqual(stuck.value, '2.67');
});

test('every allowed setting finishes, exports a unique, answerable question, and stays in the lab', () => {
  const ids = new Set(), total = [];
  const measured = new Map(), goals = new Map();
  for (const n of Notebook.pages) {
    const inputs = Puzzles.controls[n].reduce((cases, c) =>
      cases.flatMap((a) => c.values.map((v) => ({ ...a, [c.key]: v }))), [{}]);
    let solutions = 0, preview;
    for (const a of inputs) {
      const r = run(n, a);
      assert.ok(!Physics.layoutError(Assembly.fromQuestion(r.level), r.world));
      assert.ok(!r.sim.stopped && Number.isFinite(r.sim.value), JSON.stringify(a));
      const result = Puzzles.evaluate(r);
      const events = Evidence.moments(r, a);
      assert.ok(events.length >= 2 && events.length <= 5);
      let last = -1;
      for (const { tick, label, detail, time } of events) {
        assert.ok(r.poses[tick] && tick >= last, label);
        assert.ok(Math.abs(r.poses[tick].t - time) <= Physics.dt + 1e-7, label);
        assert.doesNotMatch(detail, /NaN|undefined|—/);
        last = tick;
      }
      assert.equal(r.tick, r.end, 'review must not seek the original record');
      if ('when' in a) {
        preview = Evidence.preview(n, a, preview);
        preview.record.seek(r.kick.tick);
        const s = preview.record.sim;
        assert.deepEqual(s, r.poses[r.kick.tick]);
        assert.ok(!s.kickUsed);
        assert.doesNotMatch(Evidence.before(n, s, a), /NaN|undefined|—/);
        if (result.pass) for (const [k, v] of Object.entries(a))
          assert.notEqual(v, Puzzles.defaults(n)[k], 'the timing puzzle on page ' + n + ' needs both controls');
      }
      if (result.pass) solutions++;
      const detail = Margin.measure(n, r.sim, result.peak);
      assert.doesNotMatch(detail, /NaN|undefined|—/);
      assert.ok(Margin.comment(n, r.sim, result, {}));
      if (!result.pass && n !== 4) assert.doesNotMatch(Margin.observation(n, r.sim, result), /NaN|undefined|—/);
      if (result.pass && n !== 6) {
        const other = run(n, Puzzles.contrast(n, a));
        assert.equal(Puzzles.evaluate(other).pass, false, 'the foil should be a miss on ' + n);
      }
      const quiz = Prediction.create(r, a);
      if (n === 8) {
        assert.equal(quiz.insight.includes('떠났어'), result.released);
        assert.match(Margin.problems[8].facts, /40 g/);
        assert.match(quiz.setup, /반발 없이/);
      }
      assert.doesNotMatch(quiz.insight + quiz.setup, /NaN|undefined|—/);
      assert.deepEqual(Prediction.decode(quiz.code), { n, input: a, version: 2 });
      assert.equal(new Set(quiz.choices).size, 5);
      assert.ok(quiz.choices.every((x) => Number.isFinite(+x)));
      const value = n === 3 ? r.sim.y - r.level.spawn.y : n === 10 ? r.sim.landings.B.x : r.sim.value;
      const expected = printedValue(n, a, quiz.setup);
      near(expected, value, [0, 0.003, 1e-7, 0.005, 1e-7, 0.001, 0.002, 0.004, 0.0002, 0.008, 0.003][n]);
      assert.equal(result.pass, expectedWin(n, a, expected), quiz.code);
      if (n === 6) near(result.peak, 5 * a.bounce ** 2);
      if (n === 7) near(r.sim.hits[0].x, arrival(a).x, 0.025);
      if (n === 9) near(result.peak, pendulum(a).peak, 0.005);
      assert.equal(quiz.choices[quiz.correct], Margin.fmt(value));
      measured.set(quiz.code, Margin.fmt(value));
      const legacy = Prediction.create(r, a, 1);
      for (const sheet of [quiz, legacy]) {
        const errors = sheet.choices.map((v) => Math.abs(+v - expected));
        assert.ok(errors.every((d, i) => i === sheet.correct || d > errors[sheet.correct]), sheet.code);
      }
      assert.equal(legacy.choices[legacy.correct], Margin.fmt(value));
      assert.deepEqual(Prediction.decode(legacy.code), { n, input: a, version: 1 });
      for (const [i, v] of quiz.choices.entries()) {
        if (i) assert.ok(+v > +quiz.choices[i - 1]);
        const task = SecondTry.task(quiz, i);
        const code = Prediction.encode(n, task.input);
        assert.ok(task.clue && task.value !== Margin.fmt(value));
        if (i !== quiz.correct) {
          assert.ok(task.feedback);
          assert.equal(task.reachable, !(n === 2 && v === '2.67'));
          if (task.reachable) assert.equal(task.value, v);
        }
        assert.ok(quiz.choices.includes(task.value));
        if (goals.has(code)) assert.equal(goals.get(code), task.value);
        goals.set(code, task.value);
      }
      assert.ok(!ids.has(quiz.code));
      ids.add(quiz.code);
    }
    total.push(solutions);
  }
  assert.equal(ids.size, 427);
  for (const [code, target] of goals) assert.equal(measured.get(code), target, code);
  assert.equal(goals.size, 49);
  assert.deepEqual(total, [1, 4, 1, 1, 1, 2, 2, 5, 8, 3]);
});
