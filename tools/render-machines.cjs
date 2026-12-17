// Film the game's own editable examples. A second copy of the game provides
// the motor-off measurement. Only the framing and the ink are added here.
const fs = require('node:fs');
const { join, resolve } = require('node:path');
const assert = require('node:assert/strict');
const { video } = require('./video.cjs');

const fps = 30;
const lab = '연결 실험실';
const shots = [
  [lab, 84, '모터를 켠 실험과 끈 실험', '3초 뒤 추 AC의 두 위치는 얼마나 떨어질까?'],
  ['현가 진자', 84, '막대 양끝에 추를 단다.', '용수철이 늘어나면 당기는 힘도 커진다.'],
  ['3단 이중진자', 96, '진자를 더 달아 보자.', '추 두 개만 서로 다른 박자로 밀어 준다.'],
  ['기어와 크랭크', 96, '작은 쪽은 얼마나 빠를까?', '큰 기어의 이는 24개, 작은 기어의 이는 15개다.'],
  ['다섯 도르래', 96, '실은 한 가닥이면 된다.', '아래쪽 두 도르래는 추와 함께 움직인다.'],
  [lab, 114, '따로 놓고 돌리면?', '장치들을 잇는 용수철 여섯 개를 뺐다.'],
  [lab, 165, '다시 연결하면?', '모터 전원만 바꿔 같은 추의 위치를 비교한다.'],
];
const query = (frame, name) => frame.evaluate((selector) => {
  const el = document.querySelector(selector);
  if (!el || el.disabled) throw Error('Unavailable control ' + selector);
  el.click();
}, name);

async function load(frame, scene, motorOff) {
  if (await frame.evaluate(() => !!run.sim)) await query(frame, '#answer');
  const name = shots[scene][0];
  await query(frame, '#labShelf');
  await query(frame, '[data-example="' + name + '"]');
  async function select(id) {
    await query(frame, '#partsBook');
    await query(frame, '[data-pick="' + id + '"]');
  }
  if (scene === 5) {
    const links = await frame.evaluate(() => level.links.slice(-6));
    for (const link of links) {
      assert.equal(link.kind, 'spring');
      await select(link.id);
      await query(frame, '#partRemove');
    }
  }
  if (motorOff) {
    await select(await frame.evaluate(() => run.world.motors[0].id));
    await query(frame, '#toggle');
  }
  if (scene === 4) await select('j4');
  if (name === lab) {
    const rig = await frame.evaluate(() => [level.links.length, run.world.motors[0].enabled]);
    assert.deepEqual(rig, [scene === 5 ? 48 : 54, !motorOff]);
  }
  await frame.evaluate(() => {
    document.querySelector('#labPlay').click();
    document.querySelector('#pause').click();
    if (!run.sim || !paused) throw Error('Could not start the experiment');
  });
}

async function sample(frame, tick, comparison) {
  return frame.evaluate(async ([n, other]) => {
    const track = document.querySelector('#seek');
    track.value = n;
    track.dispatchEvent(new Event('input', { bubbles: true }));
    while (document.querySelector('#transport').hasAttribute('aria-busy'))
      await new Promise((done) => setTimeout(done, 5));
    if (run.tick !== n) throw Error('Time mismatch at tick ' + n);
    const s = run.sim;
    const values = { t: s.t };
    const screen = (p) => {
      const q = Plate.localPoint(p);
      const r = new DOMPoint(q.x, q.y).matrixTransform(document.querySelector('#board').getScreenCTM());
      return [r.x, r.y];
    };
    if (s.gears?.g1) {
      values.speeds = [s.gears.g1, s.gears.g2].map((g) => g.speed * 180 / Math.PI);
      const ac = run.at('AC');
      if (ac) {
        values.at = [ac.x, Measures.height(level, ac)];
        values.pin = screen(ac);
        const ab = run.at('AB');
        values.weight = { x: ac.x, y: ac.y };
        values.elbow = { x: ab.x, y: ab.y };
        values.motor = screen(level.gears[0]);
        // Both sets of points must use the visible camera. The other
        // simulation can have a different view when its pendulums swing.
        if (other) values.overlay = { pin: screen(other.weight), parent: screen(other.elbow) };
      }
    }
    if (level.balls.length === 2)
      values.forces = [0, 3].map((i) => Measures.axial(run, s, level.links[i]).force);
    if (level.balls.length === 12) {
      values.loads = level.balls.filter((p) => p.driveForce).map((p) => Mechanics.amplitude(p.driveForce, s.t));
      values.b = screen(run.at('B'));
      values.l = screen(run.at('L'));
    }
    if (s.cords?.j4) values.tension = s.cords.j4.tension;
    return values;
  }, [tick, comparison]);
}

function annotate({ scene, shot, count, data: d, ref, end }) {
  const put = (id, value) => { document.getElementById(id).innerHTML = value; };
  put('title', shot[2]);
  put('sub', shot[3]);
  put('name', shot[0]);
  put('time', 't = ' + d.t.toFixed(2) + ' s');
  put('progress', Array.from({ length: count }, (_, n) =>
    '<i class="' + (n < scene ? 'done' : n === scene ? 'on' : '') + '"></i>').join(''));
  const marker = ([x, y], label, ink, radius, dx = -30) =>
    `<g fill="var(--${ink})" transform="translate(${x} ${y})">
      <circle r="${radius}" stroke="white" stroke-width="5" fill="none"/>
      <circle r="${radius}" stroke="currentColor" style="color:var(--${ink})" stroke-width="2.5" fill="none"/>
      ${label ? `<text x="${dx}" y="-14" text-anchor="middle">${label}</text>` : ''}
    </g>`;
  const number = (x, digits = 1) => {
    if (!Number.isFinite(x)) throw Error('Invalid reading');
    return Number(x.toFixed(digits)).toFixed(digits).replace(/^-/, '−');
  };
  let ink = '', meter = '', note = '';
  if (scene === 0) {
    ink = marker(d.motor, '모터', 'red', 13, -53) + marker(d.pin, 'AC', 'blue', 11);
    meter = '<span>① 0 m</span><span>② 0.25 m</span><span>③ 2.5 m</span>';
    note = '오른쪽 아래, 파란 동그라미를 봐.';
  } else if (scene === 1) {
    meter = '<span>왼쪽 ' + number(d.forces[0]) + ' N</span><span>오른쪽 ' + number(d.forces[1]) + ' N</span>';
    note = '가운데 두 감쇠기는 흔들림을 줄인다.';
  } else if (scene === 2) {
    ink = marker(d.b, 'B', 'red', 11, -19) + marker(d.l, 'L', 'blue', 11, 19);
    meter = '<span>추 B　' + number(d.loads[0], 2) + ' N</span><span>추 L　' + number(d.loads[1], 2) + ' N</span>';
    note = '맨 위는 가로로, 맨 아래는 세로로.';
  } else if (scene === 3) {
    meter = '<span>큰 기어　' + number(d.speeds[0], 0) + '°/s</span><span>작은 기어　' + number(d.speeds[1], 0) + '°/s</span>';
    note = '반대 방향으로 1.6배!';
  } else if (scene === 4) {
    meter = '<span>고정 3개　움직 2개</span><b>장력　' + (d.tension == null ? '—' : number(d.tension)) + ' N</b>';
    note = '빨간 선을 따라가 봐.';
  } else {
    const gap = Math.hypot(d.at[0] - ref.at[0], d.at[1] - ref.at[1]);
    ink = marker(d.motor, '모터', 'red', 13, -53);
    const ghost = d.overlay;
    if (scene === 6) ink += `<g fill="var(--blue)" opacity=".6">
      <line x1="${ghost.parent[0]}" y1="${ghost.parent[1]}" x2="${ghost.pin[0]}" y2="${ghost.pin[1]}" stroke="var(--blue)" stroke-width="1.8" stroke-dasharray="4 3"/>
      <circle cx="${ghost.parent[0]}" cy="${ghost.parent[1]}" r="4"/>
      <circle cx="${ghost.pin[0]}" cy="${ghost.pin[1]}" r="5"/>
    </g>`;
    if (end && gap > 0.01) ink += `<line x1="${d.pin[0]}" y1="${d.pin[1]}" x2="${ghost.pin[0]}" y2="${ghost.pin[1]}" stroke="#191919" stroke-width="2" stroke-dasharray="4 2"/>`;
    ink += marker(ghost.pin, '', 'blue', 14) + marker(d.pin, '', 'red', 9);
    meter = '<b>○ 켬</b><em>○ 끔</em><span>위치 차이　' + number(gap, 2) + ' m</span>';
    note = scene === 5 ? '두 경우에 추 AC는 같은 길을 간다.' :
      end ? '③　용수철을 따라 힘이 전달됐다!' : '두 동그라미를 봐.';
  }
  put('meter', meter);
  put('answer', note);
  put('notes', ink);
  for (const id of ['title', 'sub', 'meter', 'answer']) {
    const el = document.getElementById(id);
    if (el.scrollWidth > el.clientWidth + 1 || el.clientHeight > 65) throw Error('Overflow in ' + id);
  }
}

async function render(dir, stills) {
  const root = 'https://psik-film.invalid/';
  const files = {
    '': [join(__dirname, 'machines.html'), 'text/html;charset=utf-8'],
    'fonts.css': [join(__dirname, '../assets/fonts.css'), 'text/css'],
    game: [join(__dirname, '../dist/index.html'), 'text/html;charset=utf-8'],
  };
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN });
  try {
    const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    let error;
    page.on('pageerror', (e) => { error = e; });
    await page.route('**/*', (route) => {
      const path = route.request().url().slice(root.length);
      if (!Object.hasOwn(files, path)) return route.abort();
      const [file, contentType] = files[path];
      return route.fulfill({ path: file, contentType });
    });
    await page.goto(root);
    const frames = [];
    for (const id of ['main', 'other']) {
      const frame = await (await page.$('#' + id)).contentFrame();
      await frame.addStyleTag({ content: `
        body #workbench.lab #plate { position: fixed !important; inset: 0 !important; z-index: 200;
          width: 100vw !important; height: 100vh !important; max-height: none !important; background: white; }
        #plate > :not(#diagram) { display: none !important; }` });
      await query(frame, '#practice');
      frames.push(frame);
    }
    let scene = -1, start = 0;
    const rows = ['time_s,on_x_m,on_y_m,off_x_m,off_y_m,gap_m,bridges'];
    async function capture(i) {
      if (scene < 0 || i >= start + shots[scene][1]) {
        if (scene >= 0) start += shots[scene][1];
        scene++;
        await load(frames[0], scene, false);
        if (scene >= 5) await load(frames[1], scene, true);
        console.log(scene + 1, shots[scene][0]);
      }
      const frame = Math.min(i - start, scene >= 5 ? 3 * fps : Infinity);
      const tick = frame * 480 / fps;
      const ref = scene >= 5 ? await sample(frames[1], tick) : null;
      const data = await sample(frames[0], tick, ref);
      assert(Math.abs(data.t * fps - frame) < 1e-6);
      const end = frame === 3 * fps;
      if (ref) {
        assert.equal(data.t, ref.t);
        for (const { pin: [x, y] } of [data, data.overlay])
          assert(x >= 14 && x <= 494 && y >= 14 && y <= 476, 'Off screen at ' + data.t + 's: ' + [x, y]);
        if (scene === 5)
          assert(Math.hypot(...data.pin.map((x, k) => x - data.overlay.pin[k])) < 0.001);
        const gap = Math.hypot(data.at[0] - ref.at[0], data.at[1] - ref.at[1]);
        if (scene === 5) assert(gap < 1e-5);
        if (end && scene === 6) assert(Math.round(gap * 10) === 25);
        if (i - start <= 3 * fps) rows.push([data.t, ...data.at, ...ref.at, gap, scene === 5 ? 0 : 6].join(','));
      }
      await page.evaluate(annotate, { scene, shot: shots[scene], count: shots.length, data, ref, end });
      await page.evaluate(() => document.fonts.ready);
      if (error) throw error;
      const png = await page.screenshot({ animations: 'disabled' });
      if (i - start === poster(scene)) fs.writeFileSync(join(dir, 'scene-' + (scene + 1) + '.png'), png);
      return png;
    }
    const poster = (index) => index >= 5 ? 3 * fps : Math.floor(shots[index][1] / 2);
    fs.mkdirSync(dir, { recursive: true });
    const total = shots.reduce((n, shot) => n + shot[1], 0);
    const examples = await frames[0].evaluate(() => practiceExamples()
      .filter((s) => s.slug).map(({ slug, name }) => ({ slug, name })));
    if (stills) {
      let offset = 0;
      for (const [index, shot] of shots.entries()) {
        await capture(offset + poster(index));
        offset += shot[1];
      }
    } else {
      await video(join(dir, 'machines.mp4'), fps, total, capture);
      fs.writeFileSync(join(dir, 'positions.csv'), rows.join('\n') + '\n');
    }
    return { examples, count: shots.length, seconds: stills ? 0 : total / fps };
  } finally {
    await browser.close();
  }
}

module.exports = { render };

async function main([target, ...args]) {
  if (!target || target.startsWith('--')) {
    console.log('node tools/render-machines.cjs OUT [--stills]');
    if (target !== '--help') process.exitCode = 1;
    return;
  }
  if (fs.existsSync(target) && fs.readdirSync(target).length)
    throw new Error('출력 폴더가 비어 있지 않습니다. 새 폴더를 지정하세요.');
  await render(resolve(target), args.includes('--stills'));
}
if (require.main === module) main(process.argv.slice(2)).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
