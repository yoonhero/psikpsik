// The open-paper playthrough described in docs/playtest.md. This deliberately
// uses the player's tools rather than configuring a solver or a puzzle preset.
const assert = require('node:assert/strict');

module.exports = async function completeExam({ page, click, text, phone }) {
  const draw = async (x, y, dx, dy) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 9 });
    await page.mouse.up();
  };
  const marble = async (name = 'A') => {
    const box = await page.locator(name === 'A' ? '#marble circle' : '#marbleB circle').first().boundingBox();
    // The printed ball is 0.86 m across. Use its rendered diameter to
    // express a gesture in metres regardless of viewport and camera.
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, scale: box.width / .86 };
  };
  const push = async (jx, jy, target) => {
    const { x, y, scale } = await marble(target);
    await draw(x, y, jx * scale / 4, -jy * scale / 4);
    await page.waitForSelector('[data-tool=hand].kickSet');
  };
  const question = async (n, choice) => {
    await click('[data-question="' + n + '"]');
    assert.equal(await text('#qn'), n + '.');
    if (choice) await click('#choices button:nth-child(' + choice + ')');
  };
  const write = async (value) => {
    await click('#handwrite');
    await page.fill('#myNumber', value);
    await click('#writeForm button');
  };
  const power = async (amount) => {
    await page.fill('#powerValue', String(amount));
    await page.press('#powerValue', 'Enter');
  };
  const place = async (device, x, y, amount) => {
    await click('#locate');
    await page.fill('#locationForm [name=x]', String(x));
    await page.fill('#locationForm [name=y]', String(y));
    await page.selectOption('#dropType', device);
    await click('#locationForm button.solid');
    await page.waitForSelector('#location', { state: 'hidden' });
    if (await page.isVisible('#fit')) await click('#fit');
    await power(amount);
  };
  const detail = async (key, value) => {
    await click('#detail');
    const control = page.locator('[data-field=' + key + ']');
    await control.fill(String(value));
    await control.press('Tab');
    await click('#closeDetail');
  };
  const reply = async (i) => {
    await click('#replies button:nth-child(' + i + ')');
    await page.waitForSelector('#say.answered');
  };
  const mark = async (measured, grade = '정답!', goBack = true) => {
    if (await page.isVisible('#submit')) await click('#submit');
    if (!await page.isVisible('#skip.solid')) await click('#skip');
    await click('#skip.solid');
    await click('#say');
    assert.equal(await text('#comparison span:nth-child(2) b'), measured);
    assert.equal(await text('#verdict'), grade);
    if (goBack) {
      await reply(2);
      await click('#next');
    }
  };
  const speak = async (i) => {
    await click('#mapTalk');
    await click('#say');
    await reply(i);
  };

  await click('#start');
  await speak(phone ? 2 : 1);
  await click('#next');

  await question(10, 4);
  await push(3.75, 0);
  await mark('12.50 m');
  await question(6, 2);
  await click('[data-tool=rough]');
  const a = await marble();
  await draw(a.x + 10 * a.scale, a.y + 5.43 * a.scale, 4 * a.scale, 0);
  await power(.15);
  await mark('12.00 m');
  for (const vertical of [12.5, 2.5]) {
    await question(3, 2);
    await push(0, vertical);
    await mark('1.50 m');
  }
  await click('#myPapers');
  assert.match(await text('#pastList button:nth-child(1)'), /A 하강/);
  assert.match(await text('#pastList button:nth-child(2)'), /A 상승/);
  await click('#past form button');
  await question(9, 4);
  await place('magnets', 2, 2.93, 40);
  await mark('9.96 m/s', '근접 승리');
  await question(7, 1);
  await place('fans', -7, 5.43, 24);
  await mark('1.71 s', '근접 승리');
  await question(2, 5);
  await mark('4.00 m/s', '모범생 승리', false);
  await click('#atMoment');
  await page.locator('#seek').fill('576'); // 1.20 s, after the collision
  await page.waitForSelector('#transport:not([aria-busy])');
  await push(2, 0, 'B');
  await mark('5.00 m/s');
  await question(8, 2);
  await place('springs', 2.09, 3.88, 100);
  await detail('angle', 150);
  await mark('4.95 m/s', '근접 승리');
  await question(5, 2);
  await push(0, -10);
  await mark('1.57 s', '공동 정답');
  await question(4, 3);
  await click('[data-tool=motor]');
  const b = await marble();
  await page.mouse.click(b.x - 2 * b.scale, b.y);
  await power(-180);
  await detail('torque', 4);
  await mark('2.00 rad/s');
  await question(1);
  await write('11.14');
  await place('fans', -7, 5.43, 24);
  await mark('11.14 m');

  assert.equal(await text('#passCount b'), '10');
  assert.equal(await text('#deskAction'), '종례');
  await speak(1);
  assert.match(await text('#speech'), phone ? /다음 시험/ : /한 장뿐/);
  await click('#next');
  await page.reload();
  await click('#start');
  assert.equal(await text('#passCount b'), '10');
  assert.equal(await text('#deskAction'), '말 걸기');
  await click('#lastBell');
  await click('#say');
  assert.match(await text('#speech'), /1번의 선풍기/);
  await click('#next');

  // Grade the same run after the fan has been erased during playback.
  await question(1);
  await place('fans', -7, 5.43, 24);
  await click('#submit');
  await click('#pause');
  await page.locator('#seek').fill('240');
  await page.waitForSelector('#transport:not([aria-busy])');
  await click('#menu');
  await click('#clear');
  await mark('11.11 m', '연습', false);
  await click('#retry');
  await write('11.11');
  await mark('11.11 m', '정답!', false);
  await click('#retry');
  await click('#menu');
  await click('#clear');
  await mark('8.00 m', '모범생 승리');
  assert.equal(await text('#passCount b'), '10');
};
