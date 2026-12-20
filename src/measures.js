// Quantities are evaluated from the pose and the device drawing at that
// tick. A CSV export after a rewind cannot contain discarded future inputs.
const Measures = (() => {
  const height = (l, p) => p.y + (l.plan ? 0 : Physics.radius);
  function axial(r, s, j) {
    if (s.t !== 0) return s.axial?.[j.id];
    // A dashpot can carry load at release. Interpolate velocities along
    // a two-mass frame. Independent shafts and loose bars start at rest.
    function endpoint(ref) {
      const p = Rigging.point(r.level, r.design, ref);
      if (typeof ref === 'string') return r.at(ref, s) ?? p;
      if (typeof ref.rod !== 'string') return p;
      const link = Assembly.get(r.level, ref.rod);
      const a = r.at(link.a, s), b = r.at(link.b, s);
      const interpolate = (key) => (1 - ref.t) * (a?.[key] || 0) + ref.t * (b?.[key] || 0);
      return { ...p, vx: interpolate('vx'), vy: interpolate('vy') };
    }
    const a = endpoint(j.a), b = endpoint(j.b);
    if (!a || !b) return;
    const length = delta(a, b);
    const fixed = Couplings.fixedSpans(r.level).has(Couplings.sockets(j));
    const rate = !fixed && length ? (((b.vx || 0) - (a.vx || 0)) * (b.x - a.x) +
      ((b.vy || 0) - (a.vy || 0)) * (b.y - a.y)) / length : 0;
    const force = j.kind === 'spring' ? j.k * (length - j.rest) : j.kind === 'damper' ? j.c * rate : undefined;
    return { length, rate, force };
  }
  function spin(r, s, j) {
    if (typeof j === 'number') {
      const bar = (r.log[s.cursor - 1]?.world ?? r.design).lines.find((o) => o.id === j && o.kind === 'rod');
      if (!bar) return;
      const angle = Math.atan2(bar.y2 - bar.y1, bar.x2 - bar.x1);
      const rot = s.rotors[j];
      return { speed: rot?.speed ?? 0, angle: angle + (rot?.turn ?? 0) };
    }
    const a = r.at(j.a, s), b = r.at(j.b, s);
    const [u, v] = Assembly.ends(r.level, j);
    // A shared frame can make several turns. Taking atan2 of the current
    // endpoints would draw a false jump at every crossing of ±π.
    const angle = Math.atan2(v.y - u.y, v.x - u.x);
    return { speed: a?.omega ?? b?.omega ?? 0, angle: angle + (a?.frameTurn ?? b?.frameTurn ?? 0) };
  }
  function wheel(r, s, w) {
    if (!w.hub) return w;
    const world = r.log[s.cursor - 1]?.world ?? r.design;
    return Rigging.center(r.level, world, w, s, r.points(s));
  }
  // Use the particles in this pose, not the brush's initial footprint.
  // One pass serves all moving strokes and quantities in a table or CSV row.
  // Granular.snapshot gives each new pose its own position array.
  let lastGrains, groups;
  function sand(s, id) {
    if (!s?.grains?.length) return;
    if (lastGrains !== s.grains) {
      lastGrains = s.grains;
      groups = new Map();
      for (let i = 0; i < s.grainMass.length; i++) {
        const stroke = s.grainIds[i], m = s.grainMass[i];
        const x = s.grains[2 * i], y = s.grains[2 * i + 1];
        let p = groups.get(stroke);
        if (!p) {
          p = { x: 0, y: 0, mass: 0, count: 0, left: x, right: x };
          groups.set(stroke, p);
        }
        p.count++;
        p.mass += m;
        p.x += m * x;
        p.y += m * y;
        p.left = Math.min(x, p.left);
        p.right = Math.max(x, p.right);
      }
      for (const p of groups.values()) {
        p.x /= p.mass;
        p.y /= p.mass;
        p.width = p.right - p.left + 2 * Granular.radius;
      }
    }
    return groups.get(id);
  }
  function columns(r, through = r.sim.cursor) {
    const result = [];
    const add = (key, probe, name, quantity, unit, read) =>
      result.push({ key, probe, name, quantity, unit, read });
    for (const b of r.level.balls) {
      const at = (s) => r.at(b.id, s);
      const id = b.id + '_', name = '공 ' + b.id;
      add(id + 'x_m', b.id, name, '가로 위치', 'm', (s) => at(s)?.x);
      add(id + 'y_m', b.id, name, r.level.plan ? '세로 위치' : '높이', 'm',
        (s) => { const p = at(s); return p && height(r.level, p); });
      add(id + 'vx_m_s', b.id, name, '가로 속도', 'm/s', (s) => at(s)?.vx);
      add(id + 'vy_m_s', b.id, name, '세로 속도', 'm/s', (s) => at(s)?.vy);
      add(id + 'speed_m_s', b.id, name, '속력', 'm/s', (s) => {
        const p = at(s);
        return p && Math.hypot(p.vx, p.vy);
      });
      if (b.driveForce?.force)
        add(id + 'drive_N', b.id, name, '외력', 'N', (s) => Mechanics.amplitude(b.driveForce, s.t));
      if (b.charge && r.level.induction) {
        const qB = (p) => b.charge * Mechanics.induction(r.level, p);
        add(id + 'magnetic_x_N', b.id, name, '가로 자기력', 'N', (s) => qB(at(s)) * at(s).vy);
        add(id + 'magnetic_y_N', b.id, name, '세로 자기력', 'N', (s) => -qB(at(s)) * at(s).vx);
      }
    }
    function bar(key, id, name) {
      const probe = typeof id === 'number' ? 'r' + id : id.id;
      add(key + '_angle_rad', probe, name, '각도', 'rad', (s) => spin(r, s, id)?.angle);
      add(key + '_omega_rad_s', probe, name, '각속도', 'rad/s', (s) => spin(r, s, id)?.speed);
    }
    for (const j of r.level.links) {
      if (j.kind === 'rope') {
        const initial = Rigging.design(r.level, r.design, j), name = '실 ' + j.id.slice(1);
        add(j.id + '_tension_N', j.id, name, '장력', 'N', (s) => s.cords?.[j.id]?.tension);
        add(j.id + '_slack_m', j.id, name, '여유 길이', 'm',
          (s) => s.cords?.[j.id]?.slack ?? (s.t === 0 ? initial?.slack : undefined));
        add(j.id + '_length_m', j.id, name, '전체 길이', 'm',
          (s) => s.cords?.[j.id]?.length ?? (s.t === 0 ? initial?.length : undefined));
      } else if (Couplings.has(j)) {
        const name = Couplings.names[j.kind] + ' ' + j.id.slice(1);
        const value = (s) => axial(r, s, j);
        add(j.id + '_force_N', j.id, name, '축력', 'N', (s) => value(s)?.force);
        add(j.id + '_length_m', j.id, name, '길이', 'm', (s) => value(s)?.length);
        if (j.kind !== 'strut')
          add(j.id + '_rate_m_s', j.id, name, '길이 변화율', 'm/s', (s) => value(s)?.rate);
        if (j.kind === 'spring') {
          add(j.id + '_energy_J', j.id, name, '탄성 에너지', 'J', (s) => {
            const a = value(s);
            return a && j.k * (a.length - j.rest) ** 2 / 2;
          });
        }
      } else if (j.kind === 'rod') bar(j.id, j, '연결봉 ' + j.a + '–' + j.b);
    }
    for (const w of r.level.wheels ?? []) {
      const id = w.id, name = '도르래 P' + id.slice(1);
      // A massless, frictionless wheel has no separate tension. Offer
      // the actual threaded cord(s), including their individual names.
      for (const j of Assembly.attached(r.level, id)) if (j.kind === 'rope') {
        const link = j.id + '_tension_N';
        result.push({ ...result.find((c) => c.key === link), key: id + '_' + link,
          name, probe: id, link, label: '실 ' + j.id.slice(1) + ' 장력' });
      }
      add(id + '_x_m', id, name, '축 가로 위치', 'm', (s) => wheel(r, s, w)?.x);
      add(id + '_y_m', id, name, r.level.plan ? '축 세로 위치' : '축 높이', 'm',
        (s) => { const p = wheel(r, s, w); return p && height(r.level, p); });
    }
    for (const g of r.level.gears ?? []) {
      const id = g.id, name = (g.rack ? '구름바퀴 ' : '기어 ') + id.slice(1);
      add(id + '_omega_rad_s', id, name, '각속도', 'rad/s', (s) => s.gears?.[id]?.speed);
      add(id + '_angle_rad', id, name, '회전각', 'rad', (s) => s.gears?.[id]?.turn);
      if (g.rack) add(id + '_travel_m', id, name, '이동 거리', 'm', (s) => s.gears?.[id]?.travel);
    }
    const bars = new Set(), drives = new Set(), strokes = new Set();
    for (const w of [r.design, ...r.log.slice(0, through).map((entry) => entry.world)]) {
      for (const o of w.lines) if (o.kind === 'rod') bars.add(o.id);
      for (const m of w.motors) drives.add(m.id);
      for (const o of w.sand ?? []) if (!o.fixed) strokes.add(o.id);
    }
    for (const id of bars) bar('bar' + id, id, '막대 ' + id);
    for (const id of drives) {
      add('motor' + id + '_torque_Nm', 'm' + id, '모터 ' + id, '토크', 'N·m', (s) => s.motors[id]?.torque);
      add('motor' + id + '_omega_rad_s', 'm' + id, '모터 ' + id, '상대 각속도', 'rad/s', (s) => s.motors[id]?.speed);
    }
    for (const id of strokes) {
      const probe = 's' + id, name = '모래 ' + id;
      const push = (key, label, unit, value) => add('sand' + id + '_' + key, probe, name, label, unit, (s) => {
        const p = sand(s, id);
        return p && value(p);
      });
      push('center_x_m', '중심 가로 위치', 'm', (p) => p.x);
      push('center_y_m', r.level.plan ? '중심 세로 위치' : '중심 높이', 'm', (p) => height(r.level, p));
      push('width_m', '가로 폭', 'm', (p) => p.width);
      push('count', '알갱이 수', '개', (p) => p.count);
      push('mass_kg', '전체 질량', 'kg', (p) => p.mass);
    }
    return result;
  }
  // Keep just the chosen quantity and, for a ball, its centre. Never hold
  // the column's read closure: it would retain the whole previous simulation.
  function capture(r, column) {
    const { key, probe, name, unit, quantity } = column;
    const ball = r.level.balls.some((b) => b.id === probe);
    const samples = [];
    for (let i = 0; i <= r.tick; i++) {
      const s = r.poses[i], p = ball && r.at(probe, s);
      samples.push({ t: s.t, v: column.read(s), x: p?.x, y: p?.y });
    }
    return { key, probe, name, unit, quantity, ball, plan: !!r.level.plan, samples };
  }
  // Equal tick indices need not represent equal seconds during a long
  // flight. Don't extrapolate or invent values across impacts or time jumps.
  function sample(ref, s) {
    if (!ref) return;
    const a = ref.samples;
    const p = a[closest(a, a.length - 1, s.t)];
    if (Math.abs(p.t - s.t) < 1e-8) return p;
  }
  function separation(r, s, ref) {
    if (!ref?.ball || ref.plan !== !!r.level.plan) return;
    const a = sample(ref, s), b = r.at(ref.probe, s);
    if (a && b && Number.isFinite(a.x + a.y + b.x + b.y)) return delta(a, b);
  }
  function matches(c, ref) {
    return ref && c.key === ref.key && c.quantity === ref.quantity && c.name === ref.name;
  }
  function csv(r, ref) {
    const cols = columns(r).filter((c) => !c.link || matches(c, ref));
    if (ref && ref.plan === !!r.level.plan && cols.some((c) => matches(c, ref))) {
      const extra = new Map([['base_' + ref.key, (s) => sample(ref, s)?.v]]);
      if (ref.ball) {
        extra.set('base_' + ref.probe + '_x_m', (s) => sample(ref, s)?.x);
        extra.set('base_' + ref.probe + '_y_m', (s) => {
          const p = sample(ref, s);
          return p && height(r.level, p);
        });
        extra.set(ref.probe + '_gap_m', (s) => separation(r, s, ref));
      }
      for (const [key, read] of extra) cols.push({ key, read });
    }
    const rows = [['time_s', ...cols.map((c) => c.key)].join(',')];
    for (let tick = 0; tick <= r.tick; tick++) {
      const s = r.poses[tick];
      rows.push([s.t, ...cols.map((c) => c.read(s))].join(','));
    }
    return rows.join('\r\n') + '\r\n';
  }
  // A far-flight tick can represent much more than 1/480 s. The plot uses
  // elapsed seconds on both the horizontal scale and the touch cursor.
  function closest(poses, end, time) {
    let lo = 0, hi = end;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (poses[mid].t < time) lo = mid + 1;
      else hi = mid;
    }
    return lo && time - poses[lo - 1].t < poses[lo].t - time ? lo - 1 : lo;
  }
  // Zoom to one fifth of the elapsed time. In flight the solver can
  // cover hours with fewer samples than the first second of the launch.
  function interval(poses, end, tick) {
    const duration = poses[end].t - poses[0].t;
    const span = duration / 5;
    const start = Math.max(poses[0].t, Math.min(poses[tick].t - span / 2, poses[end].t - span));
    const lo = Math.min(closest(poses, end, start), Math.max(0, end - 2));
    const hi = Math.max(closest(poses, end, start + span), Math.min(end, lo + 2));
    return [lo, hi];
  }
  // Preserve short impacts even when several dozen samples share one pixel.
  // A missing reading breaks the trace instead of drawing a line to zero.
  function trace(poses, end, read, width, start = 0) {
    const duration = (poses[end].t - poses[start].t) || 1;
    const points = [];
    let bin = -1, first, low, high, last;
    function flush() {
      if (bin < 0) return;
      points.push(first);
      // A single pixel may include both sides of a sharp impact.
      const a = low.i < high.i ? low : high, b = a === low ? high : low;
      if (a !== first && a !== last) points.push(a);
      if (b !== a && b !== first && b !== last) points.push(b);
      if (last !== first) points.push(last);
      bin = -1;
    }
    for (let i = start; i <= end; i++) {
      const t = poses[i].t, v = read(poses[i], i);
      if (!Number.isFinite(v)) {
        flush();
        if (points.at(-1)) points.push(null);
        continue;
      }
      const p = { i, t, v }, k = Math.floor((t - poses[start].t) / duration * width);
      if (k !== bin) {
        flush();
        first = low = high = p;
        bin = k;
      }
      if (v < low.v) low = p;
      if (v > high.v) high = p;
      last = p;
    }
    flush();
    return points;
  }
  return { height, spin, axial, wheel, sand, csv, columns, closest, interval, trace, capture, sample, matches, separation };
})();
