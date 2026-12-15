// Independent of the simulation code. Use the same printed choices, number
// pad, playback bar and classroom that a player sees in the release document.
const assert = require('node:assert/strict');

async function enter({ page, click, text }, jx, jy, time = 0, ball = 'A') {
  await click('[data-tool=hand]');
  // Mobile: the tap that arms the hand used to hit the button replacing it.
  assert.ok(!await page.isVisible('#kickEntry'));
  assert.equal(await text('#toggle'), '수치 입력');
  await click('#toggle');
  await page.selectOption('#kickBall', ball);
  if (time) await page.fill('#kickWhen', String(time));
  if (jx < 0) await click('#kickDirX');
  if (jy < 0) await click('#kickDirY');
  await page.fill('#kickX', String(Math.abs(jx)));
  await page.fill('#kickY', String(Math.abs(jy)));
  await click('#kickForm button.solid');
  await page.waitForSelector('[data-tool=hand].kickSet');
}

async function finish({ page, click, text }) {
  if (await page.isVisible('#submit')) await click('#submit');
  if (!await page.isVisible('#skip.solid')) await click('#skip');
  await page.waitForSelector('#skip.solid');
  return text('#meter');
}

async function openPaths(ui) {
  const { page, click, text } = ui;
  const first = () => click('[data-question="1"]');
  const show = async () => {
    await click('#skip.solid');
    await click('#skipLines');
  };
  const move = async tick => {
    await page.locator('#seek').fill(String(tick));
    await page.waitForSelector('#transport:not([aria-busy])');
  };
  await click('#start');
  await first();
  await click('#choices button:nth-child(2)');
  await enter(ui, -2, 0);
  assert.equal(await finish(ui), '6.00 m');
  await click('#qn');
  assert.equal(await text('#passCount b'), '1');
  // Leave another drawing of the same question unfinished. Touring a
  // completed paper (even via the lab) must not replace that drawing.
  await first();
  await click('#choices button:nth-child(4)');
  await click('#qn');
  await click('#myPapers');
  assert.equal(await page.locator('#pastList button').count(), 1);
  await click('#pastList button');
  await finish(ui);
  await click('#menu');
  await click('#intoLab');
  await click('#menu');
  await click('#returnToPuzzle');
  assert.equal(await text('#answer span'), '내 답 6 m');
  await show();
  assert.equal(await text('#verdict'), '정답!');
  await click('#next');
  await click('#myPapers');
  assert.equal(await page.locator('#pastList button').count(), 1);
  await click('#past form button');
  await first();
  assert.equal(await page.getAttribute('#choices button:nth-child(4)', 'aria-pressed'), 'true');
  await click('#choices button:nth-child(4)');
  await click('#qn');

  // Rehearse twice, evicting the first paper without losing its memory.
  for (let i = 0; i < 2; i++) {
    await first();
    assert.equal(await finish(ui), '8.00 m');
    if (i === 0) {
      const end = await page.inputValue('#seek');
      await click('[data-tool=hand]');
      await click('#toggle');
      await click('#kickForm button.solid');
      assert.match(await text('#kickHint'), /충격량/);
      await page.fill('#kickX', '260');
      await click('#kickForm button.solid');
      assert.match(await text('#kickHint'), /250/);
      await click('#kickEntry button[aria-label="닫기"]');
      assert.equal(await page.inputValue('#seek'), end);
      assert.equal(await text('#meter'), '8.00 m');
      assert.ok(await page.isVisible('#skip.solid'));
    }
    await click('#qn');
  }
  await first();
  await click('#choices button:nth-child(2)');
  await enter(ui, -2, 0);
  await click('#diagram [data-kick-value]');
  await page.fill('#kickWhen', '0.5');
  await click('#kickForm button.solid');
  await click('#undo');
  assert.doesNotMatch(await page.textContent('#impulse'), /0.50/);
  await click('#redo');
  assert.match(await page.textContent('#impulse'), /0.50/);
  assert.equal(await finish(ui), '6.00 m');
  await show();
  assert.match(await text('#speech'), /똑같아/);
  await click('#replies button:nth-child(2)');
  await click('#next');
  await click('#mapTalk');
  await click('#say');
  await click('#replies button:nth-child(2)');
  assert.match(await text('#speech'), /내 쪽으로/);
  await click('#next');

  // The fan acted for half a second. Leave before the ball lands.
  await first();
  await click('#locate');
  await page.fill('#locationForm [name=x]', '-7');
  await page.fill('#locationForm [name=y]', '5.43');
  await page.selectOption('#dropType', 'fans');
  await click('#locationForm button.solid');
  await page.fill('#powerValue', '24');
  await page.press('#powerValue', 'Enter');
  await click('#submit');
  await click('#pause');
  await move(240);
  await click('#menu');
  await click('#clear');
  await move(288);
  await click('#menu');
  await click('#intoLab');
  await click('#labPlay');
  await click('#pause');
  await move(239);
  assert.ok(await page.locator('#diagram [data-rig]').count());
  await move(240);
  assert.equal(await page.locator('#diagram [data-rig]').count(), 0);
  await click('#menu');
  await click('#returnToPuzzle');
  assert.equal(await page.inputValue('#seek'), '288');
  await click('#answer');
  await click('#handwrite');
  await page.fill('#myNumber', '11.11');
  await click('#writeForm button');
  assert.equal(await finish(ui), '11.11 m');
  await show();
  assert.equal(await text('#verdict'), '정답!');
  assert.match(await text('#speech'), /바람/);
  await click('#replay');
  await finish(ui);
  await click('#menu');
  await click('#startHere');
  assert.equal(await finish(ui), '8.00 m');
}

// [printed number, Jx, Jy, seconds, recipient]. One witness for each
// printed value, not a list of allowed solutions. No hints go into the build.
const witnesses = [
  [[4, -4], [6, -2], [8], [10, 2], [12, 4]],
  [[1, -6, 0, 1.2, 'B'], [2, -4, 0, 1.2, 'B'], [3, -2, 0, 1.2, 'B'], [4], [5, 2, 0, 1.2, 'B']],
  [[1, 0, 4.17], [1.5, 0, 2.5], [2, 0, .83], [2.25], [2.5, 0, -.83]],
  [[1, 0, -6], [1.5, 0, -4.5], [2, 0, -3], [2.5, 0, -1.5], [3]],
  [[.79, 0, 4.94], [1.57], [2.36, 0, -1.67], [3.14, 0, -2.5], [4.71, 3.14, -2.01, .5]],
  [[9, -3], [12, -2], [15, -1], [18], [21, 1]],
  [[1.8, 3], [2], [2.25, -2.4], [2.5, -4], [3, -6]],
  [[2.5, -4.33, 2.5, 1.25], [5, -2.17, 1.25, 1.25], [7.5], [10, 2.17, -1.25, 1.25], [15, 6.5, -3.75, 1.25]],
  [[4, -4, 0, 1.0417], [6, -2, 0, 1.0417], [8], [10, 0, -6], [12, 0, -8.94]],
  [[5, -7.5], [7.5, -3.75], [10], [12.5, 3.75], [15, 7.5]],
];

async function allChoices(ui) {
  const { page, click, text } = ui;
  await click('#start');
  assert.equal(await page.locator('.questionNode').count(), witnesses.length);
  for (const [i, row] of witnesses.entries()) {
    const node = '[data-question="' + (i + 1) + '"]';
    for (const [j, [goal, jx = 0, jy = 0, time, ball]] of row.entries()) {
      await click(node);
      const choice = '#choices button:nth-child(' + (j + 1) + ')';
      const label = await page.getAttribute(choice, 'aria-label');
      assert.equal(Number(label.split(' ')[1]), goal);
      await click(choice);
      if (jx || jy) await enter(ui, jx, jy, time, ball);
      assert.equal(await finish(ui), goal.toFixed(2) + ' ' + label.split(' ')[2], [i + 1, label].join(' / '));
      await click('#qn');
    }
    assert.equal(await page.getAttribute(node, 'data-record'), 'me');
  }
  assert.equal(await text('#passCount b'), '10');
  assert.equal(await text('#deskAction'), '종례');
}
module.exports = { openPaths, allChoices };
