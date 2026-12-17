// Quantities are evaluated from the pose and the device drawing at that
// tick. A CSV export after a rewind cannot contain discarded future inputs.
const Measures = (() => {
  const height = (l, p) => p.y + (l.plan ? 0 : Physics.radius);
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
  function columns(r) {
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
      } else if (j.kind === 'rod') bar(j.id, j, '연결봉 ' + j.a + '–' + j.b);
    }
    const bars = new Set(), drives = new Set();
    for (const w of [r.design, ...r.log.slice(0, r.sim.cursor).map((entry) => entry.world)]) {
      for (const o of w.lines) if (o.kind === 'rod') bars.add(o.id);
      for (const m of w.motors) drives.add(m.id);
    }
    for (const id of bars) bar('bar' + id, id, '막대 ' + id);
    for (const id of drives) {
      add('motor' + id + '_torque_Nm', 'm' + id, '모터 ' + id, '토크', 'N·m', (s) => s.motors[id]?.torque);
      add('motor' + id + '_omega_rad_s', 'm' + id, '모터 ' + id, '상대 각속도', 'rad/s', (s) => s.motors[id]?.speed);
    }
    return result;
  }
  function csv(r) {
    const cols = columns(r);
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
  // Preserve short impacts even when several dozen samples share one pixel.
  // A missing reading breaks the trace instead of drawing a line to zero.
  function trace(poses, end, read, width) {
    const duration = poses[end].t || 1;
    const points = [];
    let bin = -1, first, low, high, last;
    function flush() {
      if (bin < 0) return;
      const extremes = low.i < high.i ? [low, high] : [high, low];
      points.push(...new Set([first, ...extremes, last]));
      bin = -1;
    }
    for (let i = 0; i <= end; i++) {
      const t = poses[i].t, v = read(poses[i]);
      if (!Number.isFinite(v)) {
        flush();
        if (points.at(-1)) points.push(null);
        continue;
      }
      const p = { i, t, v }, k = Math.floor(t / duration * width);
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
  return { height, spin, csv, columns, closest, trace };
})();
