// Exercise the public controls in the offline build. No injected scores,
// simulation shortcuts, or app internals are needed for these journeys.
const assert = require('node:assert/strict');

async function reachable(page, selectors) {
  const problems = await page.evaluate((selectors) => {
    const problems = [];
    for (const selector of selectors) {
      const nodes = document.querySelectorAll(selector);
      if (!nodes.length) problems.push('Missing ' + selector);
      for (const node of nodes) {
        const r = node.getBoundingClientRect();
        const target = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (!r.width || !r.height || r.left < -1 || r.right > innerWidth + 1 ||
            r.top < -1 || r.bottom > innerHeight + 1 || !node.contains(target)) {
          problems.push([selector, node.textContent.trim().slice(0, 14), r.toJSON(), target?.id]);
        }
      }
    }
    return problems;
  }, selectors);
  assert.deepEqual(problems, [], 'Controls should be visible and tappable: ' + JSON.stringify(problems));
}

async function openGame({ page, click, text }) {
  const visible = (selector) => page.isVisible(selector);
  const scene = () => page.getAttribute('body', 'data-scene');
  assert.equal(await scene(), 'cover');
  await reachable(page, ['#start', '#practice', '#openSupplement', '#instructions', '#coverCode', '#audio']);
  await click('#audio');
  assert.equal(await page.getAttribute('#audio', 'aria-pressed'), 'false');
  await page.reload();
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  assert.equal(await page.getAttribute('#audio', 'aria-pressed'), 'false');
  await click('#start');
  assert.equal(await page.locator('.questionNode:enabled').count(), 10);
  await reachable(page, ['#mapCover', '.questionNode', '#mapTalk', '#mapLab']);
  await click('#mapTalk');
  await click('#say');
  await reachable(page, ['#replies button', '#next']);
  await click('#replies button:nth-child(2)');
  await click('#next');
  await click('[data-question="10"]');
  assert.match(await text('#objective'), /B의 첫 착지점/);
  await click('#readProblem');
  assert.match(await text('#problem'), /7\.5/);
  await click('#examText .returnToDesk button');
  await click('[data-tool="fan"]');
  assert.match(await text('#asideLine'), /바람/);
  await page.keyboard.press('Escape');
  await click('#choices button:nth-child(2)');
  await click('#qn');
  await click('[data-question="1"]');
  await click('#submit');
  await click('#skip');
  await page.waitForSelector('#skip.solid');
  assert.equal(await text('#rivalName'), '연습 끝');
  assert.ok(!await visible('#earnedMark'));
  await click('#faceReply');
  await click('#skipLines');
  assert.ok(!await visible('#nextRound'));
  await click('#retry');
  await click('#choices button:first-child');
  await click('#submit');
  await click('#skip');
  await page.waitForSelector('#skip.solid');
  assert.equal(await text('#rivalName'), '한정석 승리');
  await click('#faceReply');
  await click('#say');
  await reachable(page, ['#replies button', '#saveCut', '#next', '#retry', '#replay', '#atMoment']);
  assert.ok(!await visible('#nextRound'));
  await click('#next');
  assert.equal(await text('#passCount b'), '0');
  await click('[data-question="10"]');
  assert.equal(await page.getAttribute('#choices button:nth-child(2)', 'aria-pressed'), 'true');

  // Play with motion once too. A replay of the same result should not
  // trigger the ink animation again.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await click('#choices button:nth-child(3)');
  await click('#submit');
  await click('#skip');
  await page.waitForSelector('#earnedMark:not([hidden])');
  assert.equal(await text('#earnedMark span'), '공동 정답');
  await page.waitForSelector('#earnedMark[hidden]', { state: 'attached' });
  await click('#faceReply');
  await click('#skipLines');
  await click('#replay');
  await click('#skip');
  await page.waitForSelector('#skip.solid');
  assert.ok(!await visible('#earnedMark'));

  // A starts at 7.5 m/s after the kick, then hits B at t = 0.8 s.
  // Even a long seek must recover the last event in the displayed frame.
  await click('#qn');
  await click('[data-question="2"]');
  await click('#choices button:nth-child(5)');
  await click('[data-tool="hand"]');
  await click('#toggle');
  await page.fill('#kickX', '1.5');
  await page.fill('#kickY', '0');
  await click('#kickForm button.solid');
  await click('#submit');
  await click('#skip');
  await page.waitForSelector('#skip.solid');
  assert.equal(await text('#meter'), '5.00 m/s');
  assert.equal(await text('#rivalName'), '정답! 내 승리');
  for (const [tick, line] of [[600, /부딪혔다/], [120, /방금 속도가/], [600, /부딪혔다/]]) {
    await page.locator('#seek').fill(String(tick));
    await page.waitForSelector('#transport:not([aria-busy])');
    assert.match(await text('#asideLine'), line);
  }
  // A tap or a drag on the diamond should hand precise timing to the
  // arrow keys, even if another control had keyboard focus before it.
  await click('#kickMark');
  for (const [key, tick] of [['ArrowRight', 8], ['Shift+ArrowRight', 56], ['Control+z', 8], ['Control+z', 0]]) {
    await page.keyboard.press(key);
    await page.waitForSelector('#transport:not([aria-busy])');
    assert.equal(await page.inputValue('#seek'), String(tick));
  }
}

async function followPaper({ page, click, text }) {
  await click('#start');
  await click('[data-question="9"]');
  const guesses = [3, 4, 4, 5, 2, 4, 2, 3, 3, 3];
  // Start near the end. The suggestion should wrap back to the first
  // sheet and finally offer the last bell, regardless of playing order.
  for (const n of [9, 10, 1, 2, 3, 4, 5, 6, 7, 8]) {
    assert.equal(await text('#qn'), n + '.');
    await reachable(page, ['#readProblem', '#qn', '#choices button', '#handwrite', '#submit']);
    await click('#focus');
    await reachable(page, ['#focus', '#submit']);
    const clipped = await page.evaluate(() => {
      const paper = document.querySelector('#diagram').getBoundingClientRect();
      return [...document.querySelectorAll('#marble, #marbleB')].filter(ball => {
        const r = ball.querySelector('circle').getBoundingClientRect();
        return !r.width || r.left < paper.left || r.right > paper.right ||
          r.top < paper.top || r.bottom > paper.bottom;
      }).map(ball => ball.id);
    });
    assert.deepEqual(clipped, [], 'Keep every starting ball in the close-up of question ' + n);
    await click('#focus');
    await click('#choices button:nth-child(' + guesses[n - 1] + ')');
    await click('#submit');
    if (!await page.isVisible('#skip.solid')) await click('#skip');
    await page.waitForSelector('#skip.solid');
    assert.equal(await text('#rivalName'), '공동 정답!');
    assert.ok(!await page.isVisible('#earnedMark'));
    await reachable(page, ['#faceReply', '#skip']);
    await click('#faceReply');
    await click('#say');
    assert.equal(await text('#verdict'), '공동 정답');
    await reachable(page, ['#replies button', '#next', '#nextRound', '#retry', '#saveCut']);
    await click('#nextRound');
  }
  assert.equal(await page.getAttribute('#reaction', 'data-kind'), 'ending');
  await click('#say');
  assert.match(await text('#termNote'), /공동 정답 10/);
  await reachable(page, ['#next', '#replies button']);
  await click('#replies button:first-child');
  await click('#termNote');
  await page.waitForSelector('#cutPhoto:visible');
  const card = await page.locator('#cutPhoto').evaluate(async image => {
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight, label: image.alt };
  });
  assert.equal(card.width, 1080);
  assert.equal(card.height, 1920);
  assert.match(card.label, /공동 정답 10/);
  assert.ok(card.label.includes(await text('#speech')));
  await click('#cutPreview form button');
  await click('#next');
  assert.equal(await text('#passCount b'), '10');
  await page.reload();
  assert.match(await text('#start small'), /10 \/ 10/);
  await click('#start');
  await click('#lastBell');
  assert.equal(await page.getAttribute('#reaction', 'data-kind'), 'ending');
}

async function returnToLab({ page, click, text }) {
  await click('#practice');
  await reachable(page, ['#labExit', '#labShelf', '#labPlay', '#builders button', '#partsBook', '#toolbox']);
  await click('#emptyPaper');
  assert.ok(await page.isDisabled('#labPlay'));
  await click('#labExit');
  assert.ok(await page.isVisible('#cover'));
  await click('#start');
  await click('#mapLab');
  assert.ok(await page.isDisabled('#labPlay'));
  await click('#undo');
  assert.ok(await page.isEnabled('#labPlay'));
  await click('#labShelf');
  await click('#labImport');
  await click('#problemCopies [data-copy="3"]');
  assert.match(await text('#labData'), /고정 도르래/);
  await click('#labPlay');
  await click('#pause');
  await page.locator('#seek').fill('120');
  await page.waitForSelector('#transport:not([aria-busy])');
  const now = await text('#now');
  await click('#labExit');
  assert.ok(await page.isVisible('#atlas'));
  await click('[data-question="7"]');
  await click('#menu');
  await click('#intoLab');
  assert.match(await text('#labData'), /걸린 시간/);
  await click('#labExit');
  assert.equal(await text('#qn'), '7.');
  await click('#qn');
  await click('#mapLab');
  assert.match(await text('#labData'), /고정 도르래/);
  assert.equal(await text('#now'), now);
  assert.equal(await page.getAttribute('#pause', 'data-icon'), 'play');
  await click('#labExit');
  await click('#mapCover');
  await click('#practice');
  await click('#labExit');
  assert.ok(await page.isVisible('#cover'));
}

module.exports = { openGame, followPaper, returnToLab };
