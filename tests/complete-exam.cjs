// The open-paper playthrough described in docs/playtest.md. This deliberately
// uses the player's tools rather than configuring a solver or a puzzle preset.
const assert = require('node:assert/strict');

async function examTools({ page, click, text, phone }) {
  const touch = phone && await page.context().newCDPSession(page);
  const draw = async (x, y, dx, dy) => {
    if (touch) {
      const send = (type, i) => touch.send('Input.dispatchTouchEvent', {
        type, touchPoints: type === 'touchEnd' ? [] :
          [{ x: x + dx * i / 6, y: y + dy * i / 6, radiusX: 4, radiusY: 4, id: 1 }],
      });
      await send('touchStart', 0);
      for (let i = 1; i <= 6; i++) await send('touchMove', i);
      return send('touchEnd');
    }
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
  const strip = async (dx, dy, length, amount, floor = false) => {
    if (!floor && await page.isVisible('#trayMore')) await click('#trayMore');
    await click(floor ? '[data-tool=pad]' : '[data-tool=rough]');
    if (floor) await click('#toggle');
    const { x, y, scale } = await marble();
    await draw(x + dx * scale, y + dy * scale, length * scale, 0);
    await power(amount);
  };
  const motor = async (radius, speed, torque) => {
    await click('[data-tool=motor]');
    const { x, y, scale } = await marble();
    if (phone) await page.touchscreen.tap(x - radius * scale, y);
    else await page.mouse.click(x - radius * scale, y);
    await power(speed);
    await detail('torque', torque);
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

  return { question, push, strip, motor, write, place, detail, mark, speak, reply };
}

async function completeExam(ui) {
  const { page, click, text, phone } = ui;
  const { question, push, strip, motor, write, place, detail, mark, speak } = await examTools(ui);
  await click('#start');
  await speak(phone ? 2 : 1);
  await click('#next');

  await question(10, 4);
  await push(3.75, 0);
  await mark('12.50 m');
  await question(6, 2);
  await strip(10, 5.43, 4, .15);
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
  await motor(2, -180, 4);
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
}

// The same alternative answers as in open-exam.test.cjs, this time using
// the printed controls and their displayed heights above the ground.
async function devicesOnly(ui) {
  const { page, click, text } = ui;
  const { question, strip, motor, place, detail, mark, reply } = await examTools(ui);
  const paths = [
    [2, '6.00 m', () => strip(1, .43, 2, .7)],
    [2, '2.00 m/s', () => strip(1, .43, 3, .45)],
    [2, '1.50 m', () => place('magnets', 3, 6.68, 55)],
    [3, '2.00 rad/s', () => motor(2, -180, 4)],
    [1, '0.79 s', () => motor(2.5, 360, 31.3)],
    [2, '12.00 m', () => strip(11, 5.43, 2, .5, true)],
    [1, '1.80 s', async () => {
      await place('fans', -7, 5.43, 20);
      await detail('angle', 3);
    }],
    [2, '5.00 m/s', async () => {
      await place('springs', 2.09, 3.88, 100);
      await detail('angle', 150);
      await detail('length', 1.97);
    }],
    [4, '10.00 m/s', () => place('magnets', 2, 2.93, 41)],
    [2, '7.50 m', () => strip(4.5, .43, 1.5, 1.46)],
  ];
  await click('#start');
  const lines = new Set();
  for (const [i, [choice, measured, draw]] of paths.entries()) {
    await question(i + 1, choice);
    await draw();
    assert.ok(!await page.isVisible('[data-tool=hand].kickSet'));
    await mark(measured, '정답!', false);
    lines.add(await text('#speech'));
    await reply(2);
    await click('#next');
  }
  assert.equal(lines.size, 10);
  assert.equal(await text('#passCount b'), '10');
}

module.exports = { completeExam, devicesOnly };
