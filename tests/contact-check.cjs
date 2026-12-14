// Run directly with node tests/contact-check.cjs. Distances come from public poses,
// not the engine's contact manifolds. Positive depth means geometric overlap.
const { Physics } = require('./test-env.cjs');
// Allow four default Planck linear slops even if the game tightens its solver settings.
const R = 0.43,
  pad = 0.14,
  slop = 0.02;
if (Math.abs(Physics.radius - R) > 1e-8 || !Number.isFinite(Physics.radius))
  throw Error('This check requires the finite-radius engine (Physics.radius = 0.43 m).');
const line = (x1, y1, x2, y2, e = 0.8) => ({ x1, y1, x2, y2, e });
const spring = (angle) => ({ x: 6.9, y: -R, length: 2, angle, k: 400 });
const cases = [
  // At 480 Hz the free step would travel 1.396 m across a 1.14 m collision envelope.
  ['fast pad', { v: 670 }, { lines: [line(-1, 4.6, -1, 6.3)] }, 0.3],
  ['glancing end', {}, { lines: [line(3.424, 4.647, 3.424, 7)] }, 1.5],
  ['reversed end', {}, { lines: [line(3.424, 7, 3.424, 4.647)] }, 1.5],
  ['underside', { v: 6, n: 2 }, { lines: [line(7, 3.8, 12, 3.8)] }, 3.4],
  ['top corner shallow', {}, { lines: [line(1.16, 3, 1.16, 6, 1)] }, 1.15],
  ['top corner steep', {}, { lines: [line(1.45, 3, 1.45, 6, 1)] }, 1.25],
  ['spring', {}, { springs: [spring(90)] }, 2.6],
  ['tilted spring', {}, { springs: [spring(108)] }, 2.6],
  [
    'squeeze',
    {},
    { lines: [line(-4.8, 6.7, -0.8, 5.2, 0.2)], fans: [{ x: -6.9, y: 5, angle: 0, power: 22 }] },
    1.8,
  ],
];

function segmentDistance(x, y, { x1, y1, x2, y2 }) {
  const dx = x2 - x1,
    dy = y2 - y1;
  const u = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x1 - u * dx, y - y1 - u * dy);
}
function inspect([name, level, additions, until]) {
  const world = {
    lines: [],
    springs: [],
    fans: [],
    paint: [],
    pads: [],
    magnets: [],
    sand: [],
    ...additions,
  };
  const sim = Physics.create({ h: 5, v: 8, m: 1, kind: 'range', n: 1, span: 24, ...level }, world);
  const errors = [],
    worst = {};
  let clearedLip = false,
    corner = Infinity,
    rightmost = -Infinity;
  const pose = () => [sim.x, sim.y, sim.t, sim.compression[0] ?? 0];
  function check(x, y, t, compression) {
    const record = (key, depth) => {
      if (!Number.isFinite(depth)) throw Error('Non-finite geometry at t=' + t);
      if (!worst[key] || depth > worst[key].depth) worst[key] = { depth, x, y, t };
    };
    // Signed distance to the solid step, including the rounded contact at P.
    const dx = Math.max(-8 - x, x),
      dy = y - 4.57;
    const step = Math.hypot(Math.max(0, dx), Math.max(0, dy)) + Math.min(0, Math.max(dx, dy));
    record('table', R - step);
    record('floor', -y);
    for (const l of world.lines) record('rubber', R + pad - segmentDistance(x, y, l));
    for (const s of world.springs) {
      const a = (s.angle * Math.PI) / 180,
        c = Math.cos(a),
        sn = Math.sin(a);
      const axial = (x - s.x) * c + (y - s.y) * sn,
        tip = s.length - compression;
      const tangent = Math.abs((y - s.y) * c - (x - s.x) * sn);
      const depth = (low, high, halfWidth) =>
        R - Math.hypot(Math.max(0, low - axial, axial - high), Math.max(0, tangent - halfWidth));
      record('plate', depth(tip - 0.14, tip, 1.2));
      record('shaft', depth(0.14, tip - 0.14, 0.3));
    }
    rightmost = Math.max(rightmost, x);
    if (x > 0.5) clearedLip = true;
    if (clearedLip && x > 0 && y > 4.57 && y < 4.98) corner = Math.min(corner, Math.hypot(x, y - 4.57) - R);
  }
  let before = pose();
  check(...before);
  for (let i = 0; !sim.done && sim.t < until; ++i) {
    if (i > 50000) throw Error('Step limit exceeded');
    sim.step();
    const after = pose();
    if (!after.every(Number.isFinite) || (!sim.done && after[2] <= before[2]))
      throw Error('Invalid pose ' + after);
    // Sample the chord every 1 cm as a tunnelling guard, including the moving spring tip.
    const n = Math.max(
      1,
      Math.ceil(
        100 * (Math.hypot(after[0] - before[0], after[1] - before[1]) + Math.abs(after[3] - before[3])),
      ),
    );
    if (n > 10000) throw Error('Discontinuous pose ' + after);
    for (let j = 1; j <= n; j++) check(...before.map((v, k) => v + ((after[k] - v) * j) / n));
    before = after;
  }
  if (world.lines.length && !(sim.lineHits > 0)) errors.push('no rubber impact');
  if (world.springs.length && !(sim.springPeak > 0.02)) errors.push('no compression');
  if (name.startsWith('top corner') && corner > 0.035) errors.push('missed corner, gap ' + corner.toFixed(4));
  if (name === 'fast pad' && rightmost > -1 - R - pad + slop) errors.push('crossed pad');
  if (name === 'underside' && !sim.hits.length) errors.push('did not reach rebound');
  const mm = (x) => (x * 1000).toFixed(2);
  const summary = Object.entries(worst)
    .map(([key, { depth, x, y, t }]) => {
      if (depth > slop + 1e-8)
        errors.push(key + ' overlap at t=' + t.toFixed(5) + ' (' + x.toFixed(3) + ', ' + y.toFixed(3) + ')');
      return key + '=' + mm(Math.max(0, depth));
    })
    .join(' ');
  console.log(
    errors.length ? 'FAIL' : 'PASS',
    name,
    summary,
    'mm',
    'hits=' + sim.lineHits,
    'springPeak=' + mm(sim.springPeak) + 'mm',
    'value=' + sim.value,
  );
  if (errors.length) {
    console.error('  ' + errors.join('; '));
    process.exitCode = 1;
  }
}
console.log('Maximum overlap by surface; tolerance ' + 1000 * slop + ' mm.');
for (const test of cases) {
  try {
    inspect(test);
  } catch (err) {
    console.error('FAIL', test[0], err.message);
    process.exitCode = 1;
  }
}
