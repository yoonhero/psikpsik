// Reveal the curvature of the very same sheet, then let the viewer go back
// down to any metre of the trajectory. The playhead drives every effect.
const Sky = (() => {
  const chart = $('#skyChart'),
    plate = $('#plate');
  const n = (x) => +x.toFixed(2),
    tau = 2 * Math.PI;
  const lerp = (a, b, t) => a + (b - a) * t;
  function ease(x) {
    const t = clamp(x, 0, 1);
    return t * t * (3 - 2 * t);
  }
  const move = (x, y, d, extra = '') => `<g transform="translate(${n(x)} ${n(y)}) ${extra}">${d}</g>`;
  const draw = (key, x, y, k = 1, more = '') =>
    move(x, y, `<use href="#${key}"/>`, `scale(${+k.toFixed(4)}) ${more}`);
  const pen = (d, w = 1.3, attr = '') =>
    `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" ${attr}/>`;
  const text = (x, y, caption, c = '') => `<text x="${n(x)}" y="${n(y)}" class="${c}">${caption}</text>`;
  const dotted = 'stroke-dasharray="4 5"',
    red = 'style="color:var(--red)"',
    head = 'marker-end="url(#fineHead)"';
  let W,
    H,
    narrow,
    view,
    customRate = null;
  let plot, zoom;
  function layout() {
    const a = chart.clientHeight / Math.max(1, chart.clientWidth);
    narrow = a > 0.74;
    W = narrow ? 576 : 920;
    H = clamp(W * a, 384, 850);
    chart.setAttribute('viewBox', `0 0 ${W} ${H}`);
    if (!plot) {
      chart.innerHTML = Engravings.definitions();
      plot = $('#plot');
    }
  }
  function underBall(p) {
    const v = Plate.localPoint(p),
      a = $('#board').getScreenCTM();
    return new DOMPoint(v.x, v.y).matrixTransform(a).matrixTransform(chart.getScreenCTM().inverse());
  }
  function viewpoint(s, p, m, o, age) {
    const x = p.x - s.cx,
      y = p.y - s.cy,
      d = m ? delta(p, m) : Infinity;
    m ??= p; // No lunar camera target in a two-body experiment.
    const R = Orbit.earth, L = Orbit.lunar;
    const reach = R * 1.25, gap = Math.max(R * 0.4, o.r * 0.16);
    const top = Math.max(reach, y + gap),
      bottom = Math.max(reach, -y + gap);
    const left = Math.max(reach, -x + gap * 1.35),
      right = Math.max(reach, x + gap * 1.35);
    const moon = ease((7.5 - d / L) / 5.7);
    let k = Math.min((W - 100) / (left + right), (H - 40) / (top + bottom));
    let cx = s.cx + (right - left) * 0.5,
      cy = s.cy + (top - bottom) * 0.5;
    if (o.apo < 5 * R && o.peri > 0.8 * R) {
      // Frame the whole ellipse, including its far side when the ball comes
      // back to the start. Blend out for an elongated or suborbital arc.
      const a = (o.apo + o.peri) * 0.5,
        b = Math.sqrt(o.apo * o.peri);
      const nx = Math.cos(o.axis),
        ny = Math.sin(o.axis);
      const sx = Math.hypot(a * nx, b * ny),
        sy = Math.hypot(a * ny, b * nx);
      const weight = ease((5 - o.apo / R) / 2) * ease((o.peri / R - 0.8) / 0.18);
      k = lerp(k, Math.min((W - 152) / (2 * sx), (H - 96) / (2 * sy)), weight);
      cx = lerp(cx, s.cx - a * o.e * nx, weight);
      cy = lerp(cy, s.cy - a * o.e * ny, weight);
    }
    // Start on the marble and reveal the round horizon. A lunar encounter
    // pulls the focus across without a cut, including on a grazing miss.
    const km = Math.min(125 / L, (H - 97) / Math.max(2.9 * L, d * 1.49), (W - 120) / Math.max(3 * L, d * 1.49));
    const px = lerp(W / 2 + (p.x - cx) * k, W / 2 + (p.x - m.x) * km * 0.66, moon);
    const py = lerp(H / 2 - (p.y - cy) * k, H / 2 + 10 - (p.y - m.y) * km * 0.66, moon);
    k = lerp(k, km, moon);
    const t = ease(age / 1.46);
    let u = px,
      v = py;
    if (t < 1) {
      const start = underBall(p);
      u = lerp(start.x, px, t);
      v = lerp(start.y, py, t);
      const printScale = Plate.ppm / chart.getScreenCTM().a;
      k = Math.exp(lerp(Math.log(printScale), Math.log(k), t));
    }
    const X = (x) => n(u + (x - p.x) * k),
      Y = (y) => n(v - (y - p.y) * k);
    const at = (x, y) => ({ x: p.x + (x - u) / k, y: p.y - (y - v) / k });
    return { k, moon, X, Y, at, px: X(p.x), py: Y(p.y), ex: X(s.cx), ey: Y(s.cy), mx: X(m.x), my: Y(m.y) };
  }
  function prediction(s, o) {
    if (s.satelliteMu || !Number.isFinite(o.apo) || o.e > 0.995 || o.apo > 40 * Orbit.earth) return '';
    const a = (o.peri + o.apo) / 2,
      b = Math.sqrt(o.peri * o.apo);
    const dx = -a * o.e * Math.cos(o.axis),
      dy = -a * o.e * Math.sin(o.axis);
    return move(
      view.X(s.cx + dx),
      view.Y(s.cy + dy),
      `<ellipse rx="${n(a * view.k)}" ry="${n(b * view.k)}" stroke="#676767" fill="none" stroke-width="1.2" ${dotted}/>`,
      `rotate(${n((-o.axis * 180) / Math.PI)})`,
    );
  }
  function trail(s) {
    const k = level.balls.findIndex((b) => b.id === s.id) * 2;
    const end = run.sim.pathCount,
      stride = Math.max(1, Math.ceil(end / 480)),
      start = level.balls[k / 2];
    let d = `M${view.X(start.x)} ${view.Y(start.y)}`;
    for (let i = 0; i < end; i += stride) {
      const point = run.path[i];
      d += `L${view.X(point[k])} ${view.Y(point[k + 1])}`;
    }
    d += `L${view.px} ${view.py}`;
    return (
      pen(d, 2.1, 'stroke-linejoin="round"') + pen(d, 4.3, 'stroke-dasharray=".1 22" stroke-linecap="round"')
    );
  }
  function worlds(s, m, o, age) {
    const { ex, ey, mx, my, px, py, moon, k } = view;
    const r = Orbit.earth * k,
      rm = Orbit.lunar * k;
    let art = '';
    if (ex + r >= -24 && ex - r <= W + 24 && ey + r >= -24 && ey - r <= H + 24) {
      if (m) art += `<circle cx="${ex}" cy="${ey}" r="${n(Orbit.distance * k)}" stroke="#aaa" stroke-dasharray="8 5 2 5" fill="none"/>`;
      art += pen(`M${px} ${py}L${ex} ${ey}`, 1, dotted);
      // A close-up horizon keeps the paper's line weight. Reveal the
      // engraved globe as there is room to resolve its coast and hatching.
      const detail = 1 - ease((r - W * 0.34) / (W * 0.32));
      const interior = Math.max(0.01, (r - Math.min(10, r * 0.062)) / 100);
      if (detail < 1) {
        const limb = lerp(r, interior * 102.8, detail);
        const circle = `cx="${ex}" cy="${ey}" r="${n(limb)}"`;
        art += `<g opacity="${1 - detail}"><circle ${circle} fill="#fff" stroke="currentColor" stroke-width="1.7"/><circle ${circle} fill="url(#ocean)" opacity=".63"/></g>`;
      }
      if (detail > 0) art += `<g opacity="${detail}">${draw('worldPrint', ex, ey, interior)}</g>`;
      if (age > 1 && moon < 0.5) {
        art += text(ex, ey + 6, '지구', 'planetName');
        if (r > 44) {
          const tick = n(ey - r);
          art += pen(`M${ex - 11} ${tick}h22m-11-6v14`, 1.5);
        }
      }
    }
    if (m && mx + rm >= -30 && mx - rm <= W + 30 && my + rm >= -30 && my - rm <= H + 30) {
      art += draw('lunarPrint', mx, my, rm / 68);
      if (moon > 0.5) {
        const az = mx > W - 150 ? -1 : 1;
        const side = mx + az * (rm * 0.79 + 41),
          up = my - rm * 0.68 - 29;
        art += pen(`M${mx + az * rm * 0.67} ${my - rm * 0.68}L${side} ${up}h${az * 43}`, 1.2);
        art += text(side + az * 21, up - 9, '달', 'caption');
        if (moon > 0.86) {
          art += move(mx - rm * 0.5, my - rm * 0.85, '<use href="#smallRabbit"/>', 'scale(.61) rotate(-28)');
          if (s.result === 'moon') {
            art += move(mx + rm * 0.15, my - rm * 0.975, '<use href="#moonFlag"/>', 'rotate(8)');
            art += `<g tabindex="0" role="button" aria-label="달 표면에서 실험" data-landing><title>달 표면　g = 1.62 m/s²</title>
              <circle cx="${mx}" cy="${my}" r="${rm + 5}" fill="transparent"/><rect x="${mx + rm * 0.12}" y="${my - rm - 60}" width="55" height="74" fill="transparent"/></g>`;
          }
        }
      } else if (mx > 28 && my > rm + 34 && mx < W - 28 && my < H - 28)
        art += text(mx, my - rm - 9, '달', 'caption');
    }
    return art;
  }
  function offworldBall(s, p, o, age) {
    const { px, py } = view,
      turn = (Math.atan2(-p.vy, p.vx) * 180) / Math.PI;
    const open = o.energy < 0 && o.peri > Orbit.earth - 1 ? ease((Math.abs(s.sweep) - Math.PI) / 0.84) : 0;
    let part = '';
    if (open > 0) part += move(0, 0, '<use href="#aerials"/>', `scale(${0.92 * open} ${open})`);
    const ballScale =
      age >= 1.05
        ? 1
        : lerp(
            (Plate.radius * $('#board').getScreenCTM().a) / (9.2 * chart.getScreenCTM().a),
            1,
            ease(age / 1.05),
          );
    if (!open && !s.result) part += pen(`M12 0H${clamp(Math.hypot(p.vx, p.vy) * 1.15, 24, 72)}`, 1.7, head);
    if (s.result === 'return') {
      part += pen('M-14-7Q-32 8-6 13C21 20 24-14 2-14Q-9-14-18-5', 2.3, red);
    }
    if (s.result === 'escape' || (o.outbound && o.r > 5 * Orbit.earth)) {
      part += '<path fill="#111" d="M-12-4L-87-7-47-2ZM-15 3-113 8-42 6ZM-17 1-71 0-29-2Z"/>';
    }
    const left = px > W - 75 || (p.vx > 0 && px > 115);
    let lx = left ? -20 : 20,
      ly = py < 45 ? 30 : -16;
    if (view.moon > 0.58) ly = py > view.my ? 32 : -18;
    const ball = draw('skyBall', px, py, ballScale);
    return move(px, py, part, `rotate(${n(turn)})`) + ball + text(px + lx, py + ly, p.id, 'tag');
  }
  function littleMarks() {
    let art = '';
    for (const b of run.points()) {
      if (run.sim.sky.id === b.id) continue;
      const x = view.X(b.x),
        y = view.Y(b.y);
      if (x < 0 || y < 0 || x > W || y > H || Math.hypot(x - view.px, y - view.py) < 18) continue;
      art += draw('skyBall', x, y, 0.62) + text(x + 12, y - 11, b.id, 'tag');
    }
    for (const key of ['lines', 'springs', 'magnets', 'fans']) {
      for (const item of run.world[key]) {
        const p = key === 'lines' ? Objects.bounds([{ item: Physics.pose(item, run.sim), key }]) : item;
        const x = view.X(p.x),
          y = view.Y(p.y);
        if (x < 0 || x > W || y < 0 || y > H) continue;
        art += move(
          x,
          y,
          `<circle r="5.8" fill="white" stroke="var(--red)" stroke-width="1.4"/><circle r="1.8" fill="var(--red)"/>`,
        );
      }
    }
    return art;
  }
  // The last few centimetres of the drawing tear open on an unbound path.
  function tear(p, o) {
    if (!o.outbound || o.r < 5 * Orbit.earth) return '';
    const f = ease(o.r / Orbit.earth - 5);
    const az = (Math.atan2(-p.vy, p.vx) * 180) / Math.PI;
    const d =
      'M-5-44L1-28 8-30 4-20 13-14 11-9 17 0 11 7 13 18 4 15 7 31 1 28 -4 49 -7 23 -14 14 -10 8 -18 5 -12-12 -16-18 -9-19Z';
    return move(
      view.px,
      view.py,
      `<path d="${d}" fill="#1b1b1b" stroke="#111" stroke-width="1"/>
       <path d="M-5-44L1-28 8-30 4-20 13-14 11-9 17 0 11 7 13 18 4 15 7 31 1 28 -4 49 21 19 28 22 25 8 38 2 27-7 30-17 17-16Z" fill="white" stroke="#111"/>
       <path d="M-5-44L1-28 4-20 13-14 11-9 17 0 11 7 13 18 7 31 1 28 -4 49 21 19 18-11Z" fill="url(#hatch)"/>` +
        pen('M-4-43l2-18m-7 94-10 9M-11-29l-13-10M21 28l6 7m9-63 8-7M37 16l6 2', 1.2),
      `rotate(${az}) translate(${-f * 46} 0) scale(${f})`,
    );
  }
  function note(s, p, o, age) {
    const { result } = s,
      { moon, px, py, ex, ey } = view,
      turned = Math.abs(s.sweep) / tau;
    const pass = s.closest < Orbit.lunar * 2.5;
    const line =
      result === 'moon'
        ? '선생님, 여기도 지면이에요?'
        : result === 'escape'
          ? pass
            ? '달 옆에서 한 번 꺾였어.'
            : '…뒷장에도 없는데.'
          : result === 'orbit'
            ? '잠깐, 얘 또 온다.'
            : result === 'return'
              ? s.landed
                ? '탁자를 또 맞혔네.'
                : turned > 0.87
                  ? '거의 한 바퀴였는데.'
                  : pass
                    ? '달 옆까지 갔다 왔어?'
                    : '여기부터 다시 재?'
              : result === 'distant'
                ? '종 칠 때까지 안 오네.'
                : moon > 0.8
                  ? s.closest + 1 < Math.hypot(view.mx - px, view.my - py) / view.k
                    ? '아깝다. 스쳤어.'
                    : '설마…'
                  : turned > 0.56 && o.energy < 0
                    ? '안 떨어지는데?'
                    : '';
    const bottom = H - (narrow ? 25 : 26);
    const eq =
      moon > 0.55
        ? 'g = 1.62 m/s²'
        : result === 'orbit'
          ? 'T = ' + decimal(run.sim.t / 60) + ' min'
          : result === 'escape'
            ? s.satelliteMu || s.hasField
              ? 'v = ' + Flight.speed(Math.hypot(p.vx, p.vy))
              : 'v∞ ≈ ' + Flight.speed(Math.sqrt(Math.max(0, 2 * o.energy)))
            : 'vₑ = ' + Flight.speed(o.escape);
    const label =
      moon > 0.55
        ? '달 표면'
        : result === 'orbit'
          ? '한 바퀴 도는 데 걸린 시간'
          : result === 'escape'
            ? s.satelliteMu || s.hasField ? '탈출 확인 시 속력' : '무한히 멀리서의 속력'
            : s.satelliteMu || s.hasField ? '지구 단독 탈출 속력' : '이 위치의 탈출 속력';
    let art = '';
    if (
      moon < 0.35 &&
      age > 0.25 &&
      turned < 0.55 &&
      !(s.satelliteMu && view.mx < 232 && view.my < 85 && view.my > -48) &&
      !(py < 82 && px < 238)
    ) {
      const x = narrow ? 7 : 21;
      const launch = Assembly.node(level, s.id);
      const r0 = Math.hypot(launch.x - s.cx, launch.y - s.cy);
      const initial = Orbit.speeds(s.mu, r0).escape;
      const comparison = !s.satelliteMu && (result === 'escape' || result === 'return' || result === 'distant');
      // A typed 11186 m/s and the exact escape threshold would otherwise
      // both read 11.186 km/s, even though one is still bound to Earth.
      const difference = Math.abs(initial - launch.v);
      const compare = (v) => difference < 1
        ? v.toFixed(difference ? clamp(Math.ceil(-Math.log10(difference)) + 1, 2, 6) : 2) + ' m/s'
        : Flight.speed(v);
      const caption = comparison
        ? text(0, 0, '출발 속력  ' + compare(launch.v), 'legend') +
          text(0, 26, '출발점 탈출 속력  ' + compare(initial), 'legend')
        : text(0, 0, '지구 · 반지름 ' + Flight.length(Orbit.earth), 'premise');
      art += move(x, 26, caption);
    }
    if (age > 0.7 && !(px > W - 160 && py < 76) &&
      run.sim.t - s.entered > (run.tick - s.firstTick) * Physics.dt * 1.01) {
      art += text(W - (narrow ? 112 : 95), 26, '시간 압축', 'legend');
    }
    const left = px >= W / 2 || (px < W / 2 && py < bottom - 70);
    const u = narrow ? 18 : 36;
    if (age > 0.7 && !(py > bottom - 70 && px < u + 165)) {
      art += move(u, bottom, text(0, -26, label, 'legend') + text(0, 0, eq, 'value'));
    }
    if (line) {
      let x = narrow ? W * 0.69 : W - 145,
        y = bottom - 16;
      if (!left && narrow) y = bottom - 48;
      if (px > W - 272 && py > H - 126) y = 58;
      art += move(x, y, text(0, 0, line, 'scrawl'), 'rotate(-5)');
    }
    return art;
  }
  function flight(state, s, p, age) {
    const m = Orbit.moon(s, state.t),
      o = Orbit.conic(s, p);
    o.outbound = s.outbound;
    view = viewpoint(s, p, m, o, age);
    const fade = ease(age / 0.64);
    const dx = n(-p.x * 0.024),
      dy = n(p.y * 0.024);
    // Cross-fade the scenery only. Drawing two balls in two different
    // projections during the transition produced a spurious second trace.
    const stars = `<rect x="-100" y="-100" width="${W + 200}" height="${H + 200}" fill="url(#starsInk)" opacity=".84" transform="translate(${dx % 80} ${dy % 80})"/>`;
    const scenery = stars + prediction(s, o) + worlds(s, m, o, age) + littleMarks() + tear(p, o);
    return `<g opacity="${fade}">${scenery}</g>` + trail(s) + offworldBall(s, p, o, age) + note(s, p, o, age);
  }
  function clear() {
    chart.style.display = 'none';
    chart.setAttribute('aria-hidden', 'true');
    plate.classList.remove('chart', 'beyond');
    $('#diagram').style.opacity = '';
    view = null;
  }
  function reset() {
    Singularity.clear();
    zoom?.cancel();
    clear();
    customRate = null;
  }
  function show(state, track) {
    const s = state.sky,
      cam = Plate.camera;
    // Pinning the camera affects the view only. Lab.watch still honours any
    // explicit choice of which ball to measure.
    if (level.free) Lab.watch(s?.id ?? level.observe);
    if (s?.ink) {
      if (plate.classList.contains('chart')) clear();
      Singularity.show(state);
      return;
    }
    Singularity.clear();
    if (s?.result === 'moon') Flight.unlock();
    const active = s && s.id === Lab.watched && !cam.locked && !(run.editableKick && paused);
    // A start beside the Moon can reach its surface before the zoom ends.
    // Show the complete chart and landing control on the final frame.
    const age = s ? Math.max(s.result ? 1.5 : 0, (run.tick - s.firstTick) * Physics.dt) : 0;
    cam.plan = !!(level.plan || state.planet);
    if (!active) {
      if (plate.classList.contains('chart')) clear();
      plate.classList.toggle('beyond', !!s && !s.ink);
      Plate.frame(state, run.visibleTrace, track);
      Editor.preview();
      return;
    }
    if (!plate.classList.contains('chart')) zoom?.cancel();
    const why =
      s.result === 'moon'
        ? '달에 닿은 공. 깃발을 눌러 달 표면에서 실험할 수 있습니다.'
        : s.result === 'orbit'
          ? '지구를 한 바퀴 돈 인공위성'
          : s.result === 'escape'
            ? '지구를 벗어난 공'
            : s.result === 'return'
              ? '다시 지표면에 닿은 공'
              : (s.satelliteMu ? '지구와 달' : '지구') + ', 물체 ' + s.id + '의 궤적';
    plate.classList.add('chart');
    chart.style.display = 'block';
    chart.setAttribute('aria-hidden', 'false');
    chart.setAttribute('aria-label', why);
    const fade = ease(age / 0.54);
    if (age < 1.5) Plate.frame(state, run.visibleTrace, track);
    $('#diagram').style.opacity = 1 - fade;
    chart.style.opacity = 1;
    chart.style.cursor = s.result ? 'default' : 'zoom-in';
    layout();
    const p = run.at(s.id);
    plot.innerHTML = flight(state, s, p, age);
  }
  function speed(s) {
    if (!s.sky) return rate;
    if (customRate !== null) return customRate;
    const a = s.sky;
    if (a.ink) return 1;
    const age = (run.tick - a.firstTick) * Physics.dt;
    const p = run.at(a.id),
      m = Orbit.moon(a, s.t),
      moonDistance = m ? delta(p, m) : Infinity;
    return lerp(0.9, 1.6, ease(age / 1.9)) * lerp(0.5, 1, ease((moonDistance / Orbit.lunar - 1) / 5));
  }
  function rates() {
    const auto = !!run.sim?.sky;
    $('#orbitSpeed').hidden = !auto;
    const chosen = auto ? customRate : rate;
    const explanation = auto && !run.sim.sky.ink
      ? '기록 재생 속도 · 긴 비행은 시간을 압축합니다. 시계는 실제 경과 시간입니다.' : '재생 속도';
    $('#speed').title = explanation;
    $('#speed').setAttribute('aria-label', explanation);
    textValue($('#speed'), chosen == null ? '자동' : chosen + '×');
    for (const b of $('#rates').children)
      b.setAttribute('aria-pressed', b.id === 'orbitSpeed' ? chosen == null : +b.dataset.rate === chosen);
  }
  function read(s) {
    const a = s.sky;
    if (a.ink) return ['블랙홀 연출', '만화 장면'];
    const p = run.at(a.id),
      o = Orbit.conic(a, p),
      v = Math.hypot(p.vx, p.vy);
    const track = Flight.length(o.r - Orbit.earth);
    const m = Orbit.moon(a, s.t);
    const moon = m ? delta(p, m) - Orbit.lunar - Physics.radius : Infinity;
    const left = p.id + '　' + Flight.speed(v);
    if (a.result === 'distant') return [left, '관측 종료 · 탈출 미확인'];
    if (a.result === 'escape') return [left, a.satelliteMu ? '지구와 달 탈출' : '지구 탈출'];
    if (a.result === 'orbit') return [left, '한 바퀴 완료'];
    const right =
      a.result === 'moon'
        ? '달 표면'
        : moon < 5 * Orbit.lunar
          ? '달까지 ' + Flight.length(Math.max(0, moon))
          : a.result === 'return'
            ? a.landed
              ? '도판에 닿음'
              : '지면에 닿음'
            : '고도 ' + track;
    return [left, right];
  }
  function detail(p) {
    if (!plate.classList.contains('chart')) return;
    if (run.sim.done) {
      prepareEdit();
      return;
    }
    if (!paused) pauseAtCurrent();
    const pos = Plate.paperPoint(p ?? run.at(run.sim.sky.id));
    const cam = Plate.camera;
    cam.locked = true;
    cam.plan = true;
    cam.centerAt(pos.x, pos.y, 1);
    drawFrame();
  }
  // Move the point that was tapped to the centre of the editable grid.
  // The board itself is already at the final camera matrix during the fade,
  // so the next pointer gesture uses the requested metre immediately.
  function bridge(p, into) {
    if (reduced() || !p) return;
    zoom?.cancel();
    const dx = plate.clientWidth / 2 - p.x,
      dy = plate.clientHeight / 2 - p.y;
    chart.style.display = 'block';
    chart.style.transformOrigin = `${p.x}px ${p.y}px`;
    chart.style.pointerEvents = 'none';
    const frames = [
      { transform: 'none', opacity: 1 },
      { transform: `translate(${dx}px,${dy}px) scale(3.2)`, opacity: 0 },
    ];
    const options = { duration: 390, easing: 'cubic-bezier(.26,.1,.14,1)' };
    zoom = chart.animate(into ? frames : frames.reverse(), options);
    const current = zoom;
    if (!into) $('#diagram').animate([{ opacity: 1 }, { opacity: 0 }], options);
    zoom.onfinish = zoom.oncancel = () => {
      if (zoom !== current) return;
      chart.style.pointerEvents = '';
      if (!plate.classList.contains('chart')) chart.style.display = 'none';
    };
  }
  function overview() {
    if (!run.sim?.sky || !Plate.camera.locked || run.editableKick || run.sim.sky.ink) {
      Workspace.fit();
      return;
    }
    const cam = Plate.camera,
      center = Plate.worldPoint({ x: (460 - cam.x) / cam.zoom, y: (192 - cam.y) / cam.zoom });
    cam.locked = false;
    drawFrame(true);
    if (!view || !Sky.visible) return;
    const p = new DOMPoint(view.X(center.x), view.Y(center.y)).matrixTransform(chart.getScreenCTM());
    const box = chart.getBoundingClientRect();
    bridge({ x: clamp(p.x - box.left, 0, box.width), y: clamp(p.y - box.top, 0, box.height) }, false);
  }
  chart.addEventListener('click', (e) => {
    if (run.sim?.sky?.result === 'moon' && e.target.closest('[data-landing]')) $('#moonSample').click();
    if (!view || !run.sim?.sky || run.sim.done) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(chart.getScreenCTM().inverse());
    const near = delta(p, { x: view.px, y: view.py }) < 22;
    const box = chart.getBoundingClientRect();
    detail(near ? null : view.at(p.x, p.y));
    bridge({ x: e.clientX - box.left, y: e.clientY - box.top }, true);
  });
  chart.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ')
      e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  return {
    reset,
    show,
    read,
    detail,
    overview,
    speed,
    rates,
    choose(r) {
      customRate = r;
      rates();
    },
    get visible() {
      return Singularity.visible || plate.classList.contains('chart');
    },
  };
})();
