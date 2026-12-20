// Optional release check. Play the built document through its controls
// with a clean browser profile, without contacting a deployed site.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium, firefox, webkit } = require('playwright');
const { completeExam, devicesOnly } = require('./complete-exam.cjs');
const { openPaths, allChoices } = require('./open-paths.cjs');
const assemblies = require('./lab-assembly.cjs');
const journeys = require('./game-ui.cjs');
const { pointer } = require('./pointer.cjs');

const html = readFileSync(join(__dirname, '../dist/index.html'));
const assembly = process.argv.includes('--assembly');
const url = 'https://exam.invalid/';
const answers = {
  1: { surface: 0 }, 2: { ball: 1, when: 6 }, 3: { clip1: 1, clip4: 2 }, 4: { arm: 1 },
  5: { dir: 0 }, 6: { bounce: 1 }, 7: { offset: 0, when: 2 },
  8: { distance: 4, stiffness: 0 }, 9: { position: 6, strength: 5 }, 10: { extra: 3, when: 4 },
};

async function play(browser, width, height, scenario, phone = width < 680) {
  // Firefox on Linux has no mobile emulation. The assembly suite uses
  // CDP for continuous touches, so use mouse input on the other engines.
  if (browser.browserType() === firefox || (assembly && browser.browserType() !== chromium)) phone = false;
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
    // WebKit also routes previews made with URL.createObjectURL.
    if (route.request().url().startsWith('blob:' + url)) return route.continue();
    errors.push(route.request().url());
    return route.abort();
  });
  const text = (id) => page.locator(id).innerText();
  const click = (id) => phone ? page.locator(id).tap() : page.locator(id).click();
  await page.goto(url);
  // A live FontFaceSet returned through evaluate() can leave Firefox
  // waiting indefinitely. Poll after layout under the same UI timeout.
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  assert.deepEqual(await page.evaluate(() =>
    [...document.fonts].filter((font) => font.status === 'error').map((font) => font.family)), []);
  await scenario({ page, width, phone, click, text });
  await page.close();
  assert.deepEqual(errors, []);
  console.log('PASS', scenario.name, width, height);
}

async function playthrough({ page, width, phone, click, text }) {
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
  // Opening the newest question and speaking to the classmate must
  // require neither a tutorial, a notebook score, nor a previous exam.
  await click('#start');
  assert.equal(await page.locator('.questionNode:enabled').count(), 10);
  await click('#mapTalk');
  await page.keyboard.press('Escape');
  assert.equal(await page.getAttribute('body', 'data-scene'), 'atlas');
  await click('#mapTalk');
  await click('#say');
  await page.keyboard.press('2');
  assert.match(await text('#speech'), /나 불러/);
  await click('#next');
  await page.keyboard.press('0');
  assert.equal(await text('#qn'), '10.');
  const reveal = async () => {
    if (await page.isVisible('#submit')) await click('#submit');
    if (!await page.isVisible('#skip.solid')) await click('#skip');
    await click('#skip.solid');
    await click('#skipLines');
  };
  await reveal();
  assert.equal(await text('#verdict'), '연습');
  await click('#atMoment');
  assert.ok(Number(await page.inputValue('#seek')) > 0);
  await click('#answer');
  await click('#handwrite');
  await page.fill('#myNumber', '7.755');
  await click('#writeForm button');
  assert.equal(await text('#handwrite'), '7.76 m');
  await click('#handwrite');
  await click('#eraseAnswer');
  await click('#qn');
  assert.match(await text('#gradeCount'), /^0/);
  await click('[data-question="3"]');
  await click('#choices button:nth-child(2)');
  const kick = async (jy) => {
    const box = await page.locator('#marble circle:first-child').boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - jy * box.width / (.86 * 4), { steps: 6 });
    await page.mouse.up();
    await page.waitForSelector('[data-tool="hand"].kickSet');
  };
  await kick(12.5);
  await reveal();
  assert.equal(await text('#verdict'), '정답!');
  assert.match(await text('#comparison'), /1.50 m/);
  await click('#retry');
  await click('[data-tool=hand]');
  await kick(2.5);
  await reveal();
  assert.match(await text('#speech'), /답은 안 바꿔/);
  await click('#replies button:first-child');
  await click('#saveCut');
  await page.waitForSelector('#cutPhoto');
  assert.match(await page.getAttribute('#cutPhoto', 'alt'), /반대쪽/);
  await pngSize('#cutDownload');
  await click('#cutPreview form button');
  await click('#next');
  assert.match(await text('#gradeCount'), /^1 /);
  await click('#myPapers');
  await click('#pastList button:first-child');
  await reveal();
  assert.match(await text('#speech'), /답은 안 바꿔/);
  await click('#next');
  await click('[data-question="1"]');
  await click('[data-tool=rod]');
  assert.equal(await text('#selectionName'), '막대');
  assert.equal(await page.getAttribute('[data-tool=rod]', 'aria-pressed'), 'true');
  await click('#qn');
  await page.reload();
  await click('#start');
  assert.match(await text('#gradeCount'), /^1 /);
  assert.ok(!await page.isVisible('#myPapers'));
  await click('#mapCover');
  await click('#openSupplement');
  await click('#extraPhotos');
  assert.match(await text('#photoBack'), /별책 부록/);
  await click('#photoBack');
  await click('#extraAuthor');
  await page.waitForSelector('#setQuestion');
  await click('#trySetup');
  await click('#menu');
  assert.equal(await text('#returnToPuzzle'), '출제 화면으로');
  await click('#returnToPuzzle');
  assert.equal(await page.getAttribute('body', 'data-scene'), 'afterword');
  await click('#backFromQuiz');
  await click('#puzzleStart');
  assert.match(await text('#answerStrip .filled'), /2/);
  const sheet = await page.locator('#puzzlePaper').boundingBox();
  const pen = await pointer(page, phone);
  const surface = () => text('[data-variable="surface"] button[aria-pressed=true]');
  const original = await savedBook();
  const moveGrip = async (up) => {
    const point = (t) => [sheet.x + sheet.width / 2, sheet.y + sheet.height * t];
    await pen.down(point(up ? 0.8 : 0.2));
    await pen.move(point(up ? 0.2 : 0.8));
  };
  await moveGrip(true);
  assert.equal(await surface(), '수평면');
  assert.equal(await savedBook(), original, 'preview must not replace the saved answer');
  await page.keyboard.press('Escape');
  await pen.up();
  assert.equal(await surface(), '지면');
  assert.equal(await savedBook(), original);
  await moveGrip(true);
  await pen.up();
  assert.equal(await surface(), '수평면');
  await moveGrip(false);
  await pen.up();
  // A fast release must not swallow the very next tap on the play button.
  await grade(/도전/);
  assert.match(await text('#answerStrip .actual'), /8 m/);
  await click('#duelNext');
  await solve(1);
  await page.reload();
  await click('#openSupplement');
  await click('#puzzleStart');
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
  await click('#openSupplement');
  await click('#puzzleStart');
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
  assert.ok(await page.isVisible('#tryOriginal'));
  await click('#quizAnswers button:last-child');
  await click('#trySetup');
  await page.waitForSelector('#workbench.lab');
  await click('#menu');
  await click('#clear');
  await click('#menu');
  await click('#returnToPuzzle');
  assert.equal(page.url(), copied);
  assert.equal(await page.getAttribute('#quizAnswers button:last-child', 'aria-pressed'), 'true');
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
  await click('#tryOriginal');
  assert.equal(await text('#qn'), '6.');
  await click('#qn');
  await click('#mapCover');
  assert.equal(page.url(), url);
  await click('#openSupplement');
  await click('#puzzleStart');
  assert.equal(await text('#endingScore'), '10 / 10');
  assert.match(await text('#openPhotoDesk'), /3\/3/);
  await click('#endingBook');
  await click('.pageLink[data-page="9"]');
  await click('#copyPuzzle');
  await page.waitForSelector('#workbench.lab');
  await click('#menu');
  await click('#returnToPuzzle');
  assert.equal(await page.getAttribute('body', 'data-scene'), 'duel');
  await click('#copyPuzzle');
  await click('#menu');
  await click('#home');
  await click('#start');
  await click('.questionNode[data-question="1"]');
  await page.waitForSelector('#choices button');
  await click('#menu');
  assert.ok(!await page.isVisible('#returnToPuzzle'));
}

(async () => {
  const ui = process.argv.includes('--interface');
  const crossBrowser = ui || assembly;
  const browserType = crossBrowser && process.argv.includes('--webkit') ? webkit :
    crossBrowser && process.argv.includes('--firefox') ? firefox : chromium;
  const browser = await browserType.launch({
    executablePath: process.env[browserType.name().toUpperCase() + '_BIN'],
  });
  try {
    const scenarios = ui ? Object.values(journeys) :
      assembly ? Object.values(assemblies) :
      process.argv.includes('--choices') ? [devicesOnly, allChoices] : [openPaths, completeExam, playthrough];
    for (const scenario of scenarios) {
      if (scenario === allChoices) await play(browser, 360, 760, scenario);
      else await play(browser, 390, 844, scenario);
      await play(browser, 1280, 800, scenario);
      if (scenario === assemblies.printedMotor) await play(browser, 568, 320, scenario, true);
      if (ui || assembly) {
        for (const [w, h] of [[320, 568], [844, 390], [768, 1024]]) await play(browser, w, h, scenario, true);
      }
    }
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
