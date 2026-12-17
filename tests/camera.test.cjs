const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const code = (name) => readFileSync(join(__dirname, '..', 'src', name + '.js'), 'utf8');
const Camera = Function(code('objects') + '\n' + code('camera') + '\nreturn Camera')();
function camera(x = 0) {
  const c = new Camera({ viewBox: { baseVal: { x, width: 920 - 2 * x } } });
  c.paint = () => {};
  return c;
}
test('a portrait close-up keeps the selected weight inside the narrower view', () => {
  const c = camera(188);
  c.centerAt(460, 192, 2.05);
  for (const x of [270, 660, 460, 280]) {
    c.follow(270, 660, 60, x, 210, 20, true);
    const point = c.x + x * c.zoom;
    assert(point > 188 + 20 * c.zoom && point < 732 - 20 * c.zoom);
  }
});
const scale = 790 / 22;
test('a tall lab drawing holds both counterweights during playback and after a distant seek', () => {
  const c = camera();
  Object.assign(c.svg, { clientWidth: 362, clientHeight: 540 });
  c.centerAt(460, 192, 2);
  c.atHome = true;
  const start = [c.x, c.y, c.zoom];
  const track = (x, y) => c.follow(284, 636, y, x, y, 17, true);
  for (const x of [284, 636]) {
    for (const y of [192, 302, 25, 435]) {
      track(x, y);
      assert.deepEqual([c.x, c.y, c.zoom], start);
    }
    track(9000, -3500);
    assert.deepEqual([c.x + c.zoom * 9000, c.y - c.zoom * 3500], [460, 192]);
    track(x, 230);
    assert.deepEqual([c.x, c.y, c.zoom], start);
  }
});
const R = scale * 0.43;
function frame(c, x, y, track = true) {
  const u = 84 + scale * (6 + x),
    v = 322 - R - scale * y;
  c.follow(Math.min(84, u), Math.max(84, u), v, u, v, R, track);
  return { x: c.x + u * c.zoom, y: c.y + v * c.zoom, r: R * c.zoom };
}
test('normal flight holds the original diagram and rewinding a long flight restores it', () => {
  const c = camera();
  frame(c, 8, 0);
  assert.deepEqual([c.x, c.y, c.zoom], [0, 0, 1]);
  frame(c, -450, 81);
  assert.equal(c.zoom, 0.72);
  frame(c, -6, 4);
  assert.deepEqual([c.x, c.y, c.zoom], [0, 0, 1]);
});
test('flight camera keeps the marble inside the page and clear of the high-altitude ruler', () => {
  for (const vx of [-100, -10, 0, 10, 35, 100]) {
    const c = camera();
    for (let i = 0; i < 1441; i++) {
      const t = i / 120,
        h = 4 + t * (60 - 5 * t),
        p = frame(c, -6 + t * vx, h);
      assert(p.x > p.r && p.x + p.r < 920 && p.y > p.r && p.y + p.r < 384);
      if (h > 23) assert(p.x + p.r < 600);
    }
  }
});
test('a close-up stays put when panning but follows a distant time jump at the chosen zoom', () => {
  const c = camera();
  c.centerAt(84, 198, 2.05);
  const hold = [c.x, c.y, c.zoom];
  frame(c, 390, 4, false);
  assert.deepEqual([c.x, c.y, c.zoom], hold);
  for (const x of [390, -378, 823, -1500, 2]) {
    const p = frame(c, x, 4);
    assert(Math.abs(p.x - 460) < 1e-8);
    assert.equal(c.zoom, 2.05);
  }
});

test('a top-down drawing passes the lower margin without a hard cut and returns exactly on rewind', () => {
  const c = camera();
  c.plan = true;
  const at = (y) => {
    c.follow(399, 502, 149, 482, y, 21, true);
    return [c.x, c.y, c.zoom];
  };
  let old = at(198);
  for (let y = 199; y < 760; y++) {
    const value = at(y);
    assert(c.auto);
    assert(Math.abs(value[1] - old[1]) < 3);
    old = value;
    assert(value[1] + y * value[2] < 368);
  }
  assert.deepEqual(at(198), [0, 0, 1]);
});
test('a manual close-up uses a stable reference on repeated seeks', () => {
  const c = camera();
  c.centerAt(84, 198, 2.05);
  frame(c, 0, 3);
  const shot = [c.x, c.y, c.zoom];
  frame(c, 56, 18);
  frame(c, 0, 3);
  assert.deepEqual([c.x, c.y, c.zoom], shot);
});

test('recentring around Earth and Moon keeps SVG positions and nearby objects distinct', () => {
  const fade = { hidden: true };
  const CameraClass = Function('$', code('objects') + '\n' + code('camera') + '\nreturn Camera')(() => fade);
  const cam = new CameraClass({
    getScreenCTM: () => ({ a: 1, d: 1, e: 0, f: 0 }),
    getBoundingClientRect: () => ({ left: 0, right: 920, top: 0, bottom: 384 }),
  });
  const unit = 790 / 22;
  cam.tileSize = 2048 * unit;
  cam.plan = true;
  let transform;
  cam.attach({ setAttribute: (k, value) => { transform = value; } }, true);
  for (const [x, y] of [[0, -12742002], [281261195.2, 257388341.35], [-1e9, 1e9], [0, 4]]) {
    const a = 84 + unit * (6 + x), b = 322 - unit * y;
    for (const z of [0.25, 1, 2.5, 6]) {
      cam.centerAt(a, b, z);
      const [tx, ty] = transform.split('(')[1].split(')')[0].split(' ').map(Number);
      const u = Math.fround(a - cam.ox), v = Math.fround(b - cam.oy);
      assert(Math.abs(Math.fround(tx) + u * z - 460) < 0.05);
      assert(Math.abs(Math.fround(ty) + v * z - 192) < 0.05);
      assert(Math.fround(u + 0.01 * unit) > u);
      const bounds = cam.localBounds;
      assert(bounds.left < u && u < bounds.right && bounds.top < v && v < bounds.bottom);
    }
  }
  cam.fit();
  assert.equal(cam.ox, 0);
  assert.equal(cam.oy, 0);
});
