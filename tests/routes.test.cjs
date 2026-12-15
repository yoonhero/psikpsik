const test = require('node:test');
const assert = require('node:assert/strict');
const { Routes, questions, Physics } = require('./test-env.cjs');
const numbers = questions.map((q) => q.no).sort((a, b) => a - b);
const accessible = (scores) => numbers.filter((n) => Routes.open(scores, n));
test('every diagram is a starting diagram, including the last one', () => {
  assert.deepEqual(numbers, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(accessible({}), numbers);
  for (const n of [0, 11, 1.5, '1', NaN]) assert(!Routes.open({}, n));
});
test('paper progress counts each diagram once, in any order, without changing access', () => {
  const scores = {};
  for (const [i, n] of [...numbers].reverse().entries()) {
    Routes.record(scores, n, 'me');
    Routes.record(scores, n, 'both');
    assert.equal(Routes.completed(scores), i + 1);
    assert.deepEqual(accessible(scores), numbers);
  }
});
test('an incorrect tie, a loss, or a missing measurement do not earn circles', () => {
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
  assert.equal(Routes.completed(scores), 0);
  assert.deepEqual(accessible(scores), numbers);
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
