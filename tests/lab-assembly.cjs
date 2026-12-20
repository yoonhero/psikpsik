// Exercise the built paper by pointer and by actual touch sequences. The
// only in-page reads are coordinate conversion, measurements and assertions.
const assert = require('node:assert/strict');
const { pointer } = require('./pointer.cjs');
const near = (actual, expected, eps = 1e-6) => assert(Math.abs(actual - expected) < eps, actual + ' vs ' + expected);
async function controls({ page, phone, click }, start = 'practice') {
  const pen = await pointer(page, phone);
  const build = (name) => click('[data-build="' + name + '"]');
  const screen = async (p) => {
    if (typeof p === 'string') {
      const box = await page.locator(p).boundingBox();
      assert(box, p);
      return [box.x + box.width / 2, box.y + box.height / 2];
    }
    return page.evaluate(([x, y]) => {
      const q = Plate.localPoint({ x, y });
      const pt = new DOMPoint(q.x, q.y).matrixTransform($('#board').getScreenCTM());
      return [pt.x, pt.y];
    }, p);
  };
  const tap = async (x, y) => {
    const pos = await screen([x, y]);
    if (phone) await page.touchscreen.tap(...pos);
    else await page.mouse.click(...pos);
  };
  const drag = async (...path) => {
    const points = await Promise.all(path.map(screen));
    let [x, y] = points[0];
    await pen.down([x, y]);
    for (const [u, v] of points.slice(1)) {
      const [a, b] = [x, y];
      for (let i = 1; i <= 6; i++) {
        x = a + (u - a) * i / 6;
        y = b + (v - b) * i / 6;
        await pen.move([x, y]);
      }
    }
    await pen.up();
  };
  const read = () => page.evaluate(() => ({
    balls: level.balls, wheels: level.wheels, pins: level.pins, links: level.links, gears: level.gears,
    bars: run.world.lines, motors: run.world.motors, tool: Lab.tool,
  }));
  const number = async (name, v) => {
    if (!await page.isVisible('#' + name)) await click('#partMore');
    await page.fill('#' + name, String(v));
    await page.press('#' + name, 'Enter');
    if (await page.isVisible('#closePart')) await click('#closePart');
  };
  const seek = async (tick) => {
    await page.fill('#seek', String(tick));
    await page.waitForSelector('#transport:not([aria-busy])');
    assert.equal(await page.evaluate(() => run.tick), tick);
  };
  const enableGrid = async () => {
    if (await page.getAttribute('#grid', 'aria-pressed') !== 'true') await click('#grid');
  };
  const blank = async () => {
    await click('#labShelf');
    await click('#plainLab');
    await enableGrid();
  };
  if (start === 'exam') {
    await click('#start');
    await click('[data-question="1"]');
  } else if (start === 'lever' || start === 'blank') {
    await page.goto(new URL('#lab=' + start, page.url()).href);
    await page.waitForSelector('#workbench.lab');
    if (start === 'blank') await enableGrid();
  } else await click('#practice');
  assert.deepEqual(await page.locator('#builders [data-build]').evaluateAll((buttons) => buttons.map((b) => b.dataset.build)),
    ['ball', 'rod', 'pin', 'motor', 'pulley', 'rope']);
  return { build, tap, drag, read, number, seek, blank, screen, pen };
}
// Using the same three parts on a printed question must not require
// dismissing a popover, closing an inspector or changing a mode.
async function printedAssembly(ctx) {
  const { page, click, text } = ctx;
  const { drag, read, screen } = await controls(ctx, 'exam');
  const where = [4, 3.5], axis = [3, 3.5];
  const origin = await screen(where);
  const place = async (name, target) => {
    const selector = '[data-tool=' + name + ']';
    assert.ok(await page.isVisible(selector), 'still reachable: ' + selector);
    await drag(selector, target);
    const center = await screen(where);
    near(center[0], origin[0], 1);
    near(center[1], origin[1], 1);
  };
  await place('rod', where);
  const [rod] = (await read()).bars;
  assert.equal(rod.kind, 'rod');
  near(rod.x2 - rod.x1, 4);
  assert.equal(rod.pivot, undefined);
  assert.equal(await text('#selectionName'), '막대');
  await place('pin', axis);
  near((await read()).bars[0].pivot, 0.25);
  assert.equal(await text('#selectionName'), '막대');
  await place('motor', axis);
  const powered = await read();
  assert.equal(powered.motors[0].target, rod.id);
  near(powered.bars[0].pivot, 0.25);
  await click('#motorOff');
  near((await read()).bars[0].pivot, 0.25);
  await click('#lineAxis');
  assert.equal((await read()).bars[0].pivot, undefined);
  await click('#detail');
  await click('#extras [data-action=toBoard]');
  assert.equal(await text('#selectionName'), '고무판');
  assert.equal((await read()).bars[0].kind, undefined);
  await click('#detail');
  await click('#extras [data-action=toRod]');
  assert.equal((await read()).bars[0].kind, 'rod');
}

async function placeInEitherOrder(ctx) {
  const { page, click } = ctx;
  const { drag, read, blank, tap } = await controls(ctx, 'blank');
  const h = 3.57;
  const rod = '[data-build=rod]', pin = '[data-build=pin]';
  const empty = await read();
  assert.equal(empty.balls.length + empty.bars.length + empty.pins.length + empty.links.length, 0);
  assert.ok(await page.isDisabled('#labPlay'));
  await drag(rod, [1, h], rod);
  assert.deepEqual(await read(), empty, 'returning a bar to the tray cancels the gesture');
  await drag(pin, [0, h]);
  await drag(rod, [1, h]);
  const anchored = await read();
  assert.equal(anchored.pins.length, 0);
  near(anchored.bars[0].pivot, 0.25);
  await click('#undo');
  await drag(rod, [1, h + 2]);
  const before = await read();
  assert.equal(before.bars[0].pivot, undefined);
  await drag([1, h + 2], [1, h]);
  assert.equal((await read()).pins.length, 0);
  near((await read()).bars[0].pivot, 0.25);
  await click('#undo');
  assert.deepEqual(await read(), before);
  await click('#redo');
  await drag(rod, [3, h]);
  const family = await read();
  assert.equal(family.bars[1].parent, family.bars[0].id);
  near(family.bars[1].seat, 1);
  near(family.bars[1].pivot, 0);
  // Adding power to the travelling hinge must leave its gesture and
  // pivot on the child unchanged. Slide it along the supporting bar.
  await drag('[data-build=motor]', [3, h]);
  assert.equal((await read()).motors[0].target, family.bars[1].id);
  await tap(1.5, h);
  await drag([3, h], [1, h]);
  const moved = await read();
  near(moved.bars[1].seat, 0.5);
  near(moved.bars[1].pivot, 0);
  near(moved.bars[1].x1, 1);
  near(moved.bars[1].x2, 1);
  assert.deepEqual(moved.bars[0], family.bars[0]);
  await click('#undo');
  await click('#undo');
  assert.deepEqual(await read(), family);
  await click('#undo');

  // A second peg in use as a ceiling anchor must not be silently
  // consumed when a rod is placed across it.
  await blank();
  await drag(pin, [0, h + 2]);
  await drag('[data-build=ball]', [0, h - 1]);
  await drag('[data-build=rope]', [0, h + 2]);
  await tap(0, h - 1);
  await drag(rod, [1, h + 2]);
  const separate = await read();
  assert.equal(separate.pins.length, 1);
  assert.equal(separate.links[0].a, separate.pins[0].id);
  assert.equal(separate.bars[0].pivot, undefined);
  assert.ok(await page.isVisible('#lineAxis'));
}

async function paperAssembly(ctx) {
  const { page, click, text } = ctx;
  const { drag, tap, read, blank, seek } = await controls(ctx);
  await blank();
  const h = 3.57;
  const rod = '[data-build=rod]', pin = '[data-build=pin]', power = '[data-build=motor]';
  const shaft = () => page.evaluate(() => {
    const o = run.world.lines[0];
    return Hinges.at(Physics.pose(o, run.sim), o.pivot);
  });
  await drag(rod, [1, h]);
  const initial = await read();
  assert.equal(await text('#selectionName'), '막대');
  assert.equal(initial.bars.length, 1);
  assert.equal(initial.tool, null);
  const bar = initial.bars[0];
  near(bar.x1, -1);
  near(bar.x2, 3);
  assert.equal(bar.pivot, undefined);
  await drag(power, [1, h]);
  assert.match(await text('#notice'), /회전축/);
  assert.deepEqual((await read()).bars, initial.bars);
  assert.equal((await read()).motors.length, 0);
  await click('#addMotorAxis');
  const together = await read();
  assert.equal(together.motors.length, 1);
  assert.equal(together.motors[0].target, bar.id);
  near(together.bars[0].pivot, 0.5);
  await click('#undo');
  assert.deepEqual(await read(), initial);

  // Use the peg itself as the draggable part, including undoing its
  // consumption. A tap on the paper never needs a type picker.
  await drag(pin, [0, h + 2]);
  const peg = await read();
  assert.equal(peg.pins.length, 1);
  await drag([0, h + 2], [0, h]);
  const mounted = await read();
  assert.equal(mounted.pins.length, 0);
  near(mounted.bars[0].pivot, 0.25);
  assert.equal(mounted.motors.length, 0);
  await click('#undo');
  assert.deepEqual(await read(), peg);
  await click('#redo');
  assert.deepEqual(await read(), mounted);
  await drag([1.6, h], [0, h + 2]);
  const turned = (await read()).bars[0];
  near(turned.y2 - turned.y1, 4);
  near(turned.x2, 0);
  near((await shaft()).y, h);
  await click('#undo');
  await drag([0, h], [1, h]);
  near((await read()).bars[0].pivot, 0.5);
  await click('#undo');

  await drag('[data-build=ball]', [6, h]);
  await drag('[data-build=pulley]', [4.5, h + 3]);
  await drag('[data-build=rope]', [3, h]);
  assert.ok(await page.isVisible('#partBack'));
  await tap(4.5, h + 3);
  await tap(6, h);
  const tied = await read();
  assert.equal(tied.links.length, 1);
  assert.deepEqual(tied.links[0].a, { rod: bar.id, t: 1 });
  assert.deepEqual(tied.links[0].via, [{ id: 'w1' }]);
  assert.equal(tied.links[0].b, 'A');
  await drag(power, [0, h]);
  const powered = await read();
  assert.equal(powered.motors.length, 1);
  assert.equal(powered.motors[0].target, bar.id);
  assert.deepEqual(powered.bars, tied.bars);
  assert.deepEqual(powered.links, tied.links);
  await click('#toggle');
  await click('#menu');
  await click('#zoomIn');
  const view = () => page.evaluate(() => {
    const { x, y, zoom } = Plate.camera;
    return [x, y, zoom];
  });
  const framed = await view();
  await click('#labPlay');
  await click('#pause');
  await seek(40);
  const sample = () => page.evaluate(() => ({
    tension: run.sim.cords.j1.tension,
    slack: run.sim.cords.j1.slack,
    speed: run.sim.rotors[1].speed,
    torque: Object.values(run.sim.motors)[0].torque,
  }));
  const free = await sample();
  near(free.torque, 0);
  assert.ok(free.tension > 0 && free.speed > 0);
  const readCord = async () => {
    assert.match(await text('#probeName'), /모터/);
    assert.match(await text('#probeValue'), /N·m/);
    assert.match(await text('#probeExtra'), /rad\/s/);
    await click('#partReading');
    await page.selectOption('#measurePart', 'j1');
    await click('#partsBook');
    assert.equal(await text('#probeName'), '실 1');
  };
  await readCord();
  assert.match(await text('#probeValue'), /장력/);
  assert.ok(await page.locator('[data-pull]').count() > 0, 'a tension vector should be visible');
  near((await shaft()).x, 0, 1e-5);
  near((await shaft()).y, h, 1e-5);
  await click('#answer');
  assert.deepEqual(await view(), framed, 'the zoomed-in bearing must remain in place between runs');
  await tap(0, h);
  await click('#toggle');
  await click('#labPlay');
  await click('#pause');
  await seek(40);
  const driven = await sample();
  assert.ok(driven.torque > 0 && driven.speed > free.speed);
  near(driven.tension, 0);
  assert.ok(driven.slack > 0);
  await readCord();
  assert.match(await text('#probeValue'), /느슨함/);
  assert.equal(await page.locator('[data-pull]').count(), 0);
  near((await shaft()).x, 0, 1e-5);
  near((await shaft()).y, h, 1e-5);
  await click('#answer');
  await tap(0, h);
  await click('#motorOff');
  assert.deepEqual(await read(), tied);
  await click('#lineAxis');
  assert.deepEqual((await read()).links, tied.links);
  assert.equal((await read()).bars[0].pivot, undefined);
  await click('#undo');
  await click('#undo');
  assert.deepEqual(await read(), powered);
}

// A viewer following the example link can reverse the drive without
// rebuilding the rope. Check the printed values at the same instant.
async function leverExample(ctx) {
  const { page, click, text } = ctx;
  const { drag, tap, read, seek } = await controls(ctx, 'lever');
  const initial = await read();
  const axle = [0, 3.57];
  near(initial.bars[0].pivot, 0.25);
  const measure = async (expected, upwards) => {
    await click('#labPlay');
    await click('#pause');
    await seek(48); // 0.10 s
    if ((await read()).motors.length) {
      assert.match(await text('#probeName'), /모터/);
      await click('#partReading');
      await page.selectOption('#measurePart', 'A');
      await click('#partsBook');
    }
    assert.equal(await text('#reading'), expected);
    assert.equal(await page.evaluate(() => run.at('A').vy > 0), upwards);
    // The picture includes the wrapped arc and all of the spare length.
    const ink = await page.evaluate(() => ({
      drawn: document.querySelector('.tie[data-part="j1"] path').getTotalLength() / Plate.scale,
      rope: run.sim.cords.j1.length,
    }));
    near(ink.drawn, ink.rope, 0.002);
    await click('#answer');
    assert.deepEqual((await read()).links, initial.links);
  };
  await measure('장력 4.62 N', false);
  await drag('[data-build=motor]', axle);
  await measure('느슨함 · 0 N', false);
  await tap(...axle);
  await click('#motorReverse');
  assert.equal((await read()).motors[0].spin, -120);
  await measure('장력 10.97 N', true);
  await tap(...axle);
  await click('#motorOff');
  assert.deepEqual(await read(), initial);
}

async function assemble(ctx) {
  const { page, click, text } = ctx;
  const { tap, drag, build, read, number, seek } = await controls(ctx);
  await click('#emptyPaper');
  await click('#grid');
  const h = 3.57;
  await build('rod');
  await tap(-1, h);
  await tap(3, h);
  await click('#lineAxis');
  near((await read()).bars[0].pivot, 0.5);
  await click('#lineAxis');
  assert.equal((await read()).bars[0].pivot, undefined);
  await drag('[data-build="pin"]', [0, h]);
  const pin = await read();
  near(pin.bars[0].pivot, 0.25);
  assert.equal(pin.tool, null);
  assert.equal(pin.motors.length, 0);
  await drag('[data-build="motor"]', [2, h]);
  const motor = await read();
  near(motor.bars[0].pivot, 0.25);
  assert.equal(motor.motors[0].target, motor.bars[0].id);
  // Precisely reposition the bearing while adjusting its motor. Keep
  // the panel open and the drive selected between successive entries.
  await click('#detail');
  const pivotField = page.locator('#fields [data-field=pivot]');
  for (const percent of [37, 25]) {
    await pivotField.fill(String(percent));
    await pivotField.press('Enter');
    near((await read()).bars[0].pivot, percent / 100);
    assert.ok(await pivotField.isVisible(), 'the motor adjustment must stay open');
    assert.equal(await text('#selectionName'), '모터');
    assert.deepEqual((await read()).motors, motor.motors);
  }
  await click('#closeDetail');
  await click('#motorOff');
  assert.equal((await read()).motors.length, 0);
  near((await read()).bars[0].pivot, 0.25);
  await build('motor');
  await tap(6, h);
  assert.equal((await read()).bars.length, 1);
  assert.equal((await read()).motors.length, 0);
  await build('pulley');
  await tap(4, 6.57);
  await number('radius', 1);
  await build('ball');
  await tap(5, h);
  await click('#partTie');
  await tap(4, 6.57);
  await click('#partBack');
  await tap(4, 6.57);
  await tap(3, h);
  const rig = await read();
  assert.equal(rig.links[0].a, 'A');
  assert.deepEqual(rig.links[0].b, { rod: 1, t: 1 });
  assert.deepEqual(rig.links[0].via, [{ id: 'w1' }]);
  await drag([3, h], [1, h]);
  near((await read()).links[0].b.t, 0.5);
  await click('#partMore');
  assert.equal(await page.inputValue('#linkAtB'), '50');
  await page.fill('#linkAtB', '75');
  await page.press('#linkAtB', 'Enter');
  near((await read()).links[0].b.t, 0.75);
  await click('#partRoute');
  assert.equal(await page.inputValue('#tieAtB'), '75');
  await page.fill('#tieAtB', '100');
  await page.selectOption('#tieMode', 'fixed');
  near(+await page.inputValue('#tieSlack'), 6 + Math.PI);
  await page.fill('#tieSlack', '8');
  assert.match(await text('#threadError'), /짧습니다/);
  assert(await page.isDisabled('#threadForm .solid'));
  await page.fill('#tieSlack', '10');
  await click('#threadForm .solid');
  near((await read()).links[0].fixedLength, 10);
  await click('#partMore');
  await click('#partRoute');
  await page.selectOption('#tieMode', 'slack');
  await page.fill('#tieSlack', '0.1');
  await click('#threadForm .solid');
  near((await read()).links[0].b.t, 1);
  near((await read()).links[0].slack, 0.1);
  await number('slack', 0);
  await drag([5, 5.07], [6, 5.07]);
  const moved = await read();
  near(moved.balls[0].x, 6);
  near(moved.bars[0].x1, 0);
  near(moved.wheels[0].x, 5);
  assert.deepEqual(moved.links, rig.links);
  await click('#undo');
  assert.deepEqual(await read(), rig);
  await click('#redo');
  assert.deepEqual(await read(), moved);
  await click('#labShelf');
  await click('#savedTab');
  await page.fill('#drawingName', '회전축과 실');
  await click('#saveForm button');
  assert.match(await text('#saveMessage'), /저장/);
  await page.reload();
  await click('#practice');
  await click('#labShelf');
  await click('#savedTab');
  await click('#drawings button[title="불러오기"]');
  assert.deepEqual(await read(), moved);
  await click('#partsBook');
  await click('#partsIndex [data-pick="1"]');
  assert.match(await text('#lineAxis'), /축 풀기/);
  await click('#labPlay');
  await click('#pause');
  await seek(220);
  await click('#partsBook');
  await page.selectOption('#measurePart', 'j1');
  await click('#partsBook');
  assert.equal(await text('#probeName'), '실 1');
  assert.match(await text('#meter'), /N/);
  assert(await page.locator('[data-pull]').count() >= 2);
  await click('#partsBook');
  await click('#measureList');
  assert.match(await text('#partsIndex'), /장력 .* N/);
  assert.match(await text('#partsIndex'), /rad\/s/);
  const downloaded = page.waitForEvent('download');
  await click('#measureFile');
  const file = await downloaded;
  const csv = require('node:fs').readFileSync(await file.path(), 'utf8').trimEnd().split('\r\n');
  assert.equal(csv.length, 222);
  const col = csv[0].split(',').indexOf('j1_tension_N');
  near(+csv.at(-1).split(',')[col], await page.evaluate(() => run.sim.cords.j1.tension));
}

async function routeAndMount(ctx) {
  const { click, page } = ctx;
  const { tap, drag, build, read, blank, number } = await controls(ctx);
  await blank();
  await build('pin');
  await tap(-1, 3.57);
  await click('#partMotor');
  await tap(3, 3.57);
  const crank = await read();
  assert.equal(crank.pins.length, 0);
  assert.equal(crank.motors.length, 1);
  assert.equal(crank.bars[0].pivot, 0);
  await click('#undo');
  assert.equal((await read()).pins.length, 1);
  await tap(-1, 3.57);
  await click('#partArm');
  await tap(3, 3.57);
  assert.equal((await read()).pins.length, 0);
  assert.equal((await read()).motors.length, 0);
  await build('pulley');
  await tap(2, 3.57);
  const mounted = await read();
  assert.deepEqual(mounted.wheels[0].hub, { rod: mounted.bars[0].id, t: 0.75 });
  await number('radius', 0.3);
  await click('#partWeight');
  const weighted = await read();
  assert.equal(weighted.wheels[0].r, 0.3);
  assert.equal(weighted.wheels[0].hub, 'A');
  assert.deepEqual(weighted.balls[0].mount, mounted.wheels[0].hub);
  assert.equal(await page.locator('[data-rim="w1"]').count(), 1);
  await click('#partMore');
  await click('#partMate');
  await click('#partMore');
  assert.equal(await page.inputValue('#loadRatio'), '75');
  await click('#partMate');
  await click('#partMore');
  assert.equal(await page.inputValue('#radius'), '0.3');
  await click('#closePart');
  await click('#undo');
  await drag('[data-build="ball"]', [2, 3.57]);
  assert.deepEqual(await read(), weighted);
  await blank();
  await build('pulley');
  await click('#partRepeat');
  await tap(1, 6.57);
  await tap(5, 6.57);
  await build('ball');
  await click('#partRepeat');
  await tap(0, 3.57);
  await tap(6, 3.57);
  await build('rope');
  await drag([0, 3.57], [1, 6.57], [5, 6.57], [6, 3.57]);
  const routed = await read();
  assert.deepEqual(routed.links[0].via, [{ id: 'w1' }, { id: 'w2' }]);
  await click('#partWrap');
  await tap(1, 6.57);
  assert.deepEqual((await read()).links[0].via, [{ id: 'w2' }]);
  await drag([0, 3.57], [1, 6.57]);
  assert.deepEqual(await read(), routed);
  await click('#partWrap');
  await tap(5, 6.57);
  assert.deepEqual((await read()).links[0].via, [{ id: 'w1' }]);
  await click('#partWrap');
  await tap(5, 6.57);
  assert.deepEqual(await read(), routed);
  await click('#partMore');
  await click('#partRoute');
  await page.selectOption('#viaOrder select:first-of-type >> nth=0', '-1');
  await click('#threadForm .solid');
  assert.equal((await read()).links[0].via[0].side, -1);
  await click('#partRemove');
  await click('#partsBook');
  await click('#partsConnect');
  await click('#viaChoices button:first-child');
  await click('#viaChoices button:last-child');
  await click('#threadForm .solid');
  assert.deepEqual(await read(), routed);
  await click('#partMore');
  await click('#partCopy');
  await drag([3, 4.57], [5.5, 1.57]);
  const copy = await read();
  assert.equal(copy.links.length, 2);
  assert.equal(copy.balls.length, 4);
  assert.equal(copy.wheels.length, 4);
  assert.deepEqual(copy.links[1].via, [{ id: 'w3' }, { id: 'w4' }]);
  assert.equal(copy.links[1].b, 'D');
  await click('#undo');
  assert.deepEqual(await read(), routed);
  await blank();
  await build('pulley');
  await tap(2, 3.57);
  await drag('[data-build="ball"]', [2, 3.57]);
  const wheelFirst = await read();
  assert.equal(wheelFirst.wheels[0].hub, 'A');
  await blank();
  await build('ball');
  await tap(2, 3.57);
  await drag('[data-build="pulley"]', [2, 3.57]);
  assert.deepEqual(await read(), wheelFirst);
  await blank();
  await build('pin');
  await tap(0, 3.57);
  await build('rod');
  await drag([-1, 3.57], [3, 3.57]);
  const through = await read();
  assert.equal(through.pins.length, 0);
  near(through.bars[0].pivot, 0.25);
  await click('#undo');
  assert.equal((await read()).pins.length, 1);
}

async function movingPulley(ctx) {
  const { click, page } = ctx;
  const { seek, read } = await controls(ctx);
  await click('#labShelf');
  await click('[data-example="움직도르래"]');
  const rig = await read();
  assert.equal(rig.wheels[0].hub, 'A');
  await click('#labPlay');
  await click('#pause');
  await seek(480);
  const data = await page.evaluate(() => {
    const path = $('#rigging [data-part="j1"] path');
    // Vertical strand from the overhead peg must end on the moving axle's
    // horizontal centreline, not on the old position in the blueprint.
    const y = +path.getAttribute('d').split('A')[0].split(' ').at(-1);
    return { y, axis: Plate.localPoint(run.at('A')).y, a: run.at('A').vy, b: run.at('B').vy };
  });
  near(data.y, data.axis, 0.01);
  near(data.b, -2 * data.a, 0.001);
  assert(data.a > 0.8);
  await click('#partsBook');
  await page.selectOption('#measurePart', 'A');
  await page.selectOption('#measureQuantity', 'A_vy_m_s');
  await page.selectOption('#measureCompare', 'B_vy_m_s');
  assert.equal(await page.locator('#measurePlot circle.line0').count(), 1);
  assert.equal(await page.locator('#measurePlot rect.line1').count(), 1);
  const plot = page.locator('#measurePlot');
  const bounds = await plot.boundingBox();
  const curve = await page.locator('#measurePlot .curve.line0').boundingBox();
  const position = { x: curve.x - bounds.x + curve.width / 2, y: bounds.height * 0.5 };
  if (ctx.phone) await plot.tap({ position });
  else await plot.click({ position });
  near(await page.evaluate(() => run.tick), 240, 3);
  const first = parseFloat(await ctx.text('#plotFirst')), second = parseFloat(await ctx.text('#plotSecond'));
  near(first, data.a / 2, 0.01);
  near(second, -2 * first, 0.002);
  await click('#measureList');
  const cells = page.locator('#partsIndex [data-plot]');
  assert.equal(await cells.nth(0).getAttribute('data-plot'), 'A');
  assert.equal(await cells.nth(1).getAttribute('data-plot'), 'B');
  assert.equal(await cells.nth(0).locator('small span:last-child').textContent(), '세로 속도 ' + await ctx.text('#plotFirst'));
  assert.equal(await cells.nth(1).locator('small span:last-child').textContent(), '세로 속도 ' + await ctx.text('#plotSecond'));
  await click('[data-plot=B]');
  assert.equal(await page.inputValue('#measureQuantity'), 'B_vy_m_s');
  assert.equal(await page.inputValue('#measureCompare'), 'A_vy_m_s');
  near(parseFloat(await ctx.text('#plotFirst')), second);
  await page.selectOption('#measureQuantity', 'B_y_m');
  assert.equal(await page.inputValue('#measureCompare'), 'A_y_m');
  await click('#plotZoom');
  const left = await plot.getAttribute('aria-valuemin');
  assert(+left > 0);
  await click('#partsBook');
  await click('#partsBook');
  assert.equal(await page.inputValue('#measurePart'), 'B');
  assert.equal(await page.inputValue('#measureQuantity'), 'B_y_m');
  assert.equal(await page.inputValue('#measureCompare'), 'A_y_m');
  assert.equal(await plot.getAttribute('aria-valuemin'), left);
  await click('#plotZoom');
  await plot.press('Home');
  assert.equal(await page.evaluate(() => run.tick), 0);
  await plot.press('End');
  assert.equal(await page.evaluate(() => run.tick), 480);
  await click('#partsBook');
  await click('#answer');
  await click('#undo');
  assert.equal((await read()).wheels.length, 0);
}
async function pendulum(ctx) {
  const { click, page, text } = ctx;
  const { seek, read, tap, drag, build, blank } = await controls(ctx);
  await blank();
  await build('rod');
  await drag([-1, 5.57], [2, 5.57]);
  await build('pin');
  await tap(-1, 5.57);
  await build('rod');
  await drag([2, 5.57], [4, 4.57]);
  const rig = await read();
  assert.equal(rig.bars.length, 2);
  const [a, b] = rig.bars;
  assert.equal(b.parent, a.id);
  near(b.pivot, 0);
  near(b.seat, 1);
  assert.match(await text('#lineAxis'), /연결 풀기/);
  await drag([2, 5.57], [0.5, 5.57]);
  const aligned = await read();
  near(aligned.bars[1].x1, 0.5);
  near(aligned.bars[1].seat, 0.5);
  await click('#lineAxis');
  await tap(4, 2.57);
  assert.equal((await read()).bars[1].parent, undefined);
  await click('#detail');
  await click('#extras [data-action="joinBar"]');
  await tap(2, 5.57);
  const again = (await read()).bars[1];
  assert.equal(again.parent, a.id);
  near(again.seat, 1);
  near(again.pivot, 0);
  await build('motor');
  await tap(2, 5.57);
  assert.equal((await read()).motors[0].target, b.id);
  await click('#labPlay');
  await click('#pause');
  await seek(180);
  const result = await page.evaluate(() => {
    const [a, b] = run.world.lines;
    const joint = Hinges.at(Physics.pose(a, run.sim), b.seat);
    const end = Hinges.at(Physics.pose(b, run.sim), b.pivot);
    const m = run.world.motors[0];
    const mat = $('#devices [data-rig="motors"]').transform.baseVal.consolidate().matrix;
    const ink = Plate.localPoint(joint);
    return [delta(joint, end), Math.hypot(mat.e - ink.x, mat.f - ink.y),
      run.sim.rotors[b.id].speed - run.sim.rotors[a.id].speed, run.sim.motors[m.id].speed];
  });
  near(result[0], 0, 0.0001);
  near(result[1], 0, 0.01);
  near(result[2], result[3]);
}
async function copyPulley(ctx) {
  const { click, page } = ctx;
  const { read, tap, build, seek } = await controls(ctx);
  await click('#labShelf');
  await click('#labImport');
  await click('#problemCopies [data-copy="3"]');
  const exam = await read();
  assert.equal(exam.links[0].kind, 'pulley');
  await click('#partsBook');
  await click('#partsIndex [data-pick="j1"]');
  await click('#unGuide');
  const open = await read();
  assert.equal(open.links[0].kind, 'rope');
  assert.equal(open.wheels[0].r, 1.5);
  await click('#undo');
  assert.deepEqual(await read(), exam);
  await build('rope');
  await tap(3, 3.25);
  await tap(0, 3.25);
  const rig = await read();
  assert.equal(rig.links.length, 2);
  assert.deepEqual(rig.links[0], open.links[0]);
  assert.equal(rig.links[1].a, 'A');
  await click('#labPlay');
  await click('#pause');
  await seek(200);
  const data = await page.evaluate(() => {
    const { j1, j2 } = run.sim.cords;
    return [j1.tension, j2.tension, run.at('A').x];
  });
  assert(data[0] > 0 && data[1] > 0 && data[2] < 3);
  await click('#answer');
  await click('#undo');
  assert.deepEqual(await read(), exam);
}
async function balance(ctx) {
  const { click, page } = ctx;
  const { read, tap, drag, blank, number, build, seek } = await controls(ctx);
  await blank();
  const y = 3.57;
  await build('rod');
  await drag([-1, y], [3, y]);
  await click('#lineAxis');
  await drag('[data-build="ball"]', [0, y]);
  await number('bodyMass', 2);
  await build('ball');
  await tap(3, y);
  const pair = await read();
  assert.deepEqual(pair.balls.map((b) => b.mount), [{ rod: 1, t: 0.25 }, { rod: 1, t: 1 }]);
  await number('loadRatio', 75);
  near((await read()).balls[1].x, 2);
  await click('#partMove');
  await tap(5, y);
  assert.equal((await read()).balls[1].mount, undefined);
  await drag([5, y], [3, y]);
  assert.deepEqual(await read(), pair);
  await click('#partsBook');
  await click('#partsIndex [data-pick="1"]');
  await page.keyboard.press('ArrowUp');
  const shifted = await read();
  assert(shifted.bars[0].y1 > y);
  near(shifted.balls[0].y, shifted.bars[0].y1);
  near(shifted.balls[1].y, shifted.bars[0].y2);
  await click('#undo');
  await click('#partsBook');
  await click('#partsIndex [data-pick="1"]');
  await click('#detail');
  await click('#extras [data-action="keepLength"]');
  await drag([3, y], [1, y + 3]);
  const vertical = await read();
  near(vertical.bars[0].x1, 1);
  near(vertical.bars[0].y1, y - 2);
  near(vertical.balls[0].y, y - 1);
  near(vertical.balls[1].y, y + 2);
  await click('#undo');
  await click('#undo');
  assert.deepEqual(await read(), pair);
  await click('#labPlay');
  await click('#pause');
  await seek(480);
  near(await page.evaluate(() => run.sim.rotors[1].speed), 0, 0.0001);
  await click('#answer');
  await click('#partsBook');
  await click('#partsIndex [data-pick="B"]');
  await number('bodyMass', 3);
  await click('#labPlay');
  await click('#pause');
  await seek(240);
  const [left, right] = await page.evaluate(() => [run.at('A').y, run.at('B').y]);
  assert(left > y && right < y);
  near(left - y, (y - right) / 2, 1e-5);
}
async function precisePlacement(ctx) {
  const { click, page } = ctx;
  const { read, blank, build, drag, tap, seek } = await controls(ctx);
  const place = async (tool, x, y) => {
    await build(tool);
    await click('#locate');
    assert.equal(await page.inputValue('#dropType'), tool === 'motor' ? 'motors' : tool);
    await page.fill('#locationForm [name=x]', String(x));
    await page.fill('#locationForm [name=y]', String(y));
    await click('#locationForm .solid');
    await page.waitForSelector('#location', { state: 'hidden' });
  };
  await blank();
  await build('rod');
  await drag([-1, 3.57], [2, 3.57]);
  await place('pin', 0, 4.15);
  near((await read()).pins[0].y, 3.72);
  assert.equal((await read()).bars[0].pivot, undefined);
  await place('pin', 0, 4);
  near((await read()).bars[0].pivot, 1 / 3);
  await place('motor', 0, 4);
  assert.equal((await read()).motors[0].target, 1);
  await place('ball', 1.2, 4);
  near((await read()).balls[0].mount.t, 2.2 / 3);
  await place('pulley', 1.2, 4);
  assert.equal((await read()).wheels[0].hub, 'A');
  await blank();
  const fill = (name, value) => page.fill('#locationForm [name=' + name + ']', String(value));
  await place('pin', 0.6655, 5.0125);
  await build('rod');
  await click('#locate');
  await fill('x', -1.125);
  await fill('y', 5.65);
  await fill('x2', 2.456);
  await fill('y2', 4.375);
  await click('#locationForm .solid');
  const tilted = (await read()).bars[0];
  near(tilted.x1, -1.125);
  near(tilted.y1, 5.22);
  near(tilted.x2, 2.456);
  near(tilted.y2, 3.945);
  assert.equal((await read()).pins.length, 0);
  near(tilted.pivot, 0.5);
  await build('rod');
  await click('#locate');
  const pickPoint = (bar, end) => click(`#places button:text-is("막대 ${bar.id} ${end}")`);
  await pickPoint(tilted, '끝');
  await fill('x2', 4.175);
  await fill('y2', 3);
  await click('#locationForm .solid');
  const arm = (await read()).bars[1];
  assert.equal(arm.parent, tilted.id);
  near(arm.seat, 1);
  await build('rope');
  await click('#locate');
  await pickPoint(tilted, '시작');
  await pickPoint(arm, '끝');
  await click('#locationForm .solid');
  const cable = (await read()).links[0];
  near(cable.a.t, 0);
  near(cable.b.t, 1);
  assert.equal(cable.a.rod, tilted.id);
  assert.equal(cable.b.rod, arm.id);
  await blank();
  await build('rod');
  await drag([-1, 5.57], [2, 5.57]);
  await click('#lineAxis');
  await build('ball');
  await tap(4, 2.57);
  await build('rod');
  await drag([2, 5.57], [4, 2.57]);
  const child = await read();
  assert.equal(child.bars[1].parent, child.bars[0].id);
  assert.deepEqual(child.balls[0].mount, { rod: child.bars[1].id, t: 1 });
  await click('#labPlay');
  await click('#pause');
  await seek(240);
  near(await page.evaluate(() => delta(run.at('A'), Hinges.at(Physics.pose(run.world.lines[1], run.sim), 1))), 0, 1e-5);
}
// Primary tools stay put through selection, fine edits and cancellation.
async function workbenchFlow(ctx) {
  const { page, click, text } = ctx;
  const { build, tap, drag, read, seek } = await controls(ctx);
  const rects = () => page.evaluate(() => [...document.querySelectorAll('#plate,#builders button,#toolbox,#labPlay')]
    .map((e) => {
      const { x, y, width, height } = e.getBoundingClientRect();
      return [x, y, width, height];
    }));
  const start = await rects();
  const stable = async () => assert.deepEqual(await rects(), start);
  const shown = (id) => page.isVisible(id);
  assert.ok(!await shown('#tray'));
  assert.ok(!await shown('#undo'));
  await click('#toolbox');
  assert.equal(await page.getAttribute('#toolbox', 'aria-expanded'), 'true');
  assert.equal(await page.locator('#tray [data-tool]:visible').count(), 8);
  assert.ok(!await shown('#tray [data-tool=motor]'));
  await stable();
  await page.keyboard.press('Escape');
  assert.ok(!await shown('#tray'));
  await click('#emptyPaper');
  assert.ok(!await shown('#emptyPaper'));
  await click('#toolbox');
  await drag('[data-tool=fan]', [1, 3.57]);
  assert.equal(await page.evaluate(() => run.world.fans.length), 1);
  assert.ok(!await shown('#tray'));
  assert.ok(await shown('#powerValue'));
  await page.fill('#powerValue', '20');
  await page.press('#powerValue', 'Enter');
  assert.equal(await page.evaluate(() => run.world.fans[0].power), 20);
  await stable();
  await click('#detail');
  assert.ok(await shown('#extras [data-action=copy]'));
  assert.equal(await text('#details #powerName'), '풍속');
  assert.equal(await page.inputValue('#details #powerValue'), '20');
  await page.keyboard.press('Escape');
  assert.ok(!await shown('#details'));
  assert.ok(await shown('#inspector #powerValue'));
  assert.ok(await shown('#remove'));
  await click('#remove');
  await build('rod');
  await tap(-1, 3.57);
  await tap(3, 3.57);
  for (const id of ['#lineAxis', '#lineTie', '#detail', '#remove']) assert.ok(await shown(id), id);
  assert.ok(!await shown('#toggle'), 'a bare bar cannot accept power');
  assert.ok(!await shown('#powerValue'));
  await stable();
  await click('#detail');
  await page.fill('#powerValue', '3');
  await page.press('#powerValue', 'Enter');
  await click('#closeDetail');
  near((await read()).bars[0].mass, 3);
  await click('#lineAxis');
  assert.ok(await shown('#toggle'), 'the bearing can now be powered');
  await click('#lineTie');
  await tap(3, 3.57);
  await click('#toolbox');
  await click('#toolbox');
  // Looking at available tools must not lose an incomplete route.
  assert.equal((await read()).tool, 'rope');
  assert.ok(await shown('#partBack'));
  await stable();
  await click('#partBack');
  await click('#partDone');
  await click('#labShelf');
  await click('[data-example="지레와 도르래"]');
  await click('#labPlay');
  await click('#pause');
  for (const tick of [0, 240, 720, 240]) {
    await seek(tick);
    assert.ok(await page.evaluate(() => {
      const box = $('#plate').getBoundingClientRect(), m = $('#board').getScreenCTM();
      return ['A', 'B'].every((id) => {
        const p = Plate.localPoint(run.at(id));
        const ball = new DOMPoint(p.x, p.y).matrixTransform(m);
        return ball.x > box.left + 7 && ball.x < box.right - 7 && ball.y > box.top + 7 && ball.y < box.bottom - 7;
      });
    }), 'both counterweights remain visible at tick ' + tick);
  }
  if (await shown('#trayMore')) {
    await click('#trayMore');
    assert.ok(await shown('[data-tool=sand]'));
    await page.keyboard.press('Escape');
    assert.ok(!await shown('[data-tool=sand]'));
    await click('#trayMore');
  }
  await click('[data-tool=sand]');
  assert.ok(await shown('#powerValue'));
  await click('#doneTool');
  await click('#answer');
  assert.ok(!await shown('#tray'));
  await click('#toolbox');
  await click('[data-tool=pad]');
  assert.equal(await page.innerText('#selectionName'), '고무판');
  assert.ok(!await shown('#lineAxis'));
}

async function suspension(ctx) {
  const { page, click } = ctx;
  const { build, blank, tap, drag, read, number, seek } = await controls(ctx);
  await blank();
  await click('#toolbox');
  await build('spring');
  await drag([2, 6.57], [2, 3.57]);
  const spring = await read();
  assert.equal(spring.pins.length, 1);
  assert.equal(spring.balls.length, 1);
  assert.equal(spring.links[0].a, 'p1');
  assert.equal(spring.links[0].b, 'A');
  near(spring.links[0].rest, 3);
  await number('linkK', 32);
  await number('linkRest', 2.8);
  await build('rope');
  await tap(2, 6.57);
  await page.selectOption('#linkKind', 'damper');
  await tap(2, 3.57);
  await number('linkC', 1.25);
  const pair = await read();
  assert.equal(pair.links[0].k, 32);
  assert.equal(pair.links[0].rest, 2.8);
  assert.equal(pair.links[1].c, 1.25);
  assert.equal(pair.balls.length, 1);
  assert.equal(pair.pins.length, 1);
  await tap(2, 3.57);
  await click('#partMore');
  await page.selectOption('#bodyGuide', '90');
  assert.equal((await read()).balls[0].guide, 90);
  await click('#ballPages [data-page=loads]');
  const applied = { drivePower: 2, driveHz: 0.5, driveAngle: 90, drivePhase: 30, charge: 1 };
  for (const [name, value] of Object.entries(applied)) {
    await page.fill('#' + name, String(value));
    await page.press('#' + name, 'Enter');
  }
  await click('#closePart');
  await click('#labParams');
  assert.equal(await page.locator('#labForm [name=charge], #labForm [name=m]').count(), 0);
  await page.fill('#labForm [name=induction]', '0.75');
  await page.selectOption('#labForm [name=fieldScope]', 'box');
  for (const [name, value] of Object.entries({ fieldX: 1, fieldY: 3, fieldWidth: 3, fieldHeight: 2 }))
    await page.fill('#labForm [name=' + name + ']', String(value));
  const terrain = '#labForm [name=terrain]', fieldY = '#labForm [name=fieldY]';
  const sideView = await page.inputValue(terrain);
  await page.selectOption(terrain, 'plan');
  near(+await page.inputValue(fieldY), 2.57);
  await page.selectOption(terrain, sideView);
  near(+await page.inputValue(fieldY), 3);
  await click('#labForm .solid');
  assert.deepEqual(await page.evaluate(() => level.fieldBox), { x: 1, y: 2.57, width: 3, height: 2 });
  assert(await page.isVisible('#diagram [data-magnetic-field]'));
  const bob = (await read()).balls[0];
  assert.deepEqual(bob.driveForce, { force: 2, hz: 0.5, angle: 90, phase: 30 });
  assert.equal(bob.charge, 1);
  await click('#labPlay');
  await click('#pause');
  await seek(360);
  const sample = await page.evaluate(() => ({ x: run.sim.x, y: run.sim.y, axial: run.sim.axial }));
  near(sample.x, bob.x);
  assert(sample.y < bob.y);
  near(sample.axial.j1.force, 32 * (sample.axial.j1.length - 2.8));
  near(sample.axial.j2.force, 1.25 * sample.axial.j2.rate);
  await click('#partsBook');
  await page.selectOption('#measurePart', 'j2');
  assert.equal(await page.inputValue('#measureQuantity'), 'j2_force_N');
  await page.selectOption('#measureCompare', 'j1_force_N');
  await page.selectOption('#measurePart', 'A');
  await page.selectOption('#measureQuantity', 'A_drive_N');
  await click('#partsBook');
  await click('#answer');
  await blank();
  assert(!await page.isVisible('#diagram [data-magnetic-field]'));
  await click('#toolbox');
  await build('strut');
  await click('#partRepeat');
  await tap(0, 6.57);
  await tap(2, 5.07);
  await tap(4, 3.57);
  const pendulum = await read();
  assert.deepEqual(pendulum.links.map((j) => [j.kind, j.a, j.b]),
    [['strut', 'p1', 'A'], ['strut', 'A', 'B']]);
  await click('#partDone');
  await click('#undo');
  assert.equal((await read()).balls.length, 1);
  await click('#redo');
  assert.equal((await read()).balls.length, 2);
}

async function crankDrive(ctx) {
  const { click, page, text } = ctx;
  const { build, tap, number, read, blank, seek } = await controls(ctx);
  await blank();
  await click('#toolbox');
  await build('gear');
  await tap(0, 4.57);
  await click('#meshGear');
  await tap(4, 4.57);
  near((await read()).gears[1].x, 3);
  await number('gearTeeth', 12);
  const gears = (await read()).gears;
  near(gears[1].x, 2.5);
  await click('#partMore');
  await click('#gearRack');
  assert.equal((await read()).gears[1].rack, true);
  await click('#closePart');
  await click('#undo');
  await tap(0, 4.57);
  await click('#partMotor');
  assert.equal((await read()).motors[0].target, 'g1');
  await click('#partsBook');
  await click('[data-pick=g2]');
  await click('#meshGear');
  await tap(6, 4.57);
  await click('#partsBook');
  await click('[data-pick=g2]');
  await number('gearTeeth', 18);
  const train = (await read()).gears;
  near(train[0].x, 0);
  near(train[1].x, 3);
  near(train[2].x, 6);
  await click('#undo');
  near((await read()).gears[2].x, 5);
  await click('#undo');
  assert.deepEqual((await read()).gears, gears);
  await build('ball');
  await tap(6, 4.57);
  await click('#partMore');
  await page.selectOption('#bodyGuide', '0');
  await click('#closePart');
  await tap(2.5, 4.57);
  await click('#partTie');
  await page.selectOption('#linkKind', 'strut');
  await click('#partRoute');
  assert.equal(await page.inputValue('#tieA'), 'g2');
  await page.fill('#tieAtA', '60');
  await page.fill('#tieAngleA', '60');
  await page.selectOption('#tieB', 'A');
  assert.equal(await text('#threadError'), '');
  await click('#threadForm .solid');
  const design = await read();
  assert.deepEqual(design.links[0].a, { gear: 'g2', t: 0.6, angle: 60 });
  assert.equal(design.links[0].kind, 'strut');
  await click('#partMore');
  assert.equal(await page.inputValue('#linkAtA'), '60');
  assert.equal(await page.inputValue('#linkAngleA'), '60');
  await click('#partRoute');
  await page.selectOption('#tieKind', 'spring');
  await click('#threadForm .solid');
  assert((await read()).links[0].rest > 3);
  await click('#undo');
  assert.deepEqual((await read()).links, design.links);
  await click('#partsBook');
  await click('[data-pick=j1]');
  await click('#labPlay');
  await click('#pause');
  await seek(360);
  assert.equal(await text('#probeName'), '진자봉 1');
  const s = await page.evaluate(() => run.sim);
  assert(Math.abs(s.gears.g1.speed) > 0.001);
  near(s.gears.g1.speed * 1.5, -s.gears.g2.speed, 0.0001);
  near(s.y, 4.57);
  assert(Math.abs(s.x - 6) > 0.001);
  await tap(2.5, 4.57);
  assert.equal(await text('#probeName'), '기어 2');
  assert.match(await text('#meter'), /rad\/s/);
  await tap(s.x, s.y);
  assert.equal(await text('#probeName'), '공 A');
  const end = await page.evaluate(() => Gears.point(level, level.links[0].a, run.sim));
  await tap((s.x + end.x) / 2, (s.y + end.y) / 2);
  assert.equal(await text('#probeName'), '진자봉 1');
  assert.match(await text('#meter'), /N/);
  assert.equal(await page.evaluate(() => run.tick), 360);
  await click('#partsBook');
  assert.equal(await page.inputValue('#measureQuantity'), 'j1_force_N');
  await page.selectOption('#measurePart', 'g1');
  await page.selectOption('#measureQuantity', 'g1_omega_rad_s');
  await page.selectOption('#measureCompare', 'g2_omega_rad_s');
  near(parseFloat(await text('#plotFirst')) * 1.5, -parseFloat(await text('#plotSecond')), 0.002);
  await click('#partsBook');
  await click('#answer');
  await click('#partsBook');
  await click('[data-pick=g1]');
  await click('#partRemove');
  const remaining = await read();
  assert.equal(remaining.gears.length, 1);
  assert.equal(remaining.links.length, 1);
  assert.equal(remaining.motors.length, 0);
}

async function coupledLab(ctx) {
  const { click, page, text } = ctx;
  const { read, seek } = await controls(ctx);
  await click('#labShelf');
  await click('[data-example="연결 실험실"]');
  const start = await read();
  assert.equal(start.balls.length, 30);
  assert.equal(start.links.length, 54);
  assert.equal(start.wheels.length, 5);
  assert.equal(start.gears.length, 3);
  await click('#partsBook');
  await page.fill('#partsFilter', '구름바퀴3');
  await click('[data-pick=g3]');
  assert.equal(await page.evaluate(() => Lab.selected), 'g3');
  await click('#partDone');
  await click('#labPlay');
  await click('#pause');
  await seek(480);
  const frame = await page.evaluate(() => run.sim);
  const rope = start.links.find((j) => j.kind === 'rope');
  assert(frame.cords[rope.id].tension > 0);
  await click('#partsBook');
  await click('#measureList');
  assert(await page.locator('#partsIndex .measurement').evaluateAll((rows) =>
    rows.length > 50 && rows.every((row) => row.scrollWidth <= row.clientWidth + 1)));
  await page.fill('#partsFilter', '기어 2');
  assert(await page.isVisible('[data-plot=g2]'));
  assert(!await page.isVisible('[data-plot=g1]'));
  await click('[data-plot=g2]');
  assert.equal(await page.inputValue('#measureQuantity'), 'g2_omega_rad_s');
  near(parseFloat(await text('#plotFirst')), frame.gears.g2.speed, 0.001);
  await page.selectOption('#measureCompare', 'g1_omega_rad_s');
  assert(await page.isVisible('#rigging [data-part=g1][data-chart=other]'));
  near(parseFloat(await text('#plotSecond')), frame.gears.g1.speed, 0.001);
  await click('#measureList');
  await page.fill('#partsFilter', '용수철');
  await click('[data-plot=j1]');
  assert.equal(await page.inputValue('#measureQuantity'), 'j1_force_N');
  assert.equal(await page.locator('#rigging [data-chart=other]').count(), 0);
  await page.press('#measurePlot', 'Home');
  await page.press('#measurePlot', 'End');
  near(parseFloat(await text('#plotFirst')), frame.axial.j1.force, 0.001);
  assert(!await page.isVisible('[data-plot=g2]'));
  await click('#partsBook');
  const { width, height } = page.viewportSize();
  await page.setViewportSize({ width: height, height: width });
  await page.waitForFunction(() => {
    const frame = document.querySelector('#diagram').getBoundingClientRect();
    return [...document.querySelectorAll('#rigging [data-part],#board [data-ball]')].every((node) => {
      const rect = node.getBoundingClientRect();
      return rect.top >= frame.top - 1 && rect.bottom <= frame.bottom + 1 &&
        rect.left >= frame.left - 1 && rect.right <= frame.right + 1;
    });
  });
  assert.equal(await page.evaluate(() => run.tick), 480);
  assert.deepEqual(await page.evaluate(() => run.sim.gears), frame.gears);
}

async function combineSheets(ctx) {
  const { click, page } = ctx;
  const { read, seek } = await controls(ctx);
  const initial = await read();
  assert.equal(initial.balls.length, 1);
  await click('#labShelf');
  await click('#savedTab');
  await page.fill('#drawingName', '발사할 공');
  await click('#saveForm button');
  await click('#drawings [data-append="0"]');
  const launch = await read();
  assert.equal(launch.balls.length, 2);
  assert.notEqual(launch.balls[0].id, launch.balls[1].id);
  assert.equal(launch.balls[1].v, launch.balls[0].v);
  assert(launch.balls[1].x > launch.balls[0].x);
  await click('#undo');
  assert.deepEqual(await read(), initial);
  await click('#labShelf');
  await click('[data-example="기어와 크랭크"]');
  const original = await read();
  await click('#labShelf');
  await click('#savedTab');
  await page.fill('#drawingName', '크랭크');
  await click('#saveForm button');
  await click('#sampleTab');
  await click('[data-example="현가 진자"]');
  const base = await read();
  await click('#labShelf');
  await click('#addMode');
  await click('[data-example="다섯 도르래"]');
  const pair = await read();
  assert.equal(pair.balls.length, base.balls.length + 8);
  assert.deepEqual(pair.balls.slice(0, base.balls.length), base.balls);
  assert.equal(pair.wheels.length, 5);
  await click('#undo');
  assert.deepEqual(await read(), base);
  await click('#redo');
  assert.deepEqual(await read(), pair);
  await click('#labShelf');
  await click('#savedTab');
  await click('#drawings [data-append="0"]');
  const full = await read();
  assert.equal(full.balls.length, pair.balls.length + original.balls.length);
  assert.equal(full.gears.length, original.gears.length);
  assert.equal(full.bars.length, 2);
  assert.equal(full.motors[0].target, full.gears[0].id);
  assert.equal(full.links[pair.links.length].b.rod, full.bars[1].id);
  // Join all three drawings through sockets using the ordinary link editor.
  for (const [a, b] of [[String(full.bars[0].id), pair.balls[2].id], [pair.balls[3].id, 'g1']]) {
    await click('#partsBook');
    await click('#partsConnect');
    await page.selectOption('#tieKind', 'spring');
    await page.selectOption('#tieA', a);
    await page.selectOption('#tieB', b);
    await click('#threadForm .solid');
  }
  assert(await page.evaluate(() => {
    const group = Rigging.cluster(level, run.world, level.balls[0].id);
    return level.links.every((j) => group.has(j.id)) && level.gears.every((g) => group.has(g.id));
  }));
  await click('#labPlay');
  await click('#pause');
  await seek(480);
  const first = await page.evaluate(() => run.sim);
  assert(first.gears.g1.turn > 0);
  assert(Object.keys(first.cords).length === 1);
  await seek(120);
  await seek(480);
  assert.deepEqual(await page.evaluate(() => run.sim), first);
}

// Repeat the two experiments in the guide through the actual drawing tools.
async function comparison(ctx) {
  const { click, page } = ctx;
  const { read, seek } = await controls(ctx);
  const sample = async (name) => {
    await click('#labShelf');
    await click('[data-example="' + name + '"]');
  };
  const roll = async () => {
    await click('#labPlay');
    await click('#pause');
    await seek(1440);
    await click('#partsBook');
    await page.selectOption('#measurePart', 'AC');
    await click('#partsBook');
    const point = await page.evaluate(() => run.at('AC'));
    await click('#answer');
    return point;
  };
  await sample('연결 실험실');
  const a = await roll();
  await click('#partsBook');
  await page.fill('#partsFilter', '모터 6');
  await click('[data-pick="6"]');
  await click('#toggle');
  assert.equal((await read()).motors[0].enabled, false);
  const b = await roll();
  near(Math.hypot(a.x - b.x, a.y - b.y), 2.51, 0.005);

  await sample('기어와 크랭크');
  await click('#labShelf');
  await click('#addMode');
  await click('[data-example="현가 진자"]');
  const parts = await read();
  assert.equal(parts.bars.length, 2);
  await click('#partsBook');
  await click('#partsConnect');
  await page.selectOption('#tieKind', 'spring');
  for (const [key, rod, end] of [['A', parts.bars[0], 100], ['B', parts.bars[1], 0]]) {
    await page.selectOption('#tie' + key, String(rod.id));
    await page.fill('#tieAt' + key, String(end));
  }
  await click('#threadForm .solid');
  const spring = (await read()).links.at(-1);
  assert.equal(spring.kind, 'spring');
  assert.deepEqual(spring.a, { rod: parts.bars[0].id, t: 1 });
  assert.deepEqual(spring.b, { rod: parts.bars[1].id, t: 0 });
  await click('#labPlay');
  await click('#pause');
  await seek(480);
  assert(Math.abs(await page.evaluate((id) => run.sim.axial[id].force, spring.id)) > 0.01);
}

async function compareRuns(ctx) {
  const { page, click, text } = ctx;
  const { read, seek } = await controls(ctx);
  const at = async (t) => {
    await page.fill('#plotNow', String(t));
    await page.press('#plotNow', 'Enter');
    assert.equal(await page.evaluate(() => run.tick), t * 480);
  };
  const trial = async () => {
    await click('#labPlay');
    await click('#pause');
    await seek(1536);
    await click('#partsBook');
    await at(3);
  };
  await click('#labShelf');
  await click('[data-example="연결 실험실"]');
  const { motors } = await read();
  await trial();
  await click('#measureList');
  await page.fill('#partsFilter', '공 AC');
  await click('[data-plot=AC]');
  assert.equal(await page.inputValue('#measureQuantity'), 'AC_speed_m_s');
  await page.selectOption('#measureQuantity', 'AC_y_m');
  assert.equal(await page.inputValue('#measureQuantity'), 'AC_y_m');
  const first = parseFloat(await text('#plotFirst'));
  await click('#keepReading');
  assert.match(await text('#plotReference'), /공 AC.*3\.00 s/);
  await click('#partsBook');
  await click('#answer');
  await click('#partsBook');
  await click('[data-pick="' + motors[0].id + '"]');
  await click('#toggle');
  assert.equal((await read()).motors[0].enabled, false);
  await trial();
  assert.equal(await page.inputValue('#measurePart'), 'AC');
  assert.equal(await page.inputValue('#measureCompare'), 'base');
  near(parseFloat(await text('#plotSecond')), first, 0.001);
  assert.match(await text('#plotReference'), /위치 차이 2\.51 m/);
  assert(await page.evaluate(() => $('#historyPlot').scrollWidth <= $('#historyPlot').clientWidth + 1));
  await at(3.125);
  assert.equal(await text('#plotSecond'), '—');
  assert.equal(await page.locator('[data-reference]').count(), 0);
  await at(0);
  assert.match(await text('#plotReference'), /위치 차이 0\.00 m/);
  await at(3);
  await click('#partsBook');
  assert.match(await text('#reading'), /위치 차이 2\.51 m/);
  assert(await page.isVisible('[data-reference=AC]'));
  await click('#partsBook');
  await click('#keepReading');
  assert(!await page.isVisible('#plotReference'));
  assert.equal(await page.locator('[data-reference]').count(), 0);
  assert.equal(await page.inputValue('#measureCompare'), '');
}

// Rebuild the worked example in the guide through the ordinary controls.
async function rollingLift(ctx) {
  const { page, click } = ctx;
  const { build, tap, blank, screen, number, seek } = await controls(ctx);
  await blank();
  await click('#labParams');
  await page.selectOption('#labForm [name=gravityModel]', 'flat');
  await page.fill('#labForm [name=g]', '9.81');
  await click('#labForm .solid');
  const frame = await page.locator('#diagram').boundingBox();
  for (let i = 0; i < 4; i++) {
    const [left, top] = await screen([-4, 8.57]), [right] = await screen([9, 7.57]);
    if (left > frame.x + 10 && right < frame.x + frame.width - 10 && top > frame.y + 45) break;
    await click('#menu');
    await click('#zoomOut');
  }
  await click('#toolbox');
  await build('gear');
  await tap(0, 8.57);
  await number('gearTeeth', 12);
  await click('#partMore');
  await click('#gearRack');
  await click('#closePart');
  await build('pin');
  await tap(-4, 8.57);
  await build('pin');
  await tap(9, 7.57);
  await build('pulley');
  await tap(6, 7.57);
  await number('radius', 1);
  await build('ball');
  await tap(8, 3.57);
  await number('bodyMass', 4);
  await click('#partMore');
  await page.selectOption('#bodyGuide', '90');
  await click('#closePart');
  await build('pulley');
  await tap(8, 3.57);
  await number('radius', 1);
  for (const [kind, pin] of [['rope', 'p2'], ['spring', 'p1']]) {
    await click('#partsBook');
    await click('#partsConnect');
    await page.selectOption('#tieKind', kind);
    await page.selectOption('#tieA', 'g1');
    await page.fill('#tieAtA', '0');
    await page.selectOption('#tieB', pin);
    if (kind === 'rope') {
      await click('#viaChoices button:first-child');
      await click('#viaChoices button:last-child');
      await page.selectOption('#viaOrder label:first-child select', '-1');
      await page.selectOption('#viaOrder label:last-child select', '1');
    }
    await click('#threadForm .solid');
  }
  await number('linkK', 16);
  await click('#partDone');
  await click('#labPlay');
  await click('#pause');
  await seek(754);
  const s = await page.evaluate(() => run.sim);
  near(s.gears.g1.travel, 2.4525, 0.0005);
  near(3.57 - s.y, 1.22625, 0.00025);
  near(s.cords.j1.tension, 24.525, 0.005);
}

// Start with an empty paper. The thread leaves the tray only once and
// a weight is dropped after the far end has already been tied.
async function firstRig(ctx) {
  const { page, click, text } = ctx;
  const { drag, read, tap, seek } = await controls(ctx, 'blank');
  const y = 3.57, tip = [3, y], hub = [4.5, y + 3], end = [6, y];
  await drag('[data-build=rod]', [1, y]);
  await drag('[data-build=pin]', [0, y]);
  await drag('[data-build=pulley]', hub);
  await drag('[data-build=rope]', tip, hub, end);
  const tied = await read();
  assert.equal(tied.links.length, 1);
  assert.equal(tied.pins.length, 1);
  assert.deepEqual(tied.links[0].via, [{ id: 'w1' }]);
  assert.deepEqual(tied.links[0].a, { rod: tied.bars[0].id, t: 1 });
  assert.equal(tied.links[0].b, tied.pins[0].id);
  assert(await page.isVisible('#partLoad'));
  assert(await page.isVisible('#partWrap'));
  assert(await page.evaluate(() => {
    const name = $('#partBar > b');
    return name.clientWidth && name.clientWidth >= name.scrollWidth - 1;
  }));
  await drag('[data-build=ball]', end);
  const loaded = await read();
  assert.equal(loaded.links[0].b, 'A');
  assert.equal(loaded.pins.length, 0);
  assert.equal(loaded.balls.length, 1);
  await click('#undo');
  assert.deepEqual(await read(), tied);
  await click('#redo');
  assert.deepEqual(await read(), loaded);
  await tap(1.5, y);
  assert.equal(await text('#selectionName'), '막대');
  await drag('[data-build=motor]', [0, y]);
  const powered = await read();
  assert.equal(powered.motors[0].target, powered.bars[0].id);
  await tap(1.5, y);
  assert.equal(await text('#selectionName'), '막대');
  await tap(0, y);
  assert.equal(await text('#selectionName'), '모터');
  // A squeezed slider must not cover the name or the direction button.
  assert(await page.evaluate(() => {
    const controls = ['#selectionName', '#power', '#amount', '#motorReverse', '#toggle', '#motorOff', '#detail']
      .map((id) => $(id).getBoundingClientRect()).filter((box) => box.width);
    return controls.every((box, i) => !i || box.left >= controls[i - 1].right - 1);
  }));
  await click('#motorReverse');
  near((await read()).motors[0].spin, -powered.motors[0].spin);
  await click('#detail');
  assert(await page.isVisible('#details #power'));
  assert.equal(await page.inputValue('#details #powerValue'), String(-powered.motors[0].spin));
  await click('#closeDetail');
  await click('#labPlay');
  await click('#pause');
  await seek(48);
  const tick = () => page.evaluate(() => run.tick);
  assert(await page.evaluate(() => run.sim.cords.j1.tension > 0 && run.at('A').vy > 0));
  assert.equal(await page.locator('#watch, #watchBall').count(), 0);
  await tap(...hub);
  assert.equal(await text('#probeName'), '도르래 P1');
  await click('#partReading');
  assert.equal(await page.inputValue('#measurePart'), 'w1');
  assert.equal(await page.inputValue('#measureQuantity'), 'w1_j1_tension_N');
  near(parseFloat(await text('#plotFirst')), await page.evaluate(() => run.sim.cords.j1.tension), 0.001);
  assert.equal(await tick(), 48);
  const figure = await page.locator('#plate').boundingBox(), plot = await page.locator('#measurePlot').boundingBox();
  assert(figure.width > 100 && plot.width > 190 && plot.height >= 72);
  assert(figure.x + figure.width <= plot.x + 1 || figure.y + figure.height <= plot.y + 1);
  assert(!await page.isVisible('#partsSheet'));
  // A slow device may have recorded more than 0.1 s before the
  // pause. Seeking backwards keeps those samples available to End.
  const lastTick = await page.evaluate(() => run.end);
  await page.press('#measurePlot', 'Home');
  assert.equal(await tick(), 0);
  await page.press('#measurePlot', 'End');
  assert.equal(await tick(), lastTick);
  const load = await page.evaluate(() => run.at('A'));
  await tap(load.x, load.y);
  assert.equal(await page.inputValue('#measurePart'), 'A');
  assert.equal(await page.inputValue('#measureQuantity'), 'A_speed_m_s');
  near(parseFloat(await text('#plotFirst')), Math.hypot(load.vx, load.vy), 0.001);
  assert.equal(await page.locator('#measureQuantity [value^=j]').count(), 0);
  await click('#plotMin');
  assert.equal(await tick(), 0);
  await click('#plotMax');
  assert((await tick()) > 0);
  await click('#plotZoom');
  assert.equal(await page.getAttribute('#plotZoom', 'aria-pressed'), 'true');
  await click('#plotZoom');
  await tap(...hub);
  assert.equal(await page.inputValue('#measurePart'), 'w1');
  await click('#partsBook');
  await click('#editProbe');
  assert.equal(await page.inputValue('#radius'), String(powered.wheels[0].r));
  assert.deepEqual((await read()).links, powered.links);
}

// A field exists on an empty sheet. Launch and force settings belong to
// the tapped ball, including edits made before its force amplitude is set.
async function objectSettings(ctx) {
  const { page, click, text } = ctx;
  const { drag, read, tap } = await controls(ctx, 'blank');
  const field = async (id, value) => {
    assert(await page.isVisible('#partBar #' + id), id);
    await page.fill('#' + id, String(value));
    await page.press('#' + id, 'Enter');
    assert(await page.isVisible('#partDetails'), id);
  };
  await click('#labParams');
  assert.equal(await page.locator('#labForm [name=charge], #labForm [name=m], #labForm [name=v], #labForm [name=restitution]').count(), 0);
  await page.fill('#labForm [name=induction]', '0.6');
  await click('#labForm .solid');
  assert.equal(await page.evaluate(() => level.induction), 0.6);
  assert.equal((await read()).balls.length, 0);
  const y = 3.57;
  await drag('[data-build=ball]', [1, y]);
  await drag('[data-build=ball]', [5, y]);
  const [a, b] = (await read()).balls;
  assert.equal(b.id, 'B');
  await click('#partMore');
  await field(await page.isVisible('#detailMass') ? 'detailMass' : 'bodyMass', 2.5);
  await field('partY', 4);
  await field('bodySpeed', 2);
  await field('bodyAngle', 35);
  await field('ballRestitution', 0.25);
  await click('#ballPages [data-page=loads]');
  await field('driveHz', 1.25);
  await field('drivePhase', 15);
  await field('driveAngle', -45);
  await field('drivePower', 3);
  await field('charge', -0.4);
  const [a1, b1] = (await read()).balls;
  assert.deepEqual(a1, a);
  near(b1.m, 2.5);
  near(b1.v, 2);
  near(b1.angle, 35);
  near(b1.charge, -0.4);
  near(b1.restitution, 0.25);
  assert.deepEqual(b1.driveForce, { force: 3, hz: 1.25, angle: -45, phase: 15 });
  await click('#ballPages [data-page=astro]');
  assert(!await page.isVisible('#escapeLaunch'));
  await click('#collapseCompare');
  assert.equal(await text('#collapseObject option:checked'), '공 B');
  assert.match(await text('#collapseMetrics'), /2\.5 kg/);
  await click('#collapseDialog [data-icon=close]');
  await click('#partCopy');
  const copy = (await read()).balls[2];
  for (const field of ['m', 'v', 'angle', 'restitution', 'charge', 'driveForce'])
    assert.deepEqual(copy[field], b1[field], field);
  await click('#undo');
  assert.deepEqual((await read()).balls, [a, b1]);
  await click('#labParams');
  await page.fill('#labForm [name=induction]', '0');
  await click('#labForm .solid');
  assert.deepEqual((await read()).balls, [a, b1]);
  await tap(a.x, a.y);
  await click('#partMore');
  await click('#ballPages [data-page=loads]');
  near(+(await page.inputValue('#charge')), 0);
  near(+(await page.inputValue('#drivePower')), 0);
  await click('#ballPages [data-page=astro]');
  await click('#escapeLaunch');
  const [launched, unchanged] = (await read()).balls;
  assert(launched.v > 11180 && launched.v < 11190);
  near(launched.angle, 90, 0.001);
  assert.deepEqual(unchanged, b1);
  assert(await page.isVisible('#bodySpeed'));
  near(+(await page.inputValue('#bodySpeed')), launched.v);
}

// Long flights use a variable time step. The graph, measurement table
// and baseline share a scale, while the downloadable record stays in SI.
async function sandAnalysis(ctx) {
  const { page, click, text } = ctx;
  const { seek } = await controls(ctx);
  for (const [sample, metric, expected, count] of [
    ['모래시계', 'center_y_m', 5.058, 304],
    ['바람에 날리는 모래', 'center_x_m', 8.728, 206],
  ]) {
    await click('#labShelf');
    await click('[data-example="' + sample + '"]');
    await click('#labPlay');
    await click('#pause');
    await seek(480);
    await click('#partsBook');
    const id = await page.evaluate(() => run.world.sand[0].id);
    const key = 'sand' + id + '_';
    assert.equal(await page.inputValue('#measureQuantity'), key + metric);
    near(parseFloat(await text('#plotFirst')), expected, 0.003);
    assert(await page.isVisible('#grains [data-sand-center=s' + id + ']'));
    await click('#measureList');
    assert.equal(await text('[data-quantity=' + key + 'count] span'), count + ' 개');
    const width = await text('[data-quantity=' + key + 'width_m] span');
    await click('[data-quantity=' + key + 'width_m]');
    assert.equal(await page.inputValue('#measureQuantity'), key + 'width_m');
    assert.equal(await text('#plotFirst'), width);
    assert.equal(await page.evaluate(() => run.tick), 480);
    await click('#partsBook');
    assert(!await page.isVisible('#partsSheet'));
    assert(!await page.isVisible('#grains [data-sand-center]'));
    assert.equal(await text('#probeValue'), count + '개');
    assert(await page.evaluate(() => $('#probeExtra').scrollWidth <= $('#probeExtra').clientWidth + 1));
    await click('#editProbe');
    assert.equal(await text('#detailTitle'), '모래 ' + id);
    assert.equal(await text('#details #powerName'), '밀도');
    await page.fill('#details #powerValue', '40');
    await page.press('#powerValue', 'Enter');
    near(await page.evaluate(() => run.world.sand[0].strength), 0.4);
    await click('#closeDetail');
    assert.equal(await page.inputValue('#inspector #powerValue'), '40');
  }
}

async function flightAnalysis(ctx) {
  const { page, click, text } = ctx;
  const { tap, build, read } = await controls(ctx, 'blank');
  await build('ball');
  await tap(1, 3.57);
  await click('#partMore');
  await click('#ballPages [data-page=astro]');
  await click('#escapeLaunch');
  const [a] = (await read()).balls;
  await click('#closePart');
  await click('#labPlay');
  await click('#pause');
  await page.fill('#seek', '5600');
  await page.waitForSelector('#transport:not([aria-busy])');
  assert.equal(await page.evaluate(() => run.sim.sky.result), 'escape');
  await click('#partsBook');
  assert.match(await text('#measureQuantity option:checked'), /km\/s/);
  near(parseFloat(await text('#plotMax b')), a.v / 1000, 1e-5);
  await page.selectOption('#measureQuantity', 'A_y_m');
  await click('#plotZoom');
  await click('#keepReading');
  const plot = page.locator('#measurePlot');
  const start = +(await plot.getAttribute('aria-valuemin'));
  const stop = +(await plot.getAttribute('aria-valuemax'));
  near((stop - start) / stop, 0.2, 0.005);
  const height = await page.evaluate(() => Measures.height(level, run.at('A')));
  near(parseFloat(await text('#plotFirst')), height / 1000, 0.001);
  assert(await page.evaluate(() => $('#historyPlot').scrollWidth <= $('#historyPlot').clientWidth + 1));
  const value = await text('#plotFirst');
  await click('#measureList');
  assert.equal(await text('[data-plot=A] small span:last-child'), '높이 ' + value);
  const speed = await text('[data-quantity=A_speed_m_s] span');
  assert.match(speed, /km\/s/);
  await click('[data-quantity=A_speed_m_s]');
  assert.equal(await text('#plotFirst'), speed);
  assert.equal(await page.inputValue('#measureQuantity'), 'A_speed_m_s');
  const metres = await page.evaluate(() => {
    const rows = Measures.csv(run).trim().split('\r\n');
    return +rows.at(-1).split(',')[rows[0].split(',').indexOf('A_y_m')];
  });
  near(metres, height);
}

// Analyze without leaving playback. A graph touch freezes that instant.
// Rows and curves share the clock, including when playback is resumed.
async function liveAnalysis(ctx) {
  const { page, click, text } = ctx;
  const { read, tap, seek } = await controls(ctx, 'lever');
  const initial = await read(), wheel = initial.wheels[0];
  await tap(1.5, 3.57);
  await click('#detail');
  // The wheel is on the uncovered upper part of the drawing.
  if (await page.evaluate(() => matchMedia('(min-width: 671px) and (min-height: 571px)').matches)) {
    const sheet = await page.locator('#details').boundingBox();
    const board = await page.locator('#plate').boundingBox();
    assert(sheet.y >= board.y + board.height - 1);
    await tap(wheel.x, wheel.y);
    assert(await page.isVisible('#partDetails #radius'));
    await tap(1.5, 3.57);
    assert(await page.isVisible('#details #powerValue'));
  }
  await click('#closeDetail');
  // Wait for the board's ResizeObserver to refit the camera before
  // converting world coordinates to a screen tap after changing layouts.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await tap(wheel.x, wheel.y);
  assert(await page.isVisible('#partWeight'));
  await click('#menu');
  await click('#zoomIn');
  const zoom = await page.evaluate(() => Plate.camera.zoom);
  await click('#labPlay');
  await click('#partsBook');
  const tick = () => page.evaluate(() => run.tick);
  const start = await tick();
  await page.waitForFunction((t) => run.tick > t + 20, start);
  assert(await page.evaluate(() => +$('#measurePlot').getAttribute('aria-valuemax') === run.sim.t),
    'the axis must reach the same sample as the live marker');
  assert.equal(await page.inputValue('#measurePart'), 'w1');
  assert.equal(await page.getAttribute('#measureGraph', 'aria-pressed'), 'true');
  await click('#measurePlot');
  assert(await page.evaluate(() => paused && run.tick < run.end));
  const at = await tick();
  await click('#measureList');
  assert.equal(await page.getAttribute('#measureList', 'aria-pressed'), 'true');
  assert(await page.isVisible('#plate') && await page.isVisible('#valueTable'));
  assert(!await page.isVisible('#measurePlot'));
  await click('#measureGraph');
  assert.equal(await tick(), at);
  await click('#measureList');
  await seek(480);
  assert.equal(await text('#tableTime'), 't = 1.0000 s');
  await click('#partsIndex [data-plot=j1]');
  assert.equal(await tick(), 480);
  assert.equal(await page.inputValue('#measureQuantity'), 'j1_tension_N');
  await page.fill('#plotNow', '0.1');
  await page.press('#plotNow', 'Enter');
  assert.equal(await tick(), 48);
  near(parseFloat(await text('#plotFirst')), await page.evaluate(() => run.sim.cords.j1.tension), 0.001);
  await click('#plotMax');
  assert.equal(await tick(), await page.evaluate(() =>
    run.poses.reduce((a, s, i, all) => (s.cords?.j1?.tension ?? -1) > (all[a].cords?.j1?.tension ?? -1) ? i : a, 0)));
  assert(await page.evaluate(() => {
    const rect = $('#plate').getBoundingClientRect();
    const at = Plate.localPoint(run.at('A'));
    const q = new DOMPoint(at.x, at.y).matrixTransform($('#board').getScreenCTM());
    const margin = Plate.ppm * Physics.radius;
    return q.x > rect.left + margin && q.x < rect.right - margin &&
      q.y > rect.top + margin && q.y < rect.bottom - margin;
  }), 'analysis must keep the entire hanging mass visible at peak tension');
  await click('#partsBook');
  near(await page.evaluate(() => Plate.camera.zoom), zoom);
  assert.equal(await text('#probeName'), '실 1');
  await click('#answer');
  near(await page.evaluate(() => Plate.camera.zoom), zoom);
  assert.deepEqual(await read(), initial);
}


// A printed bearing can be powered, measured and adjusted in place.
// The readout must leave the grid controls accessible while editing.
async function printedMotor(ctx) {
  const { page, click, text } = ctx;
  const pen = await pointer(page, ctx.phone);
  await click('#start');
  await click('[data-question="4"]');
  const center = async (selector) => {
    const b = await page.locator(selector).boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  await pen.down(await center('[data-tool=motor]'));
  await pen.move(await center('#diagram'));
  await pen.up();
  assert(await page.isVisible('#motorOff'));
  await click('#choices button:nth-child(3)');
  await click('#submit');
  await click('#skip');
  await page.waitForSelector('#skip.solid');
  assert.equal(await text('#meter'), '2.09 rad/s');
  const initial = await page.locator('#liveHead').boundingBox();
  await click('[data-rig=motors]');
  assert(await page.isVisible('#powerValue'));
  const bounds = await page.evaluate(() => {
    const box = (id) => document.querySelector(id).getBoundingClientRect();
    const head = box('#liveHead'), grid = box('#grid');
    return {
      compact: getComputedStyle(document.querySelector('#bench')).display === 'grid',
      x: head.x,
      clear: !head.width || head.right <= grid.left || head.bottom <= grid.top || head.top >= grid.bottom,
      time: box('#now').height,
    };
  });
  assert(bounds.clear, 'the meter covers the grid button');
  if (bounds.compact) near(bounds.x, initial.x, 1);
  assert(bounds.time < 30, 'keep seconds on the same line as the value');
  await page.fill('#powerValue', '90');
  await page.press('#powerValue', 'Enter');
  assert(await page.isVisible('#submit'));
  assert.equal(await page.inputValue('#powerValue'), '90');
  await click('#submit');
  await click('#skip');
  await page.waitForSelector('#skip.solid');
  assert.equal(await text('#meter'), '1.57 rad/s');
  // A number between two slider stops must reach the simulation unchanged.
  await click('[data-rig=motors]');
  await page.fill('#powerValue', '114.59');
  await page.press('#powerValue', 'Enter');
  await click('#motorReverse');
  assert.equal(await page.inputValue('#powerValue'), '-114.59');
  await click('#motorReverse');
  assert.equal(await page.inputValue('#powerValue'), '114.59');
  await click('#submit');
  await click('#skip');
  await page.waitForSelector('#skip.solid');
  assert.equal(await text('#meter'), '2.00 rad/s');
}

// Interrupt real pointer sequences. A cancelled edit must not branch the
// drawing history, including when a second finger takes over to zoom.
async function interruptedEdit(ctx) {
  const { page, click, phone } = ctx;
  const { pen, screen, drag, read, tap } = await controls(ctx, 'blank');
  const y = 3.57, rod = '[data-build=rod]', empty = await read();
  const drop = await screen([1, y]);
  await pen.down(await screen(rod));
  await pen.move(drop);
  await page.keyboard.press('Escape');
  await pen.up();
  assert.deepEqual(await read(), empty);
  assert.equal(await page.isEnabled('#undo'), false);
  await drag(rod, [1, y]);
  await drag('[data-build=pin]', [0, y]);
  const anchored = await read();
  await click('#undo');
  await click('#toolbox');
  await click('[data-tool=sand]');
  await pen.down(drop);
  await pen.move(await screen([2, y + 1]));
  assert.equal(await page.evaluate(() => run.world.sand.length), 1);
  if (phone) {
    const zoom = () => page.evaluate(() => Plate.camera.zoom);
    const initial = await zoom();
    const left = await screen([2, y + 1]), right = await screen([4, y]);
    await pen.touch('touchStart', [left, right]);
    await pen.touch('touchMove', [left, await screen([5, y])]);
    assert(await zoom() > initial, 'two fingers take over without leaving ink');
    await pen.touch('touchMove', [left, right]);
    await pen.touch('touchEnd');
    near(await zoom(), initial);
  } else {
    await page.keyboard.press('Escape');
    await pen.up();
  }
  assert.equal(await page.evaluate(() => run.world.sand.length), 0);
  await click('#redo');
  assert.deepEqual(await read(), anchored);
  const [x0, y0] = await screen([1.5, y]);
  await pen.down([x0, y0]);
  await pen.move([x0, y0 + (phone ? 5 : 2)]);
  await pen.up();
  assert.deepEqual(await read(), anchored, 'finger drift must not rotate an arm');
  assert.equal(await page.innerText('#selectionName'), '막대');
  assert(await page.isVisible('#selectionName'));
  await drag('[data-build=ball]', [3, y]);
  await drag([1.5, y], [0, y + 1.5]);
  const vertical = await read();
  near(vertical.bars[0].x2, 0);
  near(vertical.balls[0].y, y + 3);
  await click('#undo');
  await tap(1.5, y);
  await tap(3, y);
  assert.equal(await page.evaluate(() => Lab.selected), 'A', 'tap the weight under an end grip');
  await tap(1.5, y);
  await drag([3, y], [4, y]);
  const longer = await read();
  near(longer.bars[0].x2, 4);
  near(longer.balls[0].x, 4);
  await drag('[data-build=motor]', [0, y]);
  const [ax, ay] = await screen([0, y]), [bx, by] = await screen([1, y + 1]);
  const base = await page.evaluate(() => 16 * Plate.ppm / Plate.scale + 8);
  await pen.down([ax, ay + base]);
  await pen.move([bx, by + base]);
  await pen.up();
  const moved = await read();
  near(moved.bars[0].x1, longer.bars[0].x1 + 1);
  near(moved.bars[0].y1, y + 1);
  near(moved.balls[0].x, 5);
  near(moved.bars[0].pivot, longer.bars[0].pivot);
  assert.equal(moved.motors[0].target, moved.bars[0].id);
}

async function eraseAndFocus(ctx) {
  const { page, click, phone } = ctx;
  const { pen, screen, tap, drag, read } = await controls(ctx, 'blank');
  const y = 3.57, ball = [1, y], fan = [5, y];
  await drag('[data-build=ball]', ball);
  await click('#partMore');
  const mass = await page.isVisible('#detailMass') ? '#detailMass' : '#bodyMass';
  await page.fill(mass, '9');
  await page.keyboard.press('Escape');
  assert.equal((await read()).balls[0].m, 1);
  assert(await page.isVisible('#partDetails'));
  await page.keyboard.press('Escape');
  assert(!await page.isVisible('#partDetails'));
  await click('#partMore');
  await page.fill(mass, '3');
  await tap(...ball);
  assert.equal((await read()).balls[0].m, 3);
  if (await page.isVisible('#closePart')) await click('#closePart');
  const tool = async (name) => {
    await click('#toolbox');
    await click('[data-tool=' + name + ']');
  };
  await tool('fan');
  if (!phone) {
    await page.mouse.click(...await screen(ball), { button: 'right' });
    assert.equal((await read()).balls.length, 1, 'right click cancels placement');
    await tool('fan');
  }
  await tap(...fan);
  await page.fill('#powerValue', '12.34');
  await page.press('#powerValue', 'Enter');
  assert.equal(await page.evaluate(() => run.world.fans[0].power), 12.34);
  // Open the drawer without deselecting the fan first.
  const contents = () => page.evaluate(() => [level.balls.length, run.world.fans.length, run.undo.length]);
  const before = await contents();
  assert.deepEqual(before.slice(0, 2), [1, 1]);
  await tool('erase');
  const sweep = async () => {
    await pen.down(await screen(ball));
    await pen.move(await screen(fan));
    assert.deepEqual((await contents()).slice(0, 2), [0, 0]);
  };
  await sweep();
  await page.keyboard.press('Escape');
  await pen.up();
  assert.deepEqual(await contents(), before);
  await sweep();
  await pen.up();
  assert.deepEqual(await contents(), [0, 0, before[2] + 1]);
  await click('#undo');
  assert.deepEqual(await contents(), before);
  await tap(...fan);
  await page.keyboard.press('Space');
  assert(await page.isVisible('#transport'), 'play instead of activating the last undo button');
}

async function routeHistory(ctx) {
  const { page, click } = ctx;
  const { build, tap, drag, read } = await controls(ctx, 'blank');
  const y = 3.57, pulley = [4, y + 3];
  await drag('[data-build=rod]', [1, y]);
  await drag('[data-build=pulley]', pulley);
  const before = await read();
  const path = () => page.evaluate(() => [Lab.start?.rod ?? null, ...Lab.route.map((w) => w.id)]);
  await build('rope');
  await tap(...pulley);
  await tap(3, y);
  assert.deepEqual(await path(), [1, 'w1']);
  await click('#partBack');
  assert.deepEqual(await path(), [null, 'w1'], 'the first endpoint was chosen after the wheel');
  await click('#redo');
  assert.deepEqual(await path(), [1, 'w1']);
  await page.keyboard.press('Escape');
  await build('rope');
  await drag(pulley, [3, y]);
  assert.deepEqual(await path(), [1, 'w1']);
  await page.keyboard.press('Backspace');
  assert.deepEqual(await path(), [null, 'w1'], 'preserve the order within a single sweep');
  await page.keyboard.press('Escape');
  await drag('[data-build=rope]', [3, y]);
  await tap(...pulley);
  await page.keyboard.press('Control+z');
  assert.deepEqual(await path(), [1]);
  assert.deepEqual((await read()).wheels, before.wheels);
  await click('#undo');
  assert.deepEqual(await path(), [null]);
  await page.keyboard.press('Control+Shift+z');
  await click('#redo');
  assert.deepEqual(await path(), [1, 'w1']);
  await tap(6, y);
  assert.deepEqual((await read()).links[0].via, [{ id: 'w1' }]);
  await click('#undo');
  assert.deepEqual(await read(), before, 'a completed thread is one edit');
}

async function directManipulation(ctx) {
  const { page, click } = ctx;
  const { drag, read, seek, screen, pen } = await controls(ctx);
  const before = await read();
  const camera = await screen([-6, 4]);
  const gap = await page.evaluate(() =>
    $('#launchArrow text').getBoundingClientRect().left - $('#tags .labTag').getBoundingClientRect().right);
  assert(gap > 0, 'the mass must not obscure the first digit of the launch speed');
  await drag([-4.62, 4], [-6, 5.93]);
  const ball = (await read()).balls[0];
  near(ball.angle, 90);
  assert(ball.v > before.balls[0].v);
  near(ball.x, -6);
  near(ball.y, 4);
  assert.deepEqual(await screen([-6, 4]), camera);
  await click('#undo');
  assert.deepEqual(await read(), before);
  await click('#labPlay');
  await click('#pause');
  await seek(240);
  await page.focus('#liveHead');
  await page.keyboard.press('Space');
  assert(await page.isVisible('#measurePlot'));
  await page.fill('#plotNow', '0.2');
  await page.keyboard.press('Escape');
  const tick = () => page.evaluate(() => run.tick);
  assert.equal(await tick(), 240);
  assert.equal(await page.inputValue('#plotNow'), '0.5000');
  const box = await page.locator('#measurePlot').boundingBox();
  const pos = (ratio) => [box.x + box.width * ratio, box.y + box.height / 2];
  await pen.down(pos(0.7));
  await pen.move(pos(0.4));
  await pen.up();
  const picked = await tick();
  assert(picked > 0 && picked < 240);
  await page.keyboard.press('ArrowRight');
  assert.equal(await tick(), picked + 1);
  await page.keyboard.press('Escape');
  assert(!await page.isVisible('#historyPlot'));
  await click('#answer');
  assert.deepEqual(await read(), before);
}

module.exports = { firstRig, interruptedEdit, eraseAndFocus, routeHistory, directManipulation, printedMotor, objectSettings, liveAnalysis, sandAnalysis, flightAnalysis, printedAssembly, placeInEitherOrder, paperAssembly, leverExample, workbenchFlow, assemble, routeAndMount, movingPulley, pendulum, copyPulley, balance,
  precisePlacement, suspension, crankDrive, coupledLab, combineSheets, comparison, compareRuns, rollingLift };
