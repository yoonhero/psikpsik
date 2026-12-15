// Optional end-to-end check of an exported --campaign directory. Serve
// only the local kit to a fresh browser. No web server or profile is used.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join, resolve } = require('node:path');
const { chromium } = require('playwright');

async function check(dir) {
  const home = 'https://exam.invalid/';
  const files = new Map(['index.html', 'game.html', 'episodes.csv'].map((name) => [home + name, join(dir, name)]));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (!files.has(url)) {
        if (!url.startsWith(home) ||
          !/^(photos\/photo-\d+|media\/P[12]-[1-9A]-[0-9A-Z]+\/P[12]-[1-9A]-[0-9A-Z]+)-(question|answer)\.png$/.test(url.slice(home.length))) {
          errors.push(url);
          return route.abort();
        }
        files.set(url, join(dir, url.slice(home.length)));
      }
      return route.fulfill({ path: files.get(url) });
    });
    const open = async () => {
      await page.goto(home + 'index.html');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    };
    await open();
    const links = await page.locator('[href]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')));
    const paths = new Set(links.map((href) => href.split('#')[0]).filter(Boolean));
    for (const name of paths) {
      const file = join(dir, name);
      assert.ok(fs.statSync(file).size > 0, name);
      if (name.endsWith('.png')) {
        const data = fs.readFileSync(file);
        assert.equal(data.readUInt32BE(16), 1080);
        assert.equal(data.readUInt32BE(20), 1920);
      }
    }
    const count = (ext) => [...paths].filter((name) => name.endsWith(ext)).length;
    const cards = page.locator('main article');
    const size = await cards.count();
    assert.ok(size >= 10);
    assert.equal(await page.locator('.photos article').count(), 3);
    assert.equal(count('.png'), 2 * size + 6);
    if (count('.mp4')) assert.ok(count('.mp4') >= size + 10);
    for (let i = 0; i < size; i++) {
      const row = cards.nth(i);
      const answer = await row.locator('details > p > b').textContent();
      const follow = row.locator('.follow');
      const alternative = await follow.count() && await follow.locator('a').getAttribute('href');
      const goal = alternative && (await follow.textContent()).match(/([−-]?[\d.]+) (m\/s|rad\/s|m|s)/)[0];
      await row.locator('nav a:last-child').click();
      const options = page.locator('#quizAnswers button');
      await options.first().waitFor();
      const source = page.url();
      await page.locator('#trySetup').click();
      await page.locator('#workbench.lab').waitFor();
      const identical = await page.evaluate(() => {
        const { n, input } = Prediction.decode(location.hash.slice(4));
        const original = Puzzles.prepare(n, input);
        return level.source === n && JSON.stringify(level) === JSON.stringify(Assembly.fromQuestion(original.level)) &&
          JSON.stringify(run.world) === JSON.stringify(original.world) &&
          JSON.stringify(run.kick) === JSON.stringify(original.kick);
      });
      assert.ok(identical, 'copied setup for ' + source);
      await page.locator('#menu').click();
      await page.locator('#returnToPuzzle').click();
      assert.equal(page.url(), source);
      assert.equal(await page.locator('#quizAnswers button[aria-pressed=true]').count(), 0);
      const labels = await options.allTextContents();
      assert.equal(labels.length, 5);
      const choice = labels.findIndex((label) => answer.startsWith(label + ' '));
      assert.ok(choice >= 0, answer);
      await options.nth(choice).click();
      await page.locator('#checkQuiz').click();
      await page.locator('#checkQuiz').click();
      assert.equal(await page.locator('#quizGrade').textContent(), '정답! ' + answer);
      if (alternative) {
        assert.ok((await page.locator('#turnQuiz').textContent()).includes(goal));
        await page.goto(home + 'index.html');
        await row.locator('summary').click();
        await follow.locator('a').click();
        await options.first().waitFor();
        assert.equal(page.url(), home + alternative);
        const other = await page.evaluate(() => {
          const { n, input, version } = Prediction.decode(location.hash.slice(4));
          const q = Prediction.create(Puzzles.replay(n, input), input, version);
          return q.choices[q.correct] + ' ' + q.unit;
        });
        assert.equal(other, goal);
      }
      await page.locator('#afterHome').click();
      assert.equal(page.url(), home + 'game.html');
      await open();
    }
    assert.deepEqual(errors, []);
    console.log('PASS', size, 'questions and answers,', count('.png'), 'stills,', count('.mp4'), 'videos');
  } finally {
    await browser.close();
  }
}

if (!process.argv[2]) throw new Error('node tests/reels.cjs CAMPAIGN_DIR');
check(resolve(process.argv[2])).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
