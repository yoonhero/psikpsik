// The visible streaks are parcels at equal intervals of travel time, not
// equal distances. Their leading edges slow down as the jet spreads.
const FieldInk = (() => {
  const n = (x) => +x.toFixed(2);
  const M = (x, y) => n(x) + ' ' + n(y);
  const tau = 2 * Math.PI;
  const noise = (i) => {
    const a = Math.sin(i * 73.719 + 3.1415) * 12353.127;
    return a - Math.floor(a);
  };
  function breeze(fan, phase, scale, walls) {
    const f = Air.nozzle(fan);
    if (!f.speed) return '';
    const count = clamp(2 * Math.round(f.b * 3) + 5, 7, 15),
      r = f.b / 0.115;
    const length = clamp(5.8 + 0.26 * f.speed + 1.4 * f.b, 7, 18);
    const lines = ['', '', '', ''],
      wisps = [];
    const t = phase * 0.43;
    const around = walls.balls
      .map((b) => {
        const dx = b.x - f.x,
          dy = b.y - f.y;
        return { x: dx * f.u + dy * f.v, y: dy * f.u - dx * f.v, r: b.r };
      })
      .filter((b) => b.x > 0 && b.x < length + 2 * b.r);
    for (let i = 0; i < count; i++) {
      const q = ((2 * i) / (count - 1) - 1) * 1.22;
      const lane = q + 0.036 * Math.sin(t * 0.65 + 1.1 * i);
      const ray = Air.ray(f, lane),
        obstacle = {};
      const end = Occlusion.stop(walls, ray, length, null, obstacle);
      if (end < 0.22) continue;
      const ax = obstacle.nx * f.u + obstacle.ny * f.v;
      const ay = obstacle.ny * f.u - obstacle.nx * f.v;
      const turn = obstacle.nx != null ? Math.min(0.72, end * 0.42) : 0;
      const tangential = ay - 0.115 * lane * ax;
      const sign = Math.abs(tangential) > 0.06 ? Math.sign(tangential) : Math.sign(lane) || 1;
      function pos(s) {
        const a = clamp((s - end + turn) / Math.max(0.01, turn), 0, 1);
        const b = Air.width(fan, s);
        // The mean stream is the same widening ray used for pressure.
        // The wavy shear layer and short edge vortices are tracers only.
        const wave = (0.056 + 0.048 * Math.abs(q)) * b * Math.min(1, s / 1.8) * (1 - a);
        const w = 1.54 * s - 0.79 * t + q;
        let x = s,
          y = lane * b + wave * (Math.sin(w) + 0.67 * Math.sin(2 * w - 0.7 * q + 0.5 * Math.cos(0.35 * t)));
        for (const body of around) {
          const h = s - body.x,
            d = y - body.y;
          if (Math.abs(h) > body.r * 4 || Math.abs(d) < 0.85 * body.r) continue;
          y += ((d * 0.66 * body.r ** 2) / (h * h + d * d)) * (1 - a);
        }
        if (turn && a > 0) {
          // The last wisp spreads along the local tangent, on the near side.
          const z = a * a,
            slide = z * turn * (0.83 + 0.16 * Math.sin(w)) * sign;
          x -= z * (turn * 0.25 + 0.04);
          y += z * ax * 0.115 * lane * turn * 0.25;
          x += slide * ay;
          y -= slide * ax;
        }
        return [x * scale, -y * scale];
      }
      const portion = (a, b, k) => {
        const L = [],
          R = [];
        const steps = Math.max(5, Math.ceil((b - a) * 5.5));
        let last = pos(a);
        for (let j = 0; j <= steps; j++) {
          const u = j / steps,
            here = pos(a + (b - a) * u),
            next = pos(a + ((b - a) * (u + 1)) / steps);
          const dx = next[0] - last[0],
            dy = next[1] - last[1],
            d = Math.max(0.001, Math.hypot(dx, dy));
          const thickness = (0.07 + k * Math.sin(Math.PI * u) ** 0.58) * Math.min(1, (b - a) * 3.5);
          const nx = (-dy * thickness) / d,
            ny = (dx * thickness) / d;
          L.push(M(here[0] + nx, here[1] + ny));
          R.push(M(here[0] - nx, here[1] - ny));
          last = here;
        }
        return 'M' + L.join(' ') + ' ' + R.reverse().join(' ') + 'Z';
      };
      const u = Air.speed(f, lane, 0) / f.speed;
      const period = 4.5 + noise(i + 7) * 2.9;
      const offset = phase * u * 0.6 + period * noise(i + 22);
      const sAt = (z) => r * (Math.sqrt(1 + (2 * Math.max(0, z)) / r) - 1);
      const start = Math.floor(offset / period);
      const time = end * (1 + end / (2 * r));
      for (let j = start - Math.ceil(time / period); j <= start + 1; j++) {
        const key = noise(i * 67 + j),
          at = offset - j * period;
        const a = Math.max(0.17, sAt(at)),
          b = Math.min(end, sAt(at + 2.15 + 2.46 * key));
        if (b - a < 0.035) continue;
        const strength = Air.speed(f, lane, (a + b) / 2) / f.speed;
        const band = clamp(Math.floor(4.4 * strength + 0.16), 0, 3);
        lines[band] += portion(a, b, 0.51 + 0.61 * strength);
        if ((i === 0 || i === count - 1) && b > 2.5 && key > 0.44 && b < end - 0.8) {
          const point = pos(b);
          const a0 = Math.sign(q) * -1;
          let d = 'M' + M(...point);
          const radius = scale * clamp(0.055 + 0.031 * b, 0.1, 0.38) * Math.min(1, (end - b - 0.8) * 2);
          for (let k = 0; k < 24; k++) {
            const theta = k * 0.29,
              h = radius * (1 - k / 30);
            d += 'L' + M(point[0] + Math.sin(theta) * h, point[1] + a0 * (radius - h * Math.cos(theta)));
          }
          wisps.push(d);
        }
      }
      if (turn) lines[1] += portion(end - 0.81 * turn, end, 0.65);
    }
    const alpha = 0.46 + 0.54 * Math.min(1, f.speed / 14);
    return (
      `<g stroke="none" fill="#191919">${lines.map((d, i) => (d ? `<path d="${d}" opacity="${n(alpha * (0.23 + 0.16 * i))}"/>` : '')).join('')}</g>` +
      (wisps.length ? `<path d="${wisps.join('')}" stroke-width=".9" opacity=".24"/>` : '')
    );
  }
  function magnetic(o, selected, scale) {
    const size = Math.abs(o.force);
    if (!size) return '';
    const rings = selected ? 4 : 2;
    let art = '';
    // Show force samples, not circles suggesting a finite field boundary.
    for (let j = 0; j < rings; j++) {
      const d = 0.67 + j * 0.67,
        r = Math.max(26, d * scale);
      const weight = Math.sqrt((size * d * Magnet.factor(d * d)) / 90);
      const len = 4 + Math.min(0.43 * scale, 19) * weight;
      const count = j ? 12 : 8;
      let path = '';
      for (let i = 0; i < count; i++) {
        const a = ((i + j * 0.33) * tau) / count,
          u = Math.cos(a),
          v = Math.sin(a);
        const point = (x, y = 0) => M(x * u - y * v, x * v + y * u);
        const tip = r - Math.sign(o.force) * len * 0.5;
        const tail = r + Math.sign(o.force) * len * 0.5;
        const h = Math.min(4, len * 0.36);
        path +=
          'M' +
          point(tail) +
          'L' +
          point(tip) +
          'M' +
          point(tip + Math.sign(o.force) * h, -0.62 * h) +
          'L' +
          point(tip) +
          ' ' +
          point(tip + Math.sign(o.force) * h, 0.62 * h);
      }
      art += `<path d="${path}" stroke-width="${n(0.76 + 0.86 * weight)}" opacity="${n((selected ? 0.95 : 0.78) * weight)}"/>`;
    }
    return `<g pointer-events="none" stroke="#242424" fill="none" stroke-linecap="round">${art}</g>`;
  }
  // Round-capped zero-length strokes draw the solver's actual disks in one
  // SVG path per brush. Only saved positions are needed when scrubbing.
  function grains(state, scale, X, Y) {
    const xy = state?.grains;
    if (!xy?.length) return '';
    const paths = new Map();
    const strokes = new Map(run.world.sand.filter((o) => !o.fixed).map((o) => [o.id, o]));
    for (let i = 0; i < xy.length; i += 2) {
      const id = state.grainIds[i / 2];
      if (!strokes.has(id) || strokes.get(id).erased?.[state.grainKeys[i / 2]]) continue;
      const d = 'M' + n(X(xy[i])) + ' ' + n(Y(xy[i + 1])) + 'h0';
      paths.set(id, (paths.get(id) ?? '') + d);
    }
    const width = 2 * Granular.radius * scale;
    let art = '';
    for (const [id, d] of paths) {
      const stroke = strokes.get(id);
      const color = Editor.ids.has(id) ? 'var(--red)' : '#463622';
      art += `<path data-rig="sand" data-id="${Number(id)}" d="${d}" pointer-events="stroke" stroke="${color}" opacity="${n(0.5 + 0.48 * stroke.strength)}"/>`;
    }
    // Keep the sand itself visible. Mark the measured centre of mass
    // on the paper using the same symbols as the two graph traces.
    let markers = '';
    if (HistoryPlot.active) for (const [i, probe] of [HistoryPlot.selected, HistoryPlot.compared].entries()) {
      if (!probe?.startsWith('s')) continue;
      const center = Measures.sand(state, +probe.slice(1));
      if (!center) continue;
      const dot = i ? '<rect x="-4" y="-4" width="8" height="8"/>' : '<circle r="4.5"/>';
      markers += `<g data-sand-center="${probe}" pointer-events="none" transform="translate(${n(X(center.x))} ${n(Y(center.y))}) scale(${scale / Plate.ppm})"
        stroke="white" stroke-width="1.5" fill="${i ? '#245582' : 'var(--red)'}">${dot}</g>`;
    }
    return `<g stroke-linecap="round" stroke-width="${n(width * 0.94)}" fill="none">${art}</g>` + markers;
  }
  return { breeze, magnetic, grains };
})();
