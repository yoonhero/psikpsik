// Optional release check. Play the built document through its controls
// with a clean browser profile, without contacting a deployed site.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

const html = readFileSync(join(__dirname, '../dist/index.html'));
const url = 'https://exam.invalid/';
const answers = {
  1: { surface: 0 }, 2: { when: 6 }, 3: { clip1: 1, clip4: 2 }, 4: { arm: 1 },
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
  const solve = async (n) => {
    await page.waitForSelector('#duel[data-page="' + n + '"][data-state="edit"]');
    await adjust(answers[n]);
    await grade(/정답/);
    await click('#duelNext');
  };
  await page.goto(url);
  await click('#start');
  await grade(/도전/);
  await click('#duelNext');
  await solve(1);
  // Do not follow numerical order. Finish with three blanks.
  for (const n of [4, 3, 7, 5, 9, 10]) {
    await click('[data-pick="' + n + '"]');
    await solve(n);
  }
  assert.equal(await text('#endingScore'), '7 / 10');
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
  assert.match(await text('#filmCode'), /P1-6-33/);
  const [picture] = await Promise.all([page.waitForEvent('download'), click('#movieStill')]);
  const stream = await picture.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const png = Buffer.concat(chunks);
  assert.equal(png.readUInt32BE(16), 1080);
  assert.equal(png.readUInt32BE(20), 1920);
  await click('#studio form button');
  await click('#duelNext');
  await solve(8);
  assert.equal(await text('#endingScore'), '10 / 10');
  await click('#postscript');
  await page.selectOption('#sourceQuestion', '6');
  await page.locator('#quizInputs select').nth(1).selectOption('0.15');
  await click('#setQuestion');
  await click('#quizAnswers button:first-child');
  await click('#checkQuiz');
  await click('#checkQuiz');
  assert.match(await text('#quizGrade'), /정답.*12.00 m/);
  await click('#afterHome');
  await page.goto(url + '#11=P1-6-33');
  await page.waitForSelector('#quizAnswers button');
  assert.equal(await page.isVisible('#changeSetup'), false);
  await click('#afterHome');
  await click('#start');
  assert.equal(await text('#endingScore'), '10 / 10');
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
