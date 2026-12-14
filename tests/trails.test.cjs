const test = require('node:test');
const assert = require('node:assert/strict');
const { Physics, Experiment, Assembly, Printing, questions } = require('./test-env.cjs');
const close = (x, y, e = 1e-5) => assert(Math.abs(x - y) < e, x + ' ≠ ' + y);
test('both centers at a collision are captured before restitution, with no rolled-forward partner', () => {
  const level = questions.find((q) => q.no === 2);
  const r = new Experiment(level);
  r.start();
  r.seek(700);
  const t = r.impacts[0],
    pivot = r.poses[t - 1].pathCount;
  const [xa, ya, xb, yb] = r.path[pivot];
  close(xa, 5.5);
  close(xb, 6.36);
  close(ya, yb);
  close(xb - xa, 2 * Physics.radius);
  assert.deepEqual(r.sim.departures, { A: pivot, B: pivot });
  const trace = structuredClone(r.trace);
  r.seek(t - 1);
  assert.equal(r.trace.length, pivot);
  assert.equal(r.sim.departures, undefined);
  r.seek(700);
  assert.deepEqual(r.trace, trace);
});
test('a heavy third ball cannot leave a spur on a bystander’s track', () => {
  const a = Assembly.ball;
  const level = Assembly.paper({
    h: 0,
    g: 0,
    plan: true,
    flat: true,
    balls: [a('A', -5, 2, 1, 32), a('B', 2, 4, 1, 35), a('C', 5, 4.34, 3, 0)],
  });
  const r = new Experiment(level);
  r.start();
  r.seek(140);
  assert(r.impacts.length === 1);
  assert.deepEqual(Object.keys(r.sim.departures), ['B', 'C']);
  let last = -5;
  for (const [x, y] of r.trace) {
    assert(x >= last - 1e-6);
    close(y, 2);
    last = x;
  }
  const [, , bx, by, cx, cy] = r.path[r.poses[r.impacts[0] - 1].pathCount];
  close(Math.hypot(bx - cx, by - cy), 0.86, 5e-5);
});
test('an off-frame impulse is a vertex, even before the next 60 Hz sample', () => {
  const l = Assembly.paper({ h: 0, plan: true, g: 0, balls: [Assembly.ball('A', 0, 0, 1, 10)] });
  const r = new Experiment(l);
  r.start();
  r.seek(19);
  r.addKick(0, 6);
  r.seek(40);
  assert(r.trace.some(([x, y]) => Math.abs(x - (19 * 10) / 480) < 1e-8 && !y));
});
test('printing uses the lit hemisphere and clips contact shadows at the ledge', () => {
  const dots = (x, y) => Printing.ink(x, y);
  assert(dots(-0.3, -0.5) < dots(0.3, 0.5));
  assert(dots(0, 0) < dots(0.5, 0.5));
  const shadow = (x, y) =>
    Printing.shadows(
      { h: 5 },
      { lines: [] },
      [{ x, y }],
      null,
      (x) => 40 * x,
      (y) => -40 * y,
      40,
    );
  assert(shadow(-3, 5).length > 0);
  assert(!shadow(-3, 10));
  assert(!shadow(3, 5));
  assert(shadow(3, 0).length > 0);
  assert(!shadow(3, 0).includes('NaN'));
  const atEdge = shadow(-0.05, 5);
  const vertices = [...atEdge.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)];
  assert(vertices.length > 10);
  for (const [, x, y] of vertices) {
    assert(+x <= 0);
    close(+y, -40 * (5 - Physics.radius), 4);
  }
});

test('light is caught by a moving rod and follows a retracting spring head', () => {
  const sheet = Assembly.paper({ h: 0 });
  const id = (x) => x;
  const shadow = (world, pts, state) => Printing.shadows(sheet, world, pts, state, id, id, 1);
  const ball = { id: 'A', x: 0, y: 2 };
  const spring = { x: 0, y: -0.43, angle: 90, length: 2 };
  function ys(path) {
    return [...path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(([, x, y]) => +y);
  }
  for (const compression of [0, 0.4, 0.67]) {
    const y = 2 - compression;
    const face = ys(shadow({ springs: [spring] }, [{ ...ball, y }], { compression: [compression] }));
    assert(face.length > 30);
    for (const value of face) close(value, y - 0.43, 0.09);
  }
  const lines = [{ id: 1, x1: 6, y1: 0.5, x2: 9, y2: 0.5, kind: 'rod' }];
  const rotors = { 1: { x: 0, y: 1.5, turn: 0 } };
  const caught = ys(shadow({ lines }, [ball], { rotors }));
  assert(caught.length > 20);
  for (const y of caught) close(y, 1.5 + Physics.rubberRadius, 0.09);
  const away = ys(shadow({ lines }, [ball], {}));
  assert(away.length > 10);
  for (const y of away) close(y, -0.43, 0.02);
});

test('a rigid link receives light at its current endpoints, not the printed ones', () => {
  const l = Assembly.paper({
    h: 0,
    balls: [Assembly.ball('A', 0, 2), Assembly.ball('B', 8, 5), Assembly.ball('C', 12, 5)],
    links: [{ kind: 'rod', a: 'B', b: 'C', id: 'j1' }],
  });
  const pts = [l.balls[0], { id: 'B', x: -2, y: 1.5 }, { id: 'C', x: 2, y: 1.5 }];
  const art = Printing.shadows(
    l,
    {},
    pts,
    null,
    (x) => x,
    (y) => y,
    1,
  );
  const first = art.split('Z')[0];
  const vertices = [...first.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)];
  assert(vertices.length > 20);
  for (const [, x, y] of vertices) close(+y, 1.56, 0.09);
});

test('the printed silhouette and hit box have the same radius at every drawing scale', () => {
  for (const radius of [9.2, 10, 17, 20, 42]) {
    const svg = Printing.sphere(radius, Math.floor(radius * 0.58));
    assert(!svg.includes('transform='));
    assert.equal(Number(/circle r="([0-9.]+)"/.exec(svg)[1]), radius);
    const pts = [...svg.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)];
    assert(pts.length > 300);
    for (const [, x, y] of pts) assert(Math.hypot(+x, +y) < radius);
  }
});
