const test = require('node:test');
const assert = require('node:assert/strict');
const { questions, Experiment, Classmate, Physics, Motors, Assembly, edit } = require('./test-env.cjs');

const start = (no) => new Experiment(questions.find((q) => q.no === no));
function watch(r, mine, last) {
  if (!r.sim) r.start();
  r.seek(Infinity);
  const end = r.sim;
  const scene = Classmate.react(r, mine, last);
  assert.equal(r.sim, end);
  assert.equal(scene.lines.length, 2);
  assert.equal(scene.options.length, 2);
  if (scene.moment) {
    const { tick } = scene.moment;
    assert.ok(Number.isInteger(tick) && tick >= 0 && tick < r.end);
  }
  return scene;
}
const strip = (from, to, strength) => Object.fromEntries(
  Array.from({ length: (to - from) * 10 }, (_, i) => [from * 10 + i, { id: 1, strength }]),
);
const fan = { id: 1, x: -7, y: 5, angle: 0, power: 24, width: 1.4 };
test('all ten original diagrams support a blank run and the unmodified textbook solution', () => {
  const ideals = [8, 4, 2.25, 3, 1.57, 18, 2, 7.5, 8, 10];
  const exchanges = new Set();
  for (const { no } of questions) {
    const r = start(no);
    const practice = watch(r, null);
    assert.equal(practice.grade.winner, 'practice');
    assert.equal(practice.record.exact, false);
    assert.equal(practice.ideal, ideals[no - 1]);
    const joint = watch(r, practice.ideal);
    assert.equal(joint.grade.winner, 'both');
    exchanges.add(joint.options[0][0]);
    const guess = watch(r, 0);
    assert.equal(guess.grade.winner, 'npc');
    assert.equal(guess.record.mine, 0);
  }
  assert.equal(exchanges.size, questions.length);
});

test('a handwritten answer is graded at the precision of the printed measurement', () => {
  const r = start(1);
  r.world.fans = [fan];
  const result = watch(r, 11.14);
  assert.equal(result.record.kind, 'fan');
  assert.equal(result.grade.winner, 'me');
  assert.equal(result.grade.error, 0);
  assert.equal(watch(r, 11.15).grade.error, .01);
  assert.equal(watch(r, 8).grade.winner, 'tie');
  assert.equal(watch(r, null).grade.winner, 'practice');
  assert.deepEqual(watch(r, 11.14).grade, Physics.grade(r.sim.value, 11.14, 8));
});

test('a retry can keep the same number and earn it with either an impulse or friction', () => {
  const loss = watch(start(1), 6);
  const r = start(1);
  r.addKick(-2, 0);
  const kick = watch(r, 6, loss.record);
  assert.equal(kick.grade.error, 0);
  assert.match(kick.lines[1][1], /지울 건 내 답/);
  const rough = start(1);
  rough.world.paint = strip(1, 3, .7);
  const different = watch(rough, 6, kick.record);
  assert.equal(different.grade.error, 0);
  assert.match(different.lines[1][1], /소수점/);
  const asked = Classmate.chat({ ...different.record, reply: 1 }, 1);
  const offered = Classmate.chat({ ...different.record, reply: 0 }, 1);
  assert.match(asked.lines[1][1], /두 번째/);
  assert.match(offered.lines[0][1], /두 장/);
  assert.equal(rough.poses[different.moment.tick].roughUsed, false);
  assert.notDeepEqual(watch(rough, 6, different.record).lines, different.lines);
  assert.notDeepEqual(watch(rough, 6, { ...kick.record, no: 3 }).lines, different.lines);
});

test('two opposite final displacements are equally valid on the pulley', () => {
  const up = start(3), down = start(3);
  up.addKick(0, 12.5);
  down.addKick(0, 2.5);
  const a = watch(up, 1.5);
  const b = watch(down, 1.5, a.record);
  assert.equal(a.grade.error, 0);
  assert.equal(b.grade.error, 0);
  assert.ok(up.sim.y > up.level.spawn.y && down.sim.y < down.level.spawn.y);
  assert.match(b.lines[0][1], /반대쪽/);
});

test('an exact impulse gets a reaction to this physical event, even on a new sheet', () => {
  const variants = [[1, -2, 0, 6], [3, 0, 2.5, 1.5], [4, 0, -3, 2], [5, 0, -2.5, 3.14],
    [6, -2, 0, 12], [7, -4, 0, 2.5], [8, 0, 5, 5], [10, 3.75, 0, 12.5]];
  const lines = new Set(), replies = new Set();
  for (const [n, jx, jy, mine] of variants) {
    const r = start(n);
    r.addKick(jx, jy);
    const scene = watch(r, mine);
    assert.equal(scene.grade.winner, 'me');
    assert.equal(scene.grade.error, 0);
    lines.add(scene.lines[1][1]);
    replies.add(scene.options[0][0]);
    assert.equal(watch(r, null).grade.winner, 'practice');
  }
  assert.equal(lines.size, variants.length);
  assert.equal(replies.size, variants.length);
});

test('no device list or prescribed route is consulted when marking open play', () => {
  for (const [no, answer, value, tool, modify] of [
    [4, 2, 2, 'motor', w => w.motors.push(Motors.drive(1, 'j1', -180, 4))],
    [6, 12, 12, 'rough', w => w.groundGrip = strip(4, 8, .15)],
    [7, 1.8, 1.71, 'fan', w => w.fans.push(fan)],
    [8, 5, 4.95, 'spring', w => w.springs.push({ id: 1, x: 2.09, y: 3.45, angle: 150, length: 2, k: 100 })],
    [9, 10, 9.96, 'magnet', w => w.magnets.push({ id: 1, x: 2, y: 2.5, force: 40 })],
  ]) {
    const r = start(no);
    modify(r.world);
    const scene = watch(r, answer);
    assert.equal(scene.record.kind, tool);
    assert.equal(scene.grade.winner, 'me');
    assert.equal(+r.sim.value.toFixed(2), value);
    assert.equal(scene.record.exact, answer === value);
    assert.ok(scene.moment, tool);
  }
});

test('every diagram has an exact alternative printed answer without a hand impulse', () => {
  const lines = new Set(), replies = new Set();
  const trials = [
    [6, 'rough', { paint: strip(1, 3, .7) }],
    [2, 'rough', { groundGrip: strip(.5, 3.5, .45) }],
    [1.5, 'magnet', { magnets: [{ id: 1, x: 3, y: 6.25, force: 55 }] }],
    [2, 'motor', { motors: [Motors.drive(1, 'j1', -180, 4)] }],
    [.79, 'motor', { motors: [Motors.drive(1, 'j1', 360, 31.3)] }],
    [12, 'pad', { pads: strip(5, 7, .5) }],
    [1.8, 'fan', { fans: [{ ...fan, angle: 3, power: 20 }] }],
    [5, 'spring', { springs: [{ id: 1, x: 2.09, y: 3.45, angle: 150, length: 1.97, k: 100 }] }],
    [10, 'magnet', { magnets: [{ id: 1, x: 2, y: 2.5, force: 41 }] }],
    [7.5, 'rough', { paint: strip(4.5, 6, 1.46) }],
  ];
  assert.equal(trials.length, questions.length);
  for (const [i, [answer, tool, layout]] of trials.entries()) {
    const r = start(i + 1);
    Object.assign(r.world, layout);
    const scene = watch(r, answer);
    assert.ok(r.level.answers.includes(answer));
    assert.equal(r.sim.kickUsed, false);
    assert.equal(scene.record.kind, tool);
    assert.equal(scene.grade.winner, 'me');
    assert.equal(scene.grade.error, 0);
    if (r.level.kind === 'incline') {
      assert.ok(r.sim.vx < 0);
      assert.match(scene.lines[0][1], /올라가/);
    }
    lines.add(scene.lines[1][1]);
    replies.add(scene.options[0][0]);
  }
  assert.equal(lines.size, questions.length);
  assert.equal(replies.size, questions.length);
});

test('an impulse scheduled after landing is not reported as a touch', () => {
  const r = start(1);
  r.setKick(-2, 0, 'A', 864); // 1.8 s
  const tooLate = watch(r, 6);
  assert.equal(r.sim.kickUsed, false);
  assert.equal(tooLate.grade.winner, 'npc');
  assert.equal(tooLate.record.kind, 'late');
  assert.equal(tooLate.record.kickTime, undefined);
  assert.match(tooLate.moment.label, /착지/);
  assert.match(tooLate.lines[1][1], /벌써/);
  assert.equal(watch(r, null).grade.winner, 'practice');
});

test('hitting a chosen number after a near win changes the conversation, without adding a condition', () => {
  const lines = new Set();
  for (const [no, answer, key, before, adjustment] of [
    [7, 1.8, 'fans', fan, { power: 20, angle: 3 }],
    [8, 5, 'springs', { id: 1, x: 2.09, y: 3.45, angle: 150, length: 2, k: 100 }, { length: 1.97 }],
    [9, 10, 'magnets', { id: 1, x: 2, y: 2.5, force: 40 }, { force: 41 }],
  ]) {
    const r = start(no), retry = start(no);
    r.world[key].push(before);
    retry.world[key].push({ ...before, ...adjustment });
    const near = watch(r, answer);
    const exact = watch(retry, answer, near.record);
    assert.equal(near.grade.winner, 'me');
    assert.ok(near.grade.error > 0);
    assert.equal(exact.grade.winner, 'me');
    assert.equal(exact.grade.error, 0);
    assert.equal(exact.record.response, 'precise');
    lines.add(exact.lines[1][1]);
    assert.notDeepEqual(watch(retry, answer, exact.record).lines, exact.lines);
  }
  assert.equal(lines.size, 3);
});

test('jump to the actual collision, then intervene after separation and reopen the new branch', () => {
  const r = start(2);
  const initial = watch(r, 5);
  assert.equal(initial.grade.winner, 'npc');
  r.seek(initial.moment.tick);
  assert.equal(r.sim.pairHits, 0);
  r.seek(576); // 1.20 s
  assert.ok(r.sim.pairHits);
  r.addKick(2, 0, 'B');
  const revised = watch(r, 5, initial.record);
  assert.equal(revised.grade.error, 0);
  assert.equal(revised.moment.tick, 576);
  const paper = r.paper();
  const replay = Experiment.replay(r.level, paper);
  replay.seek(Infinity);
  assert.ok(replay.matches(paper));
  assert.deepEqual(replay.sim, r.sim);
  replay.seek(revised.moment.tick);
  assert.equal(replay.sim.kickUsed, false);
  replay.removeKick();
  assert.equal(replay.matches(paper), false);
  assert.equal(watch(replay, 5).grade.winner, 'npc');
  assert.equal(watch(Experiment.replay(r.level, paper), 5).grade.winner, 'me');
});

test('previous papers retain just the input log, including drawings at tick zero', () => {
  const r = start(1);
  r.start();
  edit(r, w => w.fans.push(fan));
  r.seek(120);
  edit(r, w => w.fans = []);
  r.seek(600);
  edit(r, w => w.lines.push({ id: 2, x1: 5, y1: 1, x2: 14, y2: 1, e: .8 }));
  r.nextId = 3;
  r.seek(Infinity);
  const paper = r.paper();
  assert.ok(!('poses' in paper || 'solver' in paper));
  const replay = Experiment.replay(r.level, paper);
  assert.equal(replay.world.fans.length, 1);
  assert.equal(replay.nextId, 3);
  replay.seek(120);
  assert.equal(replay.world.fans.length, 0);
  replay.seek(Infinity);
  assert.deepEqual(replay.sim, r.sim);
  replay.seek(600);
  edit(replay, w => w.lines[0].e = .5);
  assert.equal(replay.matches(paper), false);
  assert.equal(paper.log.at(-1).world.lines[0].e, .8);
});

test('answering a practice run reproduces a fan removed half a second into the experiment', () => {
  const trial = start(1);
  trial.world.fans.push(fan);
  trial.start();
  trial.seek(240);
  edit(trial, w => w.fans = []);
  watch(trial, null);
  assert.equal(+trial.sim.value.toFixed(2), 11.11);
  const draft = trial.answerDraft();
  assert.equal(draft.world.fans.length, 1);
  assert.equal(trial.world.fans.length, 0);
  edit(draft, w => w.fans = []);
  assert.equal(draft.retainedPaper, null);
  draft.restore(true);
  const replay = Experiment.replay(draft.level, draft.retainedPaper);
  assert.equal(watch(replay, 11.11).grade.error, 0);
  assert.deepEqual(replay.sim, trial.sim);
  draft.restore(false);
  assert.equal(draft.retainedPaper, null);
  assert.equal(watch(draft, 11.11).grade.winner, 'npc');
});

test('the first drawing can look empty while later edits remain on an unanswered paper', () => {
  const trial = start(1);
  trial.start();
  trial.seek(80);
  edit(trial, w => w.fans.push(fan));
  trial.seek(Infinity);
  const draft = trial.answerDraft();
  assert.ok(!draft.world.fans.length);
  assert.equal(draft.retainedPaper.log[0].tick, 80);
  const replay = Experiment.replay(trial.level, draft.retainedPaper);
  replay.seek(79);
  assert.equal(replay.world.fans.length, 0);
  replay.seek(80);
  assert.equal(replay.world.fans.length, 1);
  replay.seek(Infinity);
  assert.deepEqual(replay.sim, trial.sim);
});

test('optional classroom replies echo at the bell without influencing the marks', () => {
  assert.equal(Classmate.chat(null, 0).opening, true);
  const last = watch(start(1), 8).record;
  const a = Classmate.chat({ ...last, reply: 0 }, 1);
  const b = Classmate.chat({ ...last, reply: 1 }, 1);
  assert.notDeepEqual(a.lines, b.lines);
  assert.ok(!Classmate.chat(last, 9).ending);
  assert.ok(!Classmate.chat(last, 10, null, 'eraser', true).ending);
  for (const first of ['ink', 'eraser', undefined]) {
    const ending = Classmate.chat(last, 10, { no: 3 }, first);
    assert.equal(ending.ending, true);
    assert.match(ending.lines[1][1], /3번/);
    if (first === 'eraser') assert.match(ending.options[0][0], /지우개/);
    if (first === 'ink') assert.match(ending.options[0][0], /인쇄/);
  }
  assert.equal(watch(start(1), 8, last).grade.winner, 'both');
});

test('chat follows the last diagram even when the player always chooses the same response', () => {
  for (const reply of [0, 1]) {
    const conversations = questions.map(({ no }) => {
      const aside = Classmate.chat({ no, reply, winner: 'both' }, 3);
      assert.equal(aside.options.length, 2);
      return aside.lines[0][1];
    });
    assert.equal(new Set(conversations).size, questions.length);
  }
});

test('first looks and answers in the margin follow all ten different diagrams', () => {
  const lines = new Set(), responses = new Set();
  for (const q of questions) {
    const trial = start(q.no);
    const blank = watch(trial, null), note = watch(trial, 3.37);
    assert.equal(blank.record.response, 'blank');
    assert.equal(note.record.response, 'write');
    for (const scene of [blank, note]) lines.add(scene.lines[1][1]);
    responses.add(blank.options[1][2]);
  }
  assert.equal(lines.size, 20);
  assert.equal(responses.size, 10);
});

test('a handwritten number keeps the physical story including an erased fan', () => {
  const r = start(1);
  r.world.fans = [fan];
  r.start();
  r.seek(240);
  edit(r, w => w.fans = []);
  r.seek(288);
  const draft = r.answerDraft();
  const graded = Experiment.replay(r.level, draft.retainedPaper);
  const scene = watch(graded, 11.11);
  assert.equal(scene.grade.error, 0);
  assert.equal(scene.record.response, 'vanished');
  assert.match(scene.lines[0][1], /선풍기/);
  assert.match(Classmate.chat({ ...scene.record, reply: 0 }, 1).lines[1][1], /바람/);

  for (const source of [r, draft]) {
    const lab = source.answerDraft(Assembly.fromQuestion(r.level));
    assert.ok(lab.level.free);
    assert.equal(lab.world.fans.length, 1);
    const replay = Experiment.replay(lab.level, lab.retainedPaper);
    replay.seek(239);
    assert.equal(replay.world.fans.length, 1);
    replay.seek(240);
    assert.equal(replay.world.fans.length, 0);
    replay.seek(860);
    assert.ok(Math.abs(replay.sim.hits[0].x - graded.sim.value) < .005);
    edit(lab, w => w.fans[0].power = 10);
    assert.equal(lab.retainedPaper, null);
    assert.equal(draft.world.fans[0].power, 24);
    assert.equal(r.design.fans[0].power, 24);
    lab.restore(true);
    assert.equal(lab.retainedPaper.log[0].tick, 240);
  }
  assert.equal(r.tick, 288);
});

test('editing beyond the undo limit cannot reconnect an unrelated recording', () => {
  const r = start(1);
  r.world.fans = [fan];
  r.start();
  r.seek(240);
  edit(r, w => w.fans = []);
  const draft = r.answerDraft();
  for (let i = 0; i < 64; i++) edit(draft, w => w.fans[0].angle++);
  while (draft.undo.length) draft.restore(true);
  assert.equal(draft.world.fans[0].angle, 4);
  assert.equal(draft.retainedPaper, null);
});

test('a different release time can earn the exact same answer and a new exchange', () => {
  const a = start(1), b = start(1);
  a.addKick(-2, 0);
  b.setKick(-2, 0, 'A', 240);
  const first = watch(a, 6);
  const second = watch(b, 6, first.record);
  assert.equal(second.grade.error, 0);
  assert.notEqual(a.sim.t, b.sim.t);
  assert.equal(second.record.response, 'again');
  assert.match(second.lines[0][1], /늦게/);
  assert.match(second.description, /0.50초/);
  assert.match(watch(a, 6, second.record).lines[0][1], /일찍/);
  assert.notEqual(watch(b, 6, second.record).record.response, 'again');
  assert.notEqual(watch(b, 7, first.record).record.response, 'again');
});
