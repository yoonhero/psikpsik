// These builders only draw the initial conditions. They use the same masses,
// joints, drives and SI units as an empty sheet, with no playback callbacks.
function machineExamples(preset) {
  const A = Assembly;
  function blank() {
    const l = A.terrestrial({ h: 0, balls: [], groundE: 0.45, earthX: 3 });
    const lines = [], motors = [], world = { lines, motors };
    const ball = (x, y, mass) => A.addBall(l, x, y, mass);
    const pin = (x, y) => A.pin(l, x, y);
    function bar(x, y, half, mass, pivot) {
      const o = { id: lines.length + 1, kind: 'rod', x1: x - half, x2: x + half, y1: y, y2: y,
        mass, e: 0.35, mu: 0 };
      if (pivot != null) o.pivot = pivot;
      lines.push(o);
      return (t) => ({ rod: o.id, t });
    }
    const link = (kind, a, b) => A.connect(l, kind, a, b, [], world);
    const strut = (a, b) => link('strut', a, b);
    const spring = (a, b, k, rest) => {
      const j = link('spring', a, b);
      j.k = k;
      if (rest != null) j.rest = rest;
      return j;
    };
    const damper = (a, b, c) => { link('damper', a, b).c = c; };
    function pendulum(pivot, angles, lengths = [1.34, 1.14], masses = [0.42, 0.36]) {
      for (const [i, angle] of angles.entries()) {
        const p = Rigging.point(l, world, Rigging.ref(pivot)), a = angle * Math.PI / 180;
        const b = ball(p.x + Math.sin(a) * lengths[i], p.y - Math.cos(a) * lengths[i], masses[i]);
        strut(pivot, b);
        pivot = b;
      }
      return pivot;
    }
    function tower(x, base, count) {
      const d = 4.25, bars = [], tips = [];
      for (let i = 0; i < count; i++) {
        const y = base + (count - i - 1) * d;
        const beam = bar(x, y, 4.7 - 0.68 * i, 2.4 - i * 0.4);
        const k = [70, 46, 28][i];
        const support = (t) => i ? bars[i - 1](t) : pin(x + (t - 0.5) * 9.4, y + d);
        for (const side of [-1, 1]) {
          const at = 0.5 + side * 0.305;
          spring(support(at), beam(at), k, d - (count === 1 ? 0.34 : [0.76, 0.55, 0.54][i]));
          if (!i) damper(support(0.5 + side * 0.126), beam(0.5 + side * 0.126), 2.4);
          const angles = [[-102, -56], [52, 96], [-74, -38], [24, 60], [-25, 54], [80, 48]];
          const a = angles[2 * i + (side > 0 ? 1 : 0)];
          tips.push(count === 1 ? pendulum(beam(side < 0 ? 0 : 1), [side < 0 ? -78 : 16], [2.55], [1.15])
            : pendulum(beam(side < 0 ? 0 : 1), a));
        }
        if (i) damper(support(0.5), beam(0.5), 1.6);
        bars.push(beam);
      }
      if (count > 1) {
        tips[0].driveForce = { force: 0.84, hz: 0.68, angle: 0, phase: 0 };
        tips.at(-1).driveForce = { force: 0.72, hz: 0.51, angle: 90, phase: 60 };
      }
      return { bars, tips };
    }
    function crank(x, y) {
      const left = Gears.add(l, x, y + 6.3, 24, 3);
      const right = Gears.add(l, x + 3.25, y + 6.3, 15, 1.5);
      const beam = bar(x + 5.1, y + 10.6, 5.1, 2.1, 0.45);
      motors.push({ target: left.id, enabled: true, spin: 120, torque: 64 });
      const slider = ball(x + 10.2, y + 6.3, 1.8);
      slider.guide = 90;
      const cart = ball(x + 5.65, y + 2.65, 1.4);
      cart.guide = 0;
      strut({ gear: left.id, t: 0.49, angle: 30 }, beam(0));
      strut(beam(1), slider);
      strut({ gear: right.id, t: 0.55, angle: 132 }, cart);
      spring(pin(x + 2.04, y + 12.65), beam(0.2), 9);
      spring(pin(slider.x, y + 0.18), slider, 15, 7.3);
      spring(pin(x - 1.1, cart.y), cart, 6, 6.4);
      spring(cart, slider, 8, 5.8);
      pendulum(beam(0.7), [34, -36], [1.42, 1.25], [0.55, 0.45]);
      pendulum({ gear: left.id, t: 0.7, angle: 160 }, [-55], [1.18], [0.52]);
      const bob = pendulum(cart, [-52], [1.87], [0.6]);
      bob.charge = 1.2;
      l.induction = -1.5;
      l.fieldBox = { x: x + 2.6, y: y + 0.12, width: 6.7, height: 1.42 };
      return { beam, slider, cart, bob };
    }
    function tackle(x, y) {
      const via = [], lower = [];
      for (let i = 0; i < 5; i++) {
        const cx = x - 6 + 3 * i, cy = y + (i % 2 ? 4.28 : 8.6);
        const w = A.addWheel(l, cx, cy, 0.86);
        via.push({ id: w.id, side: i % 2 ? 1 : -1 });
        if (i % 2) {
          const load = ball(cx, cy, i === 1 ? 3.6 : 4.5);
          w.hub = load.id;
          spring(pin(cx, y + 0.18), load, 26, i === 1 ? 4.24 : 4.02);
          lower.push(load);
        }
      }
      spring(lower[0], lower[1], 16, 5.35);
      const a = ball(x - 6.86, y + 5, 1.75), b = ball(x + 6.86, y + 5.5, 1.75);
      A.connect(l, 'rope', a, b, via);
      pendulum(a, [-32, -12]);
      pendulum(b, [42, -14]);
      return { lower, a, b };
    }
    function roller(x, y) {
      const wheel = Gears.add(l, x, y + 1.95, 21, 2.8);
      wheel.rack = true;
      const axle = { gear: wheel.id, t: 0, angle: 0 };
      const arm = bar(x, y + 6.4, 2.85, 1.7);
      const weight = ball(x + 1, y + 8.6, 1.7);
      spring(pin(weight.x, y + 11.1), weight, 34, 1.5);
      strut(weight, arm(0.66));
      spring(pin(x - 6.4, y + 1.95), axle, 10, 5);
      spring(arm(0), { gear: wheel.id, t: 0.74, angle: 155 }, 18, 2.85);
      pendulum(arm(1), [82, 65]);
      const bob = pendulum({ gear: wheel.id, t: 0.81, angle: 32 }, [65], [1.28], [0.78]);
      return { arm, axle, weight, bob };
    }
    function coupled() {
      const a = tower(-5, 15.5, 3), b = crank(6.9, 12.5);
      const c = tackle(-5, 0), d = roller(12.4, 0);
      spring(a.bars[0](1), b.beam(0), 9);
      spring(a.tips[5], b.bob, 2.2);
      spring(a.bars[2](0.5), c.lower[0], 3.8);
      spring(b.slider, d.arm(1), 8);
      spring(c.b, d.arm(0), 4);
      spring(c.lower[1], d.axle, 3.4);
    }
    const finish = (slug, name, art) => ({ ...preset(name, art, l, world), slug });
    return { tower, crank, tackle, roller, coupled, finish, l };
  }
  const pair = blank(), triple = blank(), gears = blank(), pulleys = blank(), all = blank();
  pair.tower(3, 3.95, 1);
  triple.tower(3, 3.5, 3);
  gears.crank(-0.8, 0);
  pulleys.tackle(3, 0);
  all.coupled();
  const ball = (x, y) => `<circle cx="${x}" cy="${y}" r="4.2" fill="#222"/>`;
  const beam = '<path d="M26 7H94M27 33H93" stroke-width="3"/><path d="M39 7v5l-4 2 8 3-8 3 8 3-4 2v8M81 7v5l-4 2 8 3-8 3 8 3-4 2v8M54 7v11h-3 6m-8-3v8h10v-8m-5 8v10M66 7v11h-3 6m-8-3v8h10v-8m-5 8v10"/>';
  const swing = '<path d="M27 33 8 37M93 33l6 19"/>' + ball(8, 37) + ball(99, 52);
  const drive = '<circle cx="35" cy="37" r="18" fill="#ddd"/><circle cx="64" cy="37" r="11"/><path d="M35 22v30M20 37h30M54 37h20M64 27v20M39 30l-3-18 59-4v29M91 41h8v-8h-8zm-7-30-7-7h14zM95 41v4l-5 2 10 3-10 3 10 3-5 2v3"/>';
  const hoist = '<path d="M12 5h96m-97 33V17a9 9 0 0 1 18 0l2 20a9 9 0 0 0 18 0l2-20a9 9 0 0 1 18 0l2 20a9 9 0 0 0 18 0l2-20a9 9 0 0 1 18 0v20"/>' +
    [20, 60, 100].map((x) => `<circle cx="${x}" cy="17" r="6"/>`).join('') + ball(11, 38) + ball(109, 37) + ball(40, 37) + ball(80, 37);
  return [
    pair.finish('suspension', '현가 진자', beam + swing),
    triple.finish('pendulums', '3단 이중진자', [0, 1, 2].map((i) =>
      `<g transform="translate(${12 + i * 5} ${i * 18}) scale(${0.8 - i * 0.08} .52)">${beam}${swing}</g>`).join('')),
    gears.finish('gears', '기어와 크랭크', drive),
    pulleys.finish('pulleys', '다섯 도르래', hoist),
    all.finish('coupled', '연결 실험실', `<g transform="translate(0 0) scale(.5)" stroke-width="3">${beam}${swing}<g transform="translate(105 0)">${drive}</g><g transform="translate(24 65)">${hoist}</g><path d="M106 36h32M72 45v24M129 103h42M166 77h44M186 77v11"/><circle cx="186" cy="103" r="15"/></g>`),
  ];
}
