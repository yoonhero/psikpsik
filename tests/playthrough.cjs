// Optional release check. Play the built document through its controls
// with a clean browser profile, without contacting a deployed site.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

const html = readFileSync(join(__dirname, '../dist/index.html'));
const url = 'https://exam.invalid/';
const answers = {
  1: { surface: 0 }, 2: { ball: 1, when: 6 }, 3: { clip1: 1, clip4: 2 }, 4: { arm: 1 },
  5: { dir: 0 }, 6: { bounce: 1 }, 7: { offset: 0, when: 2 },
  8: { distance: 4, stiffness: 0 }, 9: { position: 6, strength: 5 }, 10: { extra: 3, when: 4 },
};

async function play(browser, width, height) {
  const phone = width < 680;
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    // Exercise the copy fallback without using the real clipboard.
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
  });
  page.setDefaultTimeout(10000);
  await page.route('**/*', (route) => {
    if (route.request().url() === url) return route.fulfill({ contentType: 'text/html; charset=UTF-8', body: html });
    errors.push(route.request().url());
    return route.abort();
  });
  const text = (id) => page.locator(id).innerText();
  const click = (id) => phone ? page.locator(id).tap() : page.locator(id).click();
  const adjust = async (settings) => {
    for (const [key, index] of Object.entries(settings)) {
      const dial = '[data-variable="' + key + '"]';
      const range = page.locator(dial + ' input');
      if (await range.count()) await range.fill(String(index));
      else await click(dial + ' button:nth-child(' + (index + 1) + ')');
    }
  };
  const grade = async (pattern) => {
    await click('#tryPuzzle');
    await click('#duelFast');
    assert.match(await text('#resultGrade'), pattern);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  };
  const pngSize = async (id) => {
    const [picture] = await Promise.all([page.waitForEvent('download'), click(id)]);
    const stream = await picture.createReadStream();
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const png = Buffer.concat(chunks);
    assert.equal(png.readUInt32BE(16), 1080);
    assert.equal(png.readUInt32BE(20), 1920);
  };
  const savedBook = () => page.evaluate(() => localStorage.getItem('paper-mechanics-notebook-v1'));
  const solve = async (n) => {
    await page.waitForSelector('#duel[data-page="' + n + '"][data-state="edit"]');
    if (n === 4) {
      await grade(/도전/);
      await click('#duelNext');
      assert.match(await text('.pivotTests button:nth-child(4)'), /2.00/);
    }
    if (n === 3) {
      const box = await page.locator('#puzzlePaper').boundingBox();
      const x = box.x + box.width / 2, y = box.y + box.height;
      const u = box.width * (phone ? 26 : 18) / 800;
      if (phone) await page.touchscreen.tap(x - 4.41 * u, y - 1.3 * u);
      else {
        await page.mouse.move(x - 4.41 * u, y - 1.3 * u);
        await page.mouse.down();
        await page.mouse.move(x - box.width / 10, y - box.height * 0.4, { steps: 5 });
        await page.mouse.up();
      }
      assert.equal(await text('[data-variable=clip1] [aria-pressed=true]'), 'A');
    }
    await adjust(answers[n]);
    if (n === 10) {
      await page.getByText(/충돌 후 · B → 12.50/).waitFor();
      await click('#cueSwitch');
      assert.equal(await page.getAttribute('#cueSwitch', 'aria-pressed'), 'false');
    }
    await grade(/정답/);
    if (n === 1 || n === 10)
      assert.equal(await page.locator('#answerStrip .actual').count(), n === 1 ? 1 : 2);
    if (n === 10) {
      const before = await savedBook();
      await click('#moments button:first-child');
      assert.match(await text('#howTo'), /12.50/);
      await click('#moments button:last-child');
      assert.match(await text('#howTo'), /5.00 m/);
      await click('#duelFast');
      assert.equal(before, await savedBook());
    }
    await click('#duelNext');
  };
  await page.goto(url);
  await click('#start');
  assert.match(await text('#answerStrip .filled'), /2/);
  await grade(/도전/);
  assert.match(await text('#answerStrip .actual'), /8 m/);
  await click('#duelNext');
  await solve(1);
  await page.reload();
  await click('#start');
  await page.waitForSelector('#chapterBreak[open]');
  // Do not follow numerical order. Finish with three blanks.
  for (const n of [4, 3, 7, 5, 9, 10]) {
    await click('[data-pick="' + n + '"]');
    await solve(n);
  }
  assert.equal(await text('#endingScore'), '7 / 10');
  const before = await savedBook();
  await click('#showSheet');
  await pngSize('#saveSheet');
  assert.match(await page.getAttribute('#sheetImage', 'aria-label'), /남겨 둔 문제/);
  await click('#sheetDialog form button');
  await click('[data-review="3"]');
  await click('#duelFast');
  await click('#copyPuzzle');
  await click('#menu');
  await click('#returnToPuzzle');
  await click('#duelNext');
  assert.equal(before, await savedBook());
  await click('#postscript');
  await solve(2);
  await adjust(answers[6]);
  await grade(/낮은 길/);
  await page.reload();
  await click('#start');
  assert.match(await text('#duelSaved'), /낮은 길/);
  await adjust({ bounce: 3, grip: 3 });
  await grade(/정답/);
  await click('#duelAgain');
  await click('#duelFast');
  await click('#makeShort');
  assert.equal(await page.getAttribute('#moviePair', 'aria-pressed'), 'true');
  await click('#movieQuiz');
  assert.match(await text('#filmCode'), /P2-6-33/);
  await click('#copyFilm');
  const copied = await page.inputValue('#filmCopy');
  assert.equal(copied, url + '#11=P2-6-33');
  await pngSize('#movieStill');
  await click('#studio form button');
  await click('#duelNext');
  await solve(8);
  assert.equal(await text('#endingScore'), '10 / 10');
  const completed = await savedBook();
  await click('#openPhotoDesk');
  for (const [i, picks] of [[1, [1, 3, 0, 2]], [2, [5, 1]], [3, [1]]]) {
    await page.waitForSelector('#photoDesk[data-case="' + i + '"] #prints button');
    await click('#photoHint');
    await click('#photoHint');
    for (const pick of picks) await click('#prints [data-shot="' + pick + '"]');
    await click('#checkPhotos');
    assert.match(await text('#photoNote'), /정답/);
    await click('#checkPhotos');
  }
  await pngSize('#saveSheet');
  assert.match(await page.getAttribute('#sheetImage', 'aria-label'), /사진부 검수 완료/);
  assert.equal(await savedBook(), completed);
  await click('#sheetDialog form button');
  await click('#postscript');
  await page.selectOption('#sourceQuestion', '6');
  await page.locator('#quizInputs select').nth(1).selectOption('0.15');
  await click('#setQuestion');
  await click('#quizAnswers button:nth-child(3)');
  await click('#checkQuiz');
  await click('#checkQuiz');
  assert.match(await text('#quizGrade'), /정답.*12.00 m/);
  await click('#afterHome');
  await click('#coverCode');
  await page.fill('#paperCode', 'P1-1-99');
  await click('#readQuestion button');
  assert.match(await text('#codeError'), /확인/);
  await page.fill('#paperCode', copied);
  await click('#readQuestion button');
  await page.waitForSelector('#quizAnswers button');
  await click('#afterHome');
  assert.equal(await savedBook(), completed);
  await page.goto(copied);
  await page.waitForSelector('#quizAnswers button');
  assert.equal(await page.isVisible('#changeSetup'), false);
  await click('#quizAnswers button:last-child');
  await click('#checkQuiz');
  await click('#checkQuiz');
  assert.match(await text('#turnQuiz'), /내가 찍은 18.00 m/);
  await click('#turnQuiz');
  assert.ok(await page.isDisabled('#setQuestion'));
  await click('#turnHint');
  assert.match(await text('#turnClue'), /가로 속력/);
  const grip = page.locator('#quizInputs select').nth(1);
  const changeGrip = async (v) => {
    await grip.selectOption(v);
    await click('#setQuestion');
    await click('#setQuestion:text("결과 보기")');
  };
  await changeGrip('0.1');
  assert.match(await text('#turnStatus'), /14.00 m/);
  await changeGrip('0');
  assert.match(await text('#turnTarget'), /정답.*18.00 m/);
  await click('#copyCode');
  assert.equal(await page.inputValue('#manualCopy'), url + '#11=P2-6-30');
  await click('#originalQuiz');
  await click('#copyCode');
  assert.equal(await page.inputValue('#manualCopy'), copied);
  await click('#afterHome');
  await page.goto(url + '#11=P1-6-33');
  await click('#quizAnswers button:first-child');
  await click('#checkQuiz');
  await click('#checkQuiz');
  assert.match(await text('#quizGrade'), /정답.*12.00 m/);
  assert.ok(!await page.isVisible('#turnQuiz'));
  assert.equal(await savedBook(), completed);
  await click('#afterHome');
  assert.equal(page.url(), url);
  await click('#start');
  assert.equal(await text('#endingScore'), '10 / 10');
  assert.match(await text('#openPhotoDesk'), /3\/3/);
  await click('#endingBook');
  await click('.pageLink[data-page="9"]');
  await click('#copyPuzzle');
  await page.waitForSelector('#workbench.lab');
  await click('#menu');
  await click('#home');
  await click('#classic');
  await click('.questionNode[data-question="1"]');
  await page.waitForSelector('#choices button');
  await page.close();
  assert.deepEqual(errors, []);
  console.log('PASS', width, height);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN });
  try {
    await play(browser, 390, 844);
    await play(browser, 1280, 800);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
