const test = require('node:test');
const assert = require('node:assert/strict');
const { Routes, questions, Physics } = require('./test-env.cjs');
const numbers = questions.map((q) => q.no).sort((a, b) => a - b);
const accessible = (scores) => numbers.filter((n) => Routes.open(scores, n));
test('the five starting diagrams can be entered in any order', () => {
  assert.deepEqual(numbers, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(accessible({}), [1, 2, 3, 4, 5]);
  for (const n of numbers.slice(0, 5)) {
    const unlocked = accessible({ [n]: 'both' }).filter((n) => n > 5);
    assert.deepEqual(unlocked, [[6], [6, 7], [7, 8], [8, 9], [9]][n - 1]);
    assert.deepEqual(accessible({ [n]: 'me' }), accessible({ [n]: 'both' }));
  }
});
test('the combined problem accepts every pairing of different application problems', () => {
  for (const n of [6, 7, 8, 9]) {
    const scores = {};
    Routes.record(scores, n, 'me');
    Routes.record(scores, n, 'both');
    assert.equal(Routes.completed(scores), 1);
    assert(!Routes.open(scores, 10));
    for (const other of [6, 7, 8, 9]) {
      if (n !== other) assert(Routes.open({ ...scores, [other]: 'both' }, 10));
    }
  }
});
test('an incorrect tie, a loss, or a missing measurement do not open paths', () => {
  const scores = {};
  for (const [n, grade] of [
    [1, Physics.grade(7, 6, 8)],
    [2, Physics.grade(7, 8, 8)],
    [3, Physics.grade(5, 4, 5)],
    [4, Physics.grade(null, 2, 2)],
  ]) {
    Routes.record(scores, n, grade.winner);
    assert(!Routes.passed(scores, n));
  }
  assert.deepEqual(accessible(scores), [1, 2, 3, 4, 5]);
});
test('a later attempt can earn the double circle and can never erase it', () => {
  const scores = {};
  for (const [grade, best] of [
    ['npc', 'npc'],
    ['both', 'both'],
    ['npc', 'both'],
    ['me', 'me'],
    ['both', 'me'],
    ['tie', 'me'],
  ]) {
    Routes.record(scores, 2, grade);
    assert.equal(scores[2], best);
  }
});
