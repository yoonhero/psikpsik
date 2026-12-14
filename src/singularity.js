// A break in the paper. Everything up to the last inward spiral is
// parameterised by the experiment clock, including the direction of time.
const Singularity = (() => {
  const stage = $('#sink'),
    bench = $('#workbench'),
    ctx = stage.getContext('2d', { alpha: false });
  const { hash } = Engravings,
    TAU = Math.PI * 2;
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (lo, hi, x) => {
    const v = clamp((x - lo) / (hi - lo), 0, 1);
    return v * v * (3 - 2 * v);
  };
  const circle = (x, y, r) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  };
  const fade = (x, y, r, colours) => {
    const f = ctx.createRadialGradient(x, y, 0, x, y, r);
    for (const [step, col] of colours) f.addColorStop(step, col);
    ctx.fillStyle = f;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  let shot = null,
    idle = 0;
  function clear() {
    if (!shot) return;
    cancelAnimationFrame(idle);
    shot = null;
    idle = 0;
    stage.hidden = true;
    bench.classList.remove('falling');
    $('#bench').inert = $('#labHead').inert = false;
    $('#filmline').style.removeProperty('--negative');
    stage.width = stage.height = 1;
  }
  function setup(state, W, H) {
    const s = state.sky,
      trigger = run.at(s.id);
    const center = Debris.point(trigger);
    const dpr = Math.min(2, devicePixelRatio, Math.sqrt(2700000 / (W * H)));
    const viewport = $('#filmline').getBoundingClientRect();
    stage.width = Math.round(W * dpr);
    stage.height = Math.round(H * dpr);
    const compact = W / H < 0.9;
    const size = Math.min(W * (compact ? 0.247 : 0.16), H * 0.218);
    const frame = (shot = {
      W,
      H,
      dpr,
      size,
      compact,
      epoch: s.entered,
      ox: clamp(center.x, 0, W),
      oy: clamp(center.y, 0, H),
      radius: clamp(Physics.radius * Plate.ppm, 4, size * 0.6),
      floor: Math.min(H, viewport.top || H),
      quiet: reduced(),
      age: 0,
      id: s.id,
    });
    // Reset focus without taking ownership of the transport or its slider.
    bench.classList.add('falling');
    $('#bench').inert = $('#labHead').inert = true;
    Horizon.prepare().then(() => {
      if (shot === frame && frame.ink) paint(frame, frame.age);
    });
    Debris.collect(W, H, s).then((ink) => {
      if (shot !== frame) return;
      frame.ink = ink;
      for (const [i, o] of ink.pieces.entries()) {
        const dx = o.x - frame.ox,
          dy = o.y - frame.oy,
          seed = hash(i + 7);
        const d = Math.hypot(dx, dy) / Math.hypot(W, H);
        const when = d * 1.2 + seed * (o.kind === 'paper' ? 0.09 : 0.26);
        const hardware = o.kind === 'device' || o.kind === 'tool' || o.kind === 'ball';
        o.open = 0.12 + when;
        o.end = 2.59 + d * 2.7 + seed * (o.kind === 'paper' ? 0.21 : 0.56) + (hardware ? 0.5 : 0);
        o.roll = hash(i + 116) - 0.5;
      }
      stage.hidden = false;
      paint(frame, frame.age);
    });
  }
  function grid(q, t, cx, cy, r, amount) {
    if (!amount) return;
    const { W, H } = q;
    ctx.strokeStyle = '#4a4946';
    ctx.globalAlpha = amount;
    ctx.lineWidth = 0.78;
    const pitch = Math.max(24, Math.min(W, H) * 0.058);
    const n = Math.ceil(Math.hypot(W, H) / pitch);
    ctx.beginPath();
    for (let i = -n; i <= n; i++) {
      for (let axis = 0; axis < 2; axis++) {
        for (let j = -n * 2; j <= n * 2; j++) {
          const x = (axis ? i : j * 0.5) * pitch,
            y = (axis ? j * 0.5 : i) * pitch;
          const d = Math.hypot(x, y);
          const bend = Math.atan2(y, x) + (t * 0.44) / (1 + (d / (r * 2.25)) ** 2);
          const v = d * (1 - 0.72 * Math.exp(-d / (1.85 * r)));
          const X = cx + v * Math.cos(bend),
            Y = cy + v * Math.sin(bend);
          if (j === -n * 2) ctx.moveTo(X, Y);
          else ctx.lineTo(X, Y);
        }
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  function paper(q, t, cx, cy, R, front) {
    if (!q.ink || t > 6.7) return;
    const { stamp, night, pieces } = q.ink;
    const zoom = ease(0.1, 2, t);
    const bx = lerp(q.ox, cx, 0.46),
      by = lerp(q.oy, cy, 0.46);
    for (const o of pieces) {
      if (t >= o.end) continue;
      const u = clamp((t - o.open) / (o.end - o.open), 0, 1);
      const dx = o.x + bx - q.ox - cx,
        dy = o.y + by - q.oy - cy;
      const distance = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      const swirl = q.quiet ? 0 : (1.43 + o.roll) * u * u + 4.2 * u ** 5;
      const theta = a + swirl;
      const r = (1 - 0.09 * zoom) * distance * Math.max(0, 1 - u * u) ** 0.59;
      const vanishing = ease(0.76, 1.13, r / Math.max(2, R));
      if (!vanishing) continue;
      const x = cx + r * Math.cos(theta);
      const y = cy + r * Math.sin(theta) * (1 - 0.28 * u * u);
      const roll = swirl * (1 + o.roll * 0.48) + o.roll * zoom * 0.14;
      const squeeze = Math.max(0.09, 1 - 0.86 * u ** 3);
      const k = (0.94 + 0.06 * (1 - zoom)) * (0.28 + 0.72 * vanishing);
      const print = front > r * 1.17 ? night : stamp;
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = vanishing;
      ctx.rotate(roll);
      ctx.transform(k / squeeze ** 0.25, 0, k * u * u * 0.19, k * squeeze, 0, 0);
      ctx.drawImage(print, o.sx, o.sy, o.sw, o.sh, -o.w * 0.5, -o.h * 0.5, o.w, o.h);
      ctx.restore();
    }
  }
  function stars(q, t, cx, cy, r, opacity) {
    if (!opacity) return;
    const reach = Math.hypot(q.W, q.H) * 0.79;
    const count = q.compact ? 980 : 1730;
    const drive = q.quiet ? 0 : t;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#fff';
    ctx.globalAlpha = opacity;
    for (let i = 0; i < count; i++) {
      const d = reach * Math.sqrt(hash(i + 25));
      const z = Math.hypot(d, r * 1.05);
      const lens = 1 - d / z;
      const a = i * 2.4 + drive * (0.007 + 0.067 * lens);
      const x = z * Math.cos(a),
        y = z * Math.sin(a);
      if (Math.abs(x) > q.W * 0.8 || Math.abs(y) > q.H * 0.9) continue;
      const radius = 0.33 + 1.24 * hash(i + 121) ** 4;
      ctx.globalAlpha =
        opacity * (0.18 + 0.8 * hash(i + 371)) * (0.88 + 0.12 * Math.sin(i * 46 + drive * 1.46));
      if (lens > 0.32) {
        ctx.beginPath();
        ctx.arc(0, 0, z, a - 0.001, a + 0.0025 + lens ** 3 * 0.061);
        ctx.lineWidth = radius * 0.93;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
      } else if (i % 73 === 0) {
        ctx.beginPath();
        ctx.moveTo(x, y - 4);
        ctx.lineTo(x + 0.7, y - 0.5);
        ctx.lineTo(x + 3, y);
        ctx.lineTo(x + 0.7, y + 0.5);
        ctx.lineTo(x, y + 4);
        ctx.lineTo(x - 0.7, y + 0.5);
        ctx.lineTo(x - 3, y);
        ctx.lineTo(x - 0.7, y - 0.5);
        ctx.fill();
      } else ctx.fillRect(x, y, radius, radius);
    }
    ctx.restore();
  }
  function streaks(q, t, x, y, R, day) {
    const strength = ease(0.28, 1.26, t) * (1 - ease(4.5, 6.35, t));
    if (!strength || q.quiet) return;
    const max = Math.hypot(q.W, q.H);
    ctx.save();
    ctx.translate(x, y);
    for (let i = 0; i < 126; i++) {
      const a = hash(i + 35),
        v = (t * (0.14 + a * 0.14) + hash(i + 336)) % 1;
      const h = 1 - v * v;
      const d = R + h * max * (0.26 + hash(i + 214) * 0.48);
      const phi = i * 2.537 + t * 0.063 + 1.83 * v ** 3;
      const x = d * Math.cos(phi),
        y = d * Math.sin(phi);
      const length = d * (0.016 + 0.13 * hash(i + 88)) * v;
      const angle = phi - 1.12 * v * v;
      ctx.strokeStyle = day ? '#202021' : '#fff';
      ctx.globalAlpha = strength * (0.1 + 0.75 * a) * Math.sin(Math.PI * v);
      ctx.lineWidth = 0.43 + a * 0.73;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(
        x + Math.cos(angle) * length * 0.5,
        y + Math.sin(angle) * length * 0.5,
        x + Math.cos(angle - 0.12 * v) * length,
        y + Math.sin(angle - 0.12 * v) * length,
      );
      ctx.stroke();
    }
    ctx.restore();
  }
  function disk(t, x, y, R, tilt, dark) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    // The clear photon rim is an engraving accent. The primary and
    // secondary images of the gas come from the light-path lookup.
    const gas = ease(0.46, 2.4, t);
    ctx.fillStyle = '#030305';
    circle(0, 0, R);
    if (gas && Horizon.ready) {
      const image = Horizon.expose(t);
      ctx.globalAlpha = gas;
      ctx.drawImage(image, -6 * R, -2.5 * R, R * 12, 5 * R);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.27 * gas;
      ctx.drawImage(Horizon.glow, -6.03 * R, -2.51 * R, R * 12.06, 5.02 * R);
      ctx.globalAlpha = 0.11 * gas;
      ctx.drawImage(Horizon.glow, -6.32 * R, -2.76 * R, R * 12.64, 5.52 * R);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 0.86 * gas;
    ctx.strokeStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, 0, R, Math.PI + 0.12, TAU - 0.12);
    ctx.lineWidth = Math.max(0.43, R * 0.004);
    ctx.stroke();
    if (!dark) {
      ctx.strokeStyle = '#101010';
      ctx.globalAlpha = 0.8 * (1 - gas);
      for (let k = 1; k < 8; k++) {
        ctx.beginPath();
        ctx.ellipse(0, 0, R * (1 + 0.32 * k), R * (0.21 + 0.014 * k), -0.25, k * 0.16, Math.PI * 1.7);
        ctx.lineWidth = k % 3 ? 1 : 0.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  function note(q, t, cx, cy, r) {
    if (t < 5.35 || t > 8.65) return;
    const line = '쌤, 저 한 장만 더 주세요.';
    const size = clamp(q.W / 32, 23, 38);
    ctx.save();
    ctx.font = '400 ' + size + 'px Writing';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    const full = ctx.measureText(line).width;
    const left = Math.min(q.W - full - 22, q.W * 0.69 - full * 0.37);
    const top = q.compact
      ? Math.min(q.floor - 28, cy + Math.min(r * 2.74, 0.34 * q.H))
      : Math.min(q.floor - 37, cy + Math.min(r * 1.8, 0.28 * q.H));
    for (let i = 0; i < line.length; i++) {
      const appear = ease(5.35 + i * 0.062, 5.5 + i * 0.062, t);
      const u = ease(7.27 + 0.036 * i, 8.01 + 0.036 * i, t);
      if (!appear || u >= 1) continue;
      const x = left + ctx.measureText(line.slice(0, i)).width;
      const dx = x - cx,
        dy = top - cy - (x - left) * 0.095;
      const a = Math.atan2(dy, dx) + 1.96 * u * u;
      const d = Math.hypot(dx, dy) * (1 - u ** 1.4);
      ctx.save();
      ctx.translate(cx + d * Math.cos(a), cy + d * Math.sin(a));
      ctx.rotate(-0.095 + u * 1.98);
      ctx.scale(1 + u * 0.8, 1 - u * 0.87);
      ctx.globalAlpha = appear * ease(r * 0.96, r * 1.26, d);
      ctx.shadowColor = '#000';
      ctx.shadowBlur = 6;
      ctx.strokeStyle = '#000a';
      ctx.lineWidth = 2.5;
      ctx.strokeText(line[i], 0, 0);
      ctx.fillText(line[i], 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
  function paint(q, t) {
    const { W, H, ox, oy, dpr, size, quiet } = q;
    const travel = ease(0, quiet ? 0.38 : 2.65, t);
    const cx = lerp(ox, W * 0.5, travel),
      cy = lerp(oy, Math.min(0.46 * H, 0.55 * q.floor), travel);
    const arrive = ease(0, 2.1, t),
      approach = ease(1.55, 5.05, t);
    const breathe = quiet ? 0 : 0.016 * Math.sin(t * 0.67) * approach;
    const pullBack = ease(4.64, 8.16, t);
    const r = lerp(
      q.radius,
      size * (0.29 + 0.83 * approach - (q.compact ? 0.31 : 0.42) * pullBack + breathe),
      arrive,
    );
    const tilt = quiet
      ? -0.21
      : -0.11 - 0.18 * ease(0.8, 5, t) + 0.058 * Math.sin(0.55 * t) + 0.146 * pullBack;
    const dark = ease(1.42, 3.75, t);
    const field = Math.hypot(W, H);
    const front = r * (1.58 + 1.82 * arrive) + field * dark;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = t >= 3.75 ? '#040407' : '#fff';
    ctx.fillRect(0, 0, W, H);
    if (t < 3.75)
      fade(cx, cy, front, [
        [0, '#030305'],
        [0.42, '#08080a'],
        [0.63, '#141418f0'],
        [0.78, '#262629cc'],
        [1, '#5550'],
      ]);
    else
      fade(cx, cy, field * 0.55, [
        [0, '#0e0e11'],
        [0.68, '#040405'],
        [1, '#010101'],
      ]);
    if (!quiet) grid(q, t, cx, cy, r, 0.42 * ease(0.1, 0.8, t) * (1 - ease(1.7, 3, t)));
    stars(q, t, cx, cy, r, ease(1.65, 3.66, t));
    streaks(q, t, cx, cy, r, t < 2.45);
    paper(q, t, cx, cy, r, front);
    disk(t, cx, cy, r, tilt, t > 2.4);
    note(q, t, cx, cy, r);
    if (t > 1.6) {
      const strength = ease(1.6, 2.55, t);
      const v = ctx.createLinearGradient(0, q.floor - 55, 0, q.floor + 28);
      v.addColorStop(0, '#01010400');
      v.addColorStop(1, 'rgba(1,1,3,' + 0.92 * strength + ')');
      ctx.fillStyle = v;
      ctx.fillRect(0, q.floor - 55, W, H - q.floor + 55);
    }
    $('#filmline').style.setProperty('--negative', ease(1.98, 2.24, t));
  }
  function show(state) {
    const W = innerWidth,
      H = innerHeight;
    const s = state.sky;
    if (!shot || shot.W !== W || shot.H !== H || shot.epoch !== s.entered || shot.id !== s.id) {
      clear();
      Plate.frame(state, run.visibleTrace, true);
      setup(state, W, H);
    }
    const q = shot;
    q.age = state.t - s.entered;
    if (q.ink) paint(q, q.age);
    if (!state.done || q.quiet || idle) return;
    const start = performance.now();
    let last = start;
    const drift = (now) => {
      if (shot !== q || !run.sim?.sky?.ink || !run.sim?.done) {
        idle = 0;
        return;
      }
      if (now - last > 40) {
        paint(q, q.age + ((now - start) / 1000) * 0.46);
        last = now;
      }
      idle = requestAnimationFrame(drift);
    };
    idle = requestAnimationFrame(drift);
  }
  return {
    show,
    clear,
    get visible() {
      return !!shot;
    },
  };
})();
