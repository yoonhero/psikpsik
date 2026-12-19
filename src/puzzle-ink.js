// Shared by the interactive sheet and the portrait film. Draw in a local
// 800-unit space, with one isotropic mapping from metres to paper units.
const PuzzleInk = (() => {
  const ink = '#17213e', red = '#bf2d19', grey = '#656d80', white = '#fff';
  const tau = Math.PI * 2;
  const bounds = {
    1: [-8.3, 10.1, -2.1, 7.4], 2: [-1.9, 14.5, -2.3, 3.4],
    3: [-1, 10, -0.6, 9.6], 4: [-1.4, 8.9, -0.15, 6.9],
    5: [-1, 8, -0.45, 7.6], 6: [-8.4, 19.5, -2.3, 7.4],
    7: [-8.3, 10.3, -2.1, 7.4], 8: [-5.5, 7.4, -0.8, 7.6],
    9: [-1.6, 6.5, 0.6, 7.55], 10: [-8.6, 11.7, -2.1, 7.7],
  };
  function draw(c, w, h, model) {
    const { trial, input: a, compare, peakIndex, compact, quiz, pendingKick, drag, sheet } = model;
    const q = trial.level, n = q.no, now = trial.sim, t = now?.t ?? 0;
    const bodies = trial.points(), [A, B] = bodies;
    const W = 800, H = W * h / w;
    // Keep type close to 13 CSS pixels on short landscape canvases. The
    // same drawing is also printed at fixed sizes for shareable pages.
    const font = compact ? Math.min(26, W * 13 / (model.width || 400)) : 18;
    const pen = compact ? 2.2 : 1.55;
    const rad = Physics.radius;
    let [xmin, xmax, ymin, ymax] = bounds[n];
    if (n === 4 && model.interactive && !now) [xmin, xmax, ymin, ymax] = [0.85, 7.15, 1.1, 5.15];
    if (n === 10 && quiz) {
      // Identical axes on every prediction card, including before play.
      // Do not give away the landing distance through the framing.
      xmin = -12;
      xmax = 19;
    } else if (n === 10) {
      for (const record of [trial, compare]) {
        const last = record?.poses.at(-1);
        if (last) xmin = Math.min(xmin, last.x - 1.3);
        for (const hit of Object.values(last?.landings ?? {})) {
          xmin = Math.min(xmin, hit.x - 1.3);
          xmax = Math.max(xmax, hit.x + 1.3);
        }
      }
    }
    const scale = Math.min((W - 42) / (xmax - xmin), (H - font) / (ymax - ymin));
    const X = (x) => W / 2 + (x - (xmax + xmin) / 2) * scale - (n === 9 ? 122 : 0);
    const Y = (y) => H / 2 - (y - (ymax + ymin) / 2) * scale - (sheet && n === 2 ? font * 1.45 : 0);
    const R = rad * scale, floor = Y(-rad);
    let pickWeight;
    c.save();
    c.scale(w / W, w / W);
    c.lineJoin = c.lineCap = 'round';
    const path = (points, color = ink, width = pen, dash = []) => {
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x, y);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.setLineDash(dash);
      c.stroke();
      c.setLineDash([]);
    };
    const line = (x, y, u, v, ...opts) => path([[x, y], [u, v]], ...opts);
    const dot = (x, y, r, fill = ink, border, width = pen) => {
      c.beginPath();
      c.arc(x, y, r, 0, tau);
      if (fill) { c.fillStyle = fill; c.fill(); }
      if (border) { c.strokeStyle = border; c.lineWidth = width; c.stroke(); }
    };
    const rect = (x, y, width, height, fill, stroke) => {
      c.fillStyle = fill;
      c.fillRect(x, y, width, height);
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = pen;
        c.strokeRect(x, y, width, height);
      }
    };
    function label(x, y, words, color = ink, size = font, align = 'center', family = 'ExamSerif') {
      c.font = (family === 'ExamSans' ? '500 ' : 'bold ') + size + 'px ' + family + ', serif';
      c.fillStyle = color;
      c.textAlign = align;
      c.textBaseline = 'middle';
      c.strokeStyle = white;
      c.lineWidth = size * 0.28;
      c.strokeText(words, x, y);
      c.fillText(words, x, y);
    }
    function arrow(x, y, u, v, color = ink, width = pen) {
      const theta = Math.atan2(v - y, u - x);
      const r = Math.max(8, width * 4);
      line(x, y, u, v, color, width);
      c.save();
      c.translate(u, v);
      c.rotate(theta);
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(2, 0);
      c.lineTo(-r, -r * 0.41);
      c.lineTo(-r * 0.65, 0);
      c.lineTo(-r, r * 0.41);
      c.fill();
      c.restore();
    }
    function rail(x, y, u, v) {
      const d = Math.hypot(u - x, v - y);
      c.save();
      c.translate(x, y);
      c.rotate(Math.atan2(v - y, u - x));
      for (let j = 7; j < d; j += 6) line(j, 1, j - 6, 8, '#797873', 1);
      line(0, 0, d, 0, ink, pen + 0.3);
      c.restore();
    }
    function sphere(p, id, name, dy, dx = 0) {
      const x = X(p.x), y = Y(p.y);
      // In the torque problem the masses are points. Keep all seven
      // pivot holes visible, including those next to the end masses.
      const r = n === 4 ? Math.min(0.18 * scale, 16) : Math.max(R, compact ? 12 : 10);
      const grad = c.createRadialGradient(x - r * .26, y - r * .44, 0, x - r * .26, y - r * .44, r * 1.5);
      grad.addColorStop(0, white);
      grad.addColorStop(.085, '#fffce4');
      grad.addColorStop(.145, id === 'A' ? '#ffbb55' : '#8be8ff');
      grad.addColorStop(.38, id === 'A' ? '#fa4626' : '#2f80ed');
      grad.addColorStop(.77, id === 'A' ? '#9a1227' : '#152977');
      grad.addColorStop(1, id === 'A' ? '#ff8950' : '#61beff');
      dot(x, y, r, grad, ink);
      c.save();
      c.clip();
      c.globalAlpha *= .25;
      for (let i = -r * 1.1; i < r * 1.5; i += 3)
        line(x - r, y + r + i, x + r, y - r + i, i > 0 ? ink : grey, i > 0 ? 1 : 0.52);
      c.restore();
      if (name) label(x + dx, y + dy, name);
    }
    const pivot = (x, y, selected) => {
      dot(x, y, 8, white, selected ? red : ink, 2.5);
      dot(x, y, 3, selected ? red : ink);
    };
    function guide(x, y, r = 9) {
      dot(x, y, r, white, red, pen * 1.6);
      dot(x, y, r * 0.4, red);
    }
    function aim(x) {
      const y = floor + 8, u = X(x);
      path([[u - 8, y - 7], [u, y - 16], [u + 8, y - 7]], red, 3);
      line(u, y - 17, u, y + 7, red, 3);
      label(u, y + font, x + ' m', red, font * 1.1);
      c.beginPath();
      c.ellipse(u, y + font, font * 1.62, font * 0.83, -0.085, 0.24, tau + 0.61);
      c.strokeStyle = red;
      c.lineWidth = pen * 1.3;
      c.stroke();
    }
    function tape(x0, x1, y, active = true) {
      const x = X(x0), u = X(x1);
      if (!active) {
        line(x, y + 4, u, y + 4, red, pen * 1.25, [5, 5]);
        return;
      }
      rect(x, y - 3, u - x, 11, '#fae4df', red);
      for (let j = x + 3; j <= u - 2; j += 5)
        dot(j, y + ((j * 17) % 5), 1.25, red);
      if (!now && n !== 6) guide((x + u) / 2, y + 3, 8);
    }
    function impulse(x, y, theta, size = 57) {
      const dx = Math.cos(theta), dy = -Math.sin(theta);
      const r = Math.max(14, R);
      arrow(x + r * dx, y + r * dy, x + (size + r) * dx, y + (size + r) * dy, red, pen * 2.2);
      if (!now) guide(x + (size + r) * dx, y + (size + r) * dy, 7);
    }
    function weights() {
      const gap = 3.5 * font, size = 1.48 * font, height = 0.8 * font;
      const shelf = H - 1.3 * font, row = Math.min(Y(A.y) + R + 1.58 * font, shelf - 2.32 * font);
      const positions = [], counts = [0, 0, 0];
      const destination = (x, y) => y > (row + shelf) / 2 ? 0 : x < W / 2 ? 1 : 2;
      const active = drag ? destination(drag.fx * W, drag.fy * H) : -1;
      const drawWeight = (x, y, text, color, fill) => {
        dot(x, y - height, font * 0.33, white, color);
        rect(x - size, y - height, 2 * size, 2 * height, fill, color);
        line(x - size + 2, y + height - 4, x + size - 2, y + height - 4, color, 1);
        label(x, y - 1, text, color, font * 0.9);
      };
      for (const [i, { key, title }] of Puzzles.controls[3].entries()) {
        const side = a[key], sign = side === 1 ? -1 : 1;
        const home = W / 2 + (i - 1) * gap * 1.26;
        const x = side ? X(side === 1 ? A.x : B.x) + sign * (2.75 * font + gap * counts[side]++) : home;
        const y = side ? row : shelf;
        if (side || drag?.key === key) line(home - size, shelf + height, home + size, shelf + height, grey, pen, [4, 5]);
        if (drag?.key === key) continue;
        if (side) {
          const px = X(side === 1 ? A.x : B.x);
          line(px, Y(A.y) + R, px, row, red);
          line(px, row, x, row, red);
        }
        positions.push({ x, y, key, title, side });
      }
      for (const p of positions) drawWeight(p.x, p.y, p.title, p.side ? red : ink, white);
      if (drag) {
        const p = active === 1 ? A : B;
        if (active) {
          const r = Math.max(R + 12, 1.4 * font);
          dot(X(p.x), Y(p.y), r, null, red, pen * 1.5);
          label(X(p.x), Y(p.y) - r - font, p.id, red);
        }
        drawWeight(drag.fx * W, drag.fy * H, drag.key.slice(4) + ' kg', red, '#fff6f2');
      }
      pickWeight = (fx, fy) => {
        const x = fx * W, y = fy * H;
        if (drag) return [drag.key, destination(x, y)];
        const p = positions.find((p) => Math.abs(p.x - x) <= size + 6 && Math.abs(p.y - y) <= height + 12);
        return p ? [p.key, (p.side + 1) % 3] : null;
      };
    }
    function proofPair() {
      for (const [route, x, name] of [['low', 216, '낮은 길'], ['high', 584, '높은 길']]) {
        const answer = model.routes[route], color = answer ? red : grey, y = font * 1.1;
        const h = route === 'low' ? font * 0.34 : font * 0.8;
        const px = x - 4.75 * font;
        c.beginPath();
        c.moveTo(px - 1.3 * font, y + 5);
        c.quadraticCurveTo(px, y + 5 - h * 2, px + 1.3 * font, y + 5);
        c.lineWidth = pen;
        c.strokeStyle = color;
        c.setLineDash(answer ? [] : [4, 4]);
        c.stroke();
        c.setLineDash([]);
        const note = answer ? 'e ' + answer.bounce + '  μ ' + answer.grip : '미발견';
        label(x - font * 3, y, name, color, font * 0.93, 'left', 'ExamSans');
        label(x + font * 0.4, y, note, color, font * 0.88, 'left', 'ExamSans');
      }
    }
    // Photograph the observed velocity and actual distance to the end
    // plate. The uphill target arrow belongs only to the question.
    function snapshot() {
      for (const x of [9, W - 9]) for (const y of [10, H - 10]) {
        const dx = x < W / 2 ? 23 : -23, dy = y < H / 2 ? 23 : -23;
        path([[x + dx, y], [x, y], [x, y + dy]], grey, pen * 1.3);
      }
      const released = Puzzles.separated(trial, now);
      const note = !now.springUsed ? '접촉 전' : released ?
        '틈 ' + Margin.fmt(Puzzles.springGap(trial, now) * 100) + ' cm' : '용수철과 접촉 중';
      label(36, font * 1.33, Margin.fmt(now.t) + ' s   ·   ' + note, ink, font, 'left', 'ExamSans');
      const { c: dx, s: dy } = Mechanics.slope(q, rad);
      const length = (now.vx < 0 ? -1 : 1) * Math.min(100, 13 * Puzzles.speed(now));
      const x = X(A.x) + dy * (R + font * 1.4), y = Y(A.y) - dx * (R + font * 1.4);
      if (Math.abs(length) > 4) arrow(x, y, x + length * dx, y + length * dy, red, pen * 1.9);
    }
    function track(record, ghost) {
      if (!record?.poses.length) return;
      const end = ghost ? record.end : record.tick;
      for (const [j, body] of record.points().entries()) {
        if (n === 3 || (n === 4 && j === 1)) continue;
        const points = [];
        const last = record.poses[end];
        const hit = last.landings?.[body.id];
        for (let i = 0; i < end; i += 6) {
          const snap = record.poses[i];
          if (hit && snap.t > hit.t) break;
          const p = j ? snap.others[0] : snap;
          points.push([X(p.x), Y(p.y)]);
        }
        const p = j ? last.others[0] : last;
        points.push(hit ? [X(hit.x), Y(0)] : [X(p.x), Y(p.y)]);
        path(points, ghost ? '#87847e' : j ? ink : red, ghost ? pen : pen + 0.65,
          ghost ? [3, 7] : j ? [8, 4] : []);
      }
    }
    function eventClock() {
      const x = (s) => 88 + 310 * s, y = H * 0.81;
      line(x(0), y, x(2), y, grey);
      line(x(0), y, x(t), y, ink, pen * 2);
      dot(x(t), y, 6);
      label(x(0) - 20, y, '0', grey, font, 'right');
      label(x(2) + 20, y, '2 s', grey, font, 'left');
      const event = (seconds, above, word, color) => {
        if (seconds == null) return;
        const px = x(seconds);
        line(px, y - 8, px, y + 8, color, pen * 1.8);
        label(Math.min(688, Math.max(116, px)), y + (above ? -1 : 1) * font * 1.35,
          word + ' ' + Margin.fmt(seconds) + '초', color, font * 0.95);
      };
      event(a.when, true, '튕김', red);
      event(now.pairTime, false, '충돌', ink);
    }
    // The path alone hides the difference between a quick pass over a
    // magnet and a steady gain in speed. Keep the axes fixed across runs.
    function speedPlot() {
      const left = 518, width = 221, base = H * 0.8, height = H * 0.45;
      const x = (p) => left + p.t * width, y = (v) => base - height * v / 18;
      line(left, base - height, left, base);
      line(left, base, left + width + 6, base);
      label(left - 12, base - height - font, '속력 (m/s)', ink, font, 'left');
      label(left + width, base + font, '1 s', grey);
      label(left, base + font, '0', grey);
      for (const v of [6, 12, 18]) {
        const color = v === 12 && !quiz ? red : grey;
        label(left - font * 0.6, y(v), v, color, font * 0.9, 'right');
        line(left + 2, y(v), left + width, y(v), color, 1.2, [4, 5]);
      }
      for (const record of [compare, trial]) {
        if (!record?.sim) continue;
        const trace = [];
        for (let i = 0; i <= record.tick; i += 3) {
          const p = record.poses[i];
          trace.push([x(p), y(Puzzles.speed(p))]);
        }
        const end = record.sim;
        trace.push([x(end), y(Puzzles.speed(end))]);
        if (record === compare) path(trace, grey, pen, [4, 6]);
        else {
          path(trace, red, pen + 1);
          dot(x(end), y(Puzzles.speed(end)), 5, red);
        }
      }
    }

    if (q.h) {
      const top = Y(q.h - rad);
      // The table is the same eight metre fixture even when the camera
      // zooms out to follow a ball rebounding off its left end.
      const left = -8;
      rail(X(left), top, X(0), top);
      line(X(0), top, X(0), floor);
      rail(X(0), floor, X(xmax), floor);
      if (xmin < left - 1) rail(X(xmin), floor, X(left), floor);
      line(X(left), top, X(left), floor, ink, pen);
      line(X(left), floor, X(0), floor, ink, 1.1, [4, 5]);
      const k = X(-7.1);
      arrow(k, (top + floor) / 2, k, top + 5);
      arrow(k, (top + floor) / 2, k, floor - 3);
      label(k, (top + floor) / 2, '5 m');
      label(X(0), floor + font * 1.15, 'O');
      label(X(0) + font * 0.6, top - font, 'P');
      const goal = n === 10 ? 5 : n === 6 ? 12 : 6;
      for (let x = 2; x < xmax; x += 2) {
        if (!quiz && Math.abs(x - goal) < 1.5) continue;
        line(X(x), floor + 10, X(x), floor + 16);
        if (x % (compact && n === 6 ? 4 : 2) === 0)
          label(X(x), floor + 15 + font * 0.62, x, grey, font * 0.82);
      }
      if (!quiz) aim(goal);
      if (n === 1) {
        tape(-5, -5 + a.length, top, !a.surface);
        tape(8 - a.length / 2, 8 + a.length / 2, floor, !!a.surface);
        if (!now) {
          label(X(-3.5), top + font * 1.35, '수평면', a.surface ? grey : red);
          label(X(8), floor - font * 1.45, '지면', a.surface ? red : grey);
        }
      } else if (n === 6) {
        tape(5, 7, floor);
        if (!now) label(X(6), floor - font * 1.6, '첫 착지', red);
        if (model.routes && !now) proofPair();
      } else if (n === 7) {
        tape(-6 + a.offset, -2 + a.offset, top);
        if (!now) label(X(-4 + a.offset), top + font * 1.4, '사포 4 m', red);
      }
      if (!now) {
        arrow(X(-5.35), Y(q.h), X(-3.2), Y(q.h));
        label(X(n === 10 ? -4.05 : -3.48), Y(q.h) - font * (n === 10 ? 2.55 : 1.14), q.v + ' m/s');
      }
    }
    if (n === 2) {
      rail(X(xmin), floor, X(xmax), floor);
      if (now) eventClock();
      else {
        arrow(X(0.2), Y(0), X(1.9), Y(0));
        label(X(1.2), Y(0) - font, '6 m/s');
        const lo = X(q.spawn.x + rad), hi = X(q.second.x - rad);
        line(lo, floor + 16, hi, floor + 16, grey, 1.4, [5, 4]);
        label((lo + hi) / 2, floor + 16, '6 m');
      }
    }
    if (n === 3) {
      const wheel = q.wheel, x = X(wheel.x), y = Y(wheel.y), r = wheel.r * scale;
      rail(x - r, y - r - 14, x + r, y - r - 14);
      line(x, y, x, y - r - 14, ink, 3);
      dot(x, y, r, '#eeedea', ink, pen);
      dot(x, y, r - 5, white, ink, 1.25);
      for (let i = 0; i < 6; i++) {
        const a = i * tau / 6 + (A.y - q.spawn.y) / wheel.r;
        line(x, y, x + Math.cos(a) * (r - 5), y + Math.sin(a) * (r - 5));
      }
      pivot(x, y);
      for (const p of [A, B]) {
        const side = p === A ? -1 : 1;
        line(X(p.x), y, X(p.x), Y(p.y), ink, 2);
        if (now) line(X(p.x), Y(q.spawn.y), X(p.x) + side * 116, Y(q.spawn.y), grey, 1.5, [4, 5]);
        const py = Y(p.y), pw = 1.25 * R + 6;
        rect(X(p.x) - pw, py - R, 2 * pw, 2 * R, white, ink);
        line(X(p.x) - pw, py + R - 4, X(p.x) + pw, py + R - 4, ink);
        label(X(p.x) + side * (pw + font * 2.3), py - (model.interactive && !now ? R + font * 0.75 : 0),
          p.id + '  ' + (p === A ? q.m : q.second.m) + ' kg');
      }
      const ux = X(A.x) - Math.min(211, X(A.x) - 24);
      const end = Y(q.spawn.y + 2.25);
      if (!quiz) {
        arrow(ux, Y(q.spawn.y), ux, end, red, 2.5);
        label(ux, end - font, '+2.25 m', red);
      }
      if (model.interactive && !now) weights();
    }
    if (n === 8) {
      const { x, y, c: co, s: si, end } = Mechanics.slope(q, rad);
      rail(X(x), Y(y), X(end), floor);
      line(X(x), Y(y), X(x), floor);
      line(X(x), floor, X(end), floor);
      label(X(x) + 2 * scale, floor - font * 1.35, '30°');
      const spring = trial.world.springs[0], length = (spring.length - (now?.compression[0] ?? 0)) * scale;
      c.save();
      c.translate(X(spring.x), Y(spring.y));
      c.rotate(Math.atan2(si, co));
      const height = Physics.halfWidth * scale, cap = Physics.cap * scale;
      rect(-cap, -height, cap, 2 * height, '#ccc', ink);
      const helix = [];
      for (let i = 0; i <= 140; i++) {
        const z = i / 140;
        helix.push([-cap - (length - 2 * cap) * z, Math.sin(z * tau * 7) * scale * 0.23]);
      }
      path(helix);
      rect(-length, -height, cap, 2 * height, '#f9e4de', red);
      if (!now) guide(-length, 0);
      c.restore();
      if (sheet && now?.done) {
        arrow(X(4.7), Y(3.55), X(3.3), Y(4.35), red, 3);
      } else if (now?.done) snapshot();
      else if (!quiz && !now) {
        arrow(X(4.7), Y(3.55), X(3.3), Y(4.35), red, 3);
        label(X(4.5), Y(4.8), '5 m/s', red);
      }
    }

    if (q.pivot) {
      const cx = X(q.pivot.x), cy = Y(q.pivot.y);
      if (n === 5) {
        const r = (q.spawn.x - q.pivot.x) * scale;
        c.setLineDash([5, 6]);
        dot(cx, cy, r, null, grey, pen);
        c.setLineDash([]);
        label(cx - r - font * 1.6, cy, 'Q', red, font * 1.1);
        label(cx + r + font * 1.6, cy, 'P');
        dot(cx - r, cy, 4, red);
        if (!now) {
          arrow(cx + r, cy - R, cx + r - 12, cy - R - 34);
          if (model.interactive) {
            const reach = Math.max(14, R) + Math.min(47, scale * 1.1);
            for (let i = 0; i < 8; i++) {
              const x = cx + reach * Math.cos(i * tau / 8);
              const y = cy - r - reach * Math.sin(i * tau / 8);
              line(cx, cy - r, x, y, '#bbb7af', pen, [3, 5]);
              dot(x, y, 4.5, white, grey);
            }
          } else arrow(cx, cy - r, cx - 32, cy - r, grey);
          dot(cx, cy - r, 5, red);
          impulse(cx, cy - r, a.dir * tau / 8, Math.min(47, scale * 1.1));
        }
      }
      if (n === 9) {
        speedPlot();
        const qy = Y(3), m = trial.world.magnets[0], mx = X(m.x), my = Y(m.y);
        c.beginPath();
        c.arc(cx, cy, 3.2 * scale, tau / 4, tau / 2);
        c.strokeStyle = grey;
        c.setLineDash([5, 6]);
        c.lineWidth = pen;
        c.stroke();
        c.setLineDash([]);
        line(cx, cy, cx, qy, grey, pen, [4, 6]);
        label(cx + Math.max(38, R + font * 0.8), qy, 'Q', red, font);
        line(X(0.5), my + 23, cx, my + 23, grey, 1.5, [5, 7]);
        for (const d of [27, 36]) {
          c.beginPath();
          c.arc(mx, my, d, Math.PI * 1.2, Math.PI * 1.8);
          c.strokeStyle = red;
          c.lineWidth = 1.4;
          c.stroke();
        }
        const horseshoe = [[mx - 13, my - 6], [mx - 13, my + 10], [mx - 7, my + 16],
          [mx + 7, my + 16], [mx + 13, my + 10], [mx + 13, my - 6]];
        path(horseshoe, ink, 11);
        path(horseshoe, white, 7.2);
        for (const dx of [-13, 13]) line(mx + dx, my - 8, mx + dx, my - 2, red, 10);
        if (!now) guide(mx, my + 23, 7);
      }
      const end = B ?? q.pivot;
      line(X(end.x), Y(end.y), X(A.x), Y(A.y), ink, 6);
      line(X(end.x), Y(end.y), X(A.x), Y(A.y), '#e0dfdb', 2.6);
      if (n === 4) {
        if (!now) {
          for (const hole of Puzzles.controls[4][0].values)
            dot(X(q.second.x + hole), cy, 4.5, white, ink, 1.5);
          label(cx, cy + font * 1.55, 'O', red);
          label(X(4), cy + font * 3, '3 m');
        }
        const angle = now?.turn ?? 0;
        const px = X(A.x), py = Y(A.y);
        arrow(px, py, px - Math.sin(angle) * 59, py - Math.cos(angle) * 59);
        if (!now) label(px + font, py - 51, '6 N', ink, font, 'left');
      } else label(cx + font, cy - font, 'O');
      pivot(cx, cy, n === 4);
    }
    if (compare && n !== 9 && (n !== 6 || !now || now.done)) track(compare, true);
    if (now) track(trial, false);
    if (n === 9 && peakIndex != null && trial.tick >= peakIndex && peakIndex < trial.end - 2) {
      const top = trial.poses[peakIndex], px = X(top.x), py = Y(top.y);
      const x = Math.max(3 * font, px - font * 3.9);
      line(x + 7, py, px, py, red, pen * 0.8);
      dot(px, py, 6, red);
      label(x, py, '최고', red, font, 'right');
    }
    if (now?.hits && n !== 10) {
      for (const hit of now.hits) dot(X(hit.x), floor, 4, red);
    }
    if (n === 6 && now?.done && compare) {
      const top = (record) => record.poses.reduce((best, p) =>
        p.hits.length === 1 && (!best || best.y < p.y) ? p : best, null);
      const old = top(compare), current = top(trial);
      if (old && current && Puzzles.same(old.y, current.y)) {
        const left = X(old.x), right = X(current.x), y = Y(current.y);
        line(left, y, right, y, grey, pen, [4, 6]);
        dot(left, y, 4, grey);
        dot(right, y, 4, red);
        label((left + right) / 2, y - font, '같은 높이 ' + Margin.fmt(current.y) + ' m', red);
      } else {
        for (const p of [old, current]) if (p) {
          const color = p === current ? red : grey;
          const offset = old && current && Math.abs(Y(old.y) - Y(current.y)) < 1.4 * font ?
            (p === old ? -2 : 2) * font : 0;
          dot(X(p.x), Y(p.y), 4, color);
          label(X(p.x) + offset, Y(p.y) - font, Margin.fmt(p.y) + ' m', color);
        }
      }
    }
    if (n === 10) {
      for (const [id, mark] of Object.entries(now?.landings ?? {})) {
        const px = X(mark.x);
        dot(px, floor, 5, red);
        label(px + (id === 'A' ? -1 : 1) * font * 0.7, floor - font * 0.85, id, red);
      }
    }
    if (n !== 3) for (const p of bodies) {
      if (now?.landings?.[p.id]) continue;
      const mass = p.id === 'A' ? q.m : q.second?.m;
      const name = !now && [2, 4, 10].includes(n) ? p.id + '  ' + mass + ' kg' : p.id;
      const side = n === 4 && !now ? (p.id === 'A' ? 1 : -1) * font * 2.85 : 0;
      const dy = side ? 0 : n === 5 ? font * 1.8 : -Math.max(R, 11) - font * 0.82;
      sphere(p, p.id, name, dy, side);
    }
    if (trial.kick && n !== 5 && !now) {
      const p = trial.kick.target === 'A' ? A : B;
      const x = X(p.x), y = Y(p.y);
      if (n === 2) {
        const h = y - R - font * 2.35;
        label(x, h, Margin.fmt(a.when) + '초', red);
        arrow(x + font * 1.8, h, x + font * 4.2, h, red, pen * 2);
        guide(x + font * 4.2, h, 6);
      } else {
        const left = n === 10;
        const u = left ? X(-1) : X(0.75);
        const z = left ? u - 57 : u + 57;
        arrow(u, Y(3.25), z, Y(3.25), red, 3.5);
        label((u + z) / 2, Y(3.25) + font * 1.15, Margin.fmt(a.when) + '초', red);
      }
    }
    if (pendingKick) {
      const p = trial.at(pendingKick.target);
      const x = X(p.x), y = Y(p.y), r = Math.max(R, compact ? 12 : 10) + 5;
      dot(x, y, r, null, red, pen);
      const right = pendingKick.jx > 0;
      const py = n === 2 ? y - r - font * 1.65 : y + r + font * 1.4;
      line(x, y + (n === 2 ? -r : r), x, py, red, pen, [4, 4]);
      arrow(x, py, x + (right ? 64 : -64), py, red, pen * 2.1);
      if (n !== 2) label(x, py + font, Margin.fmt(t) + '초', red);
    }
    const kick = trial.kick;
    if (now?.kickUsed && kick && t - kick.tick * Physics.dt < 0.2) {
      const p = trial.at(kick.target, trial.poses[kick.tick]);
      impulse(X(p.x), Y(p.y), Math.atan2(kick.jy, kick.jx));
    }
    const hit = now?.lastContact;
    if (hit && !pendingKick && !sheet && !(model.interactive && now.done) && hit.approach > 0.2 && t - hit.t < 0.13) {
      const px = X(hit.x), py = Y(hit.y), r = 11 + (t - hit.t) * 100;
      for (let j = 0; j <= 8; j++) {
        const alpha = j * tau / 9, x = Math.cos(alpha), y = Math.sin(alpha);
        line(px + r * x, py + r * y, px + 1.6 * r * x, py + 1.6 * r * y, red, 2.5);
      }
    }
    c.restore();

    // Pointer coordinates are normalised to the canvas client rectangle.
    // Every gesture also has an equivalent labelled form control.
    return (fx, fy) => {
      const x = (fx * W - X(0)) / scale, y = (Y(0) - fy * H) / scale;
      const set = (key, z) => {
        const values = Puzzles.controls[n].find((control) => control.key === key).values;
        return [key, values.reduce((v, u) => Math.abs(u - z) < Math.abs(v - z) ? u : v)];
      };
      switch (n) {
        case 1: return ['surface', y > 2.5 ? 0 : 1];
        case 2: return ['ball', x < (A.x + B.x) / 2 ? 0 : 1];
        case 3: return pickWeight?.(fx, fy);
        case 4: return set('arm', x - q.second.x);
        case 5: {
          const dx = x - q.pivot.x, dy = y - (q.pivot.y + q.spawn.x - q.pivot.x);
          const distance = Math.hypot(dx, dy) * scale;
          if (distance < 11 || distance > 155) return null;
          return ['dir', (Math.round(8 * Math.atan2(dy, dx) / tau) + 8) % 8];
        }
        case 7: return set('offset', x + 4);
        case 8: return set('distance', (x - q.spawn.x) * Math.sqrt(0.75) - (y - q.spawn.y) * 0.5 - rad);
        case 9: return set('position', q.pivot.x - x);
        default: return null;
      }
    };
  }
  return { draw };
})();
