// Paper-space plates, apparatus and measured paths.
const Plate = (() => {
  const svg = document.querySelector('#diagram');
  const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  const fmt = (n) => +n.toFixed(2);
  const label = (x, y, s, cls = '') => `<text x="${x}" y="${y}" class="${cls}">${s}</text>`;
  const line = (d, w = 1.4, attrs = '') =>
    `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" ${attrs}/>`;
  const move = (x, y, s) => `<g transform="translate(${x} ${y})">${s}</g>`;
  const dot = (x, y, r = 3) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
  const sphere = Printing.sphere;
  function cast(points, state, sheet = level) {
    const node = svg.querySelector('#shadow');
    const art = Printing.shadows(sheet, world, points, state, X, Y, scale);
    if (node.ink !== art) {
      node.innerHTML = art;
      node.ink = art;
    }
  }
  function wood(x, y, w, h) {
    let s = `<rect x="0" y="0" width="${w}" height="${h}" stroke="#191919" stroke-width="1.5" fill="white"/>`;
    for (let j = 1; j < h / 2 - 1; j++) {
      const v = j * 2 + 1;
      s += line(
        'M1 ' +
          v +
          ' q' +
          w * 0.3 +
          ' ' +
          Math.sin(j * 1.76) * 3 +
          ' ' +
          w * 0.52 +
          ' 0 t' +
          (w * 0.48 - 1) +
          ' 0',
        j % 3 ? 0.48 : 0.85,
      );
    }
    return move(x, y, s);
  }
  function helix(length, r, coils) {
    const pitch = length / coils;
    let path = '';
    for (let j = 0; j <= coils * 28; j++) {
      const angle = (j * Math.PI) / 14;
      path +=
        (j ? 'L' : 'M') +
        fmt((j * pitch) / 28 + Math.sin(angle) * pitch * 0.61) +
        ' ' +
        fmt(-Math.cos(angle) * r);
    }
    return line(path, r * 0.2) + line(path, r * 0.062, 'style="stroke:white"');
  }
  function cover() {
    const s = document.querySelector('#frontispiece');
    const trail = 'M199 250 Q428 290 552 145 Q632 50 731 58 Q820 65 890 161';
    let art = line(trail, 1.5, 'stroke-dasharray="7 6"');
    art += wood(52, 289, 215, 20) + wood(52, 192, 17, 98);
    art += move(68, 253, helix(120, 26, 10));
    art += line('M189 216v72', 4);
    art += move(227, 252, sphere(36, 18));
    art += line('M256 289 Q455 292 567 174 L575 182 Q461 306 256 309', 2);
    art += repeat(53, (i) => {
      const t = i / 53,
        x = 256 + 398 * t - 87 * t * t,
        y = 289 + 6 * t - 121 * t * t;
      return line('M' + x + ' ' + y + 'l' + (t * 11 - 2) + ' ' + (19 - 10 * t), 0.85);
    });
    art += move(688, 65, sphere(42, 23));
    art += line('M587 76q26 -13 50 -16M571 94l58 -20M602 94l36 -14', 1.7);
    art += label(687, 14, 'A', 'math');
    art += line('M580 185v117M556 302h332', 1.1, 'stroke-dasharray="4 4"');
    art += line('M612 185v116M602 185h18M605 301h15', 1.25) + label(612, 249, 'h', 'math halo');
    art += line('M607 196l5 -12 5 12-5 -3zM607 290l5 12 5 -12-5 3z', 1, 'style="fill:#111"');
    art += wood(701, 302, 185, 13);
    art += line('M702 316h183M704 327h181', 1);
    art += repeat(32, (i) => line('M' + (708 + i * 5.5) + ' 317l-5 9', 1));
    art += line('M787 195l20 20m-26 0 24-20M780 229q10-9 31-5', '2.5', 'style="stroke:var(--red)"');
    art += label(824, 205, '?', 'script');
    s.innerHTML = art;
  }
  const start = 84;
  let ground, renderApparatus;
  const arrow = 'marker-end="url(#head)"';
  const dbl = arrow + ' marker-start="url(#head)"';
  let level, world, scale, R, edge, top, mode, sim;
  const camera = new Camera(svg);
  // The root scale is independent of the board transform. Measuring it
  // between the path writes of a multi-body frame forces a layout per bob.
  let viewportScale = 1;
  const screenScale = () => viewportScale * camera.zoom;
  const paperX = (x) => edge + x * scale,
    paperY = (y) => ground - R - y * scale;
  const X = (x) => paperX(x) - camera.ox,
    Y = (y) => paperY(y) - camera.oy;
  const board = () => svg.querySelector('#board');
  function pos(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(board().getScreenCTM().inverse());
    return worldPoint({ x: p.x + camera.ox, y: p.y + camera.oy });
  }
  function setup(l, w, state) {
    const reset = l !== level || w !== world;
    Sky.reset();
    level = l;
    world = w;
    mode = state;
    sim = null;
    scale = Math.min(40, 790 / (l.span + 6));
    if (l.plan) scale = 46;
    if (l.free && l.source === 3) scale = 31;
    if (l.kind === 'orbit') scale = 50;
    if (l.kind === 'torque') scale = 63;
    if (l.kind === 'pendulum') scale = 56;
    R = Physics.radius * scale;
    ground = l.plan
      ? 192 + (3.1 + Physics.radius) * scale
      : l.kind === 'collision'
        ? 240
        : l.wheel
          ? 351
          : l.pivot
            ? (l.g === 0 ? 192 : 104) + (l.pivot.y + Physics.radius) * scale
            : 322;
    edge = l.plan ? 460 - 3.5 * scale : l.pivot ? 460 - l.pivot.x * scale : start + scale * 6;
    camera.onRebase = null;
    camera.ox = camera.oy = 0;
    camera.tileSize = l.free ? 2048 * scale : 0;
    top = Y(l.h - Physics.radius);
    viewport();

    svg.innerHTML = `<defs>
    <radialGradient id="falloff"><stop offset="0" stop-color="#151515"/><stop offset=".6" stop-color="#151515" stop-opacity=".9"/><stop offset="1" stop-color="#151515" stop-opacity="0"/></radialGradient>
    <marker id="head" markerWidth="12" markerHeight="8" refX="10" refY="4" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M0 0 12 4 0 8 3 4Z" fill="#111"/></marker>
    <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6 6 0M-3 3 3-3M3 9 9 3" stroke="#444" stroke-width=".8"/></pattern>
    <pattern id="grit" width="19" height="15" patternUnits="userSpaceOnUse">${repeat(19, (i) => dot((i * 37.8 + i * i * 1.83) % 19, (i * 9.3 + i * i * 0.5) % 15, i % 3 === 0 ? 1.4 : 0.7))}</pattern>
    <pattern id="rubber" width="9" height="14" patternUnits="userSpaceOnUse">${line('M0 13 4.5 1 9 13', 1.4)}</pattern>
    <pattern id="dots" x="${edge - scale / 4}" y="${(l.plan ? ground - R : ground) - scale / 4}" width="${scale / 2}" height="${scale / 2}" patternUnits="userSpaceOnUse">
    <circle cx="${scale / 4}" cy="${scale / 4}" r="1.35" fill="#888"/></pattern>
    </defs><g id="backdrop" pointer-events="none"></g><g id="board"><rect id="gridPaper" x="-40" y="-1100" width="2130" height="1422" fill="url(#dots)" opacity=".53" display="none"/><g id="terrain" pointer-events="none"></g><g id="plane" pointer-events="none"></g><g id="rigging" pointer-events="none"></g><g id="coating"></g><g id="aim"></g><path id="lastPath" fill="none" stroke="#797979" stroke-opacity=".57" stroke-width="1.6" stroke-dasharray="1 5" stroke-linecap="round"/><g id="motion" stroke-linejoin="round" stroke-linecap="round"><path id="fadedPath" fill="none" stroke="#222" stroke-opacity=".22" stroke-width="1.15"/><path id="path" fill="none" stroke="#222" stroke-width="1.6"/><path id="secondPath" fill="none" stroke="#333" stroke-width="1.65" stroke-dasharray="1.4 3.9" stroke-linecap="round"/><g id="directions" pointer-events="none"></g><g id="hitmarks"></g><g id="finishmark"></g></g><g id="devices"></g><g id="shadow" pointer-events="none"></g><g id="guides"></g><g id="ghost" opacity=".63"></g><g id="effects"></g><g id="launchArrow"></g><g id="marble">${sphere(R, Math.round(R * 0.58))}</g><g id="tags" pointer-events="none"></g><g id="grains" pointer-events="none"></g><g id="impact" pointer-events="none"></g><g id="fieldForce" display="none" pointer-events="none"><path stroke="white" fill="none" stroke-width="5"/><path stroke="var(--red)" fill="none" stroke-width="2.1"/><path fill="var(--red)"/></g><g id="hover"></g><g id="impulse" pointer-events="none"></g></g><g id="ruler" pointer-events="none"></g>`;
    Flight.reset(svg, camera, l, edge, ground, scale);
    const landscape = camera.onMove;
    camera.onMove = () => {
      landscape();
      PaperView.readout();
    };
    camera.plan = !!(l.plan || Orbit.system(l, Physics.radius));
    materialStamp = null;
    if (level.h) base();
    if (level.second) {
      const b = svg.querySelector('#marble').cloneNode(true);
      b.id = 'marbleB';
      svg.querySelector('#marble').after(b);
      b.setAttribute('transform', `translate(${X(level.second.x)} ${Y(level.second.y)})`);
      const force = svg.querySelector('#fieldForce').cloneNode(true);
      force.id = 'fieldForceB';
      svg.querySelector('#fieldForce').after(force);
    }
    const ink = { svg, X, Y, scale, R, ground, line, label, move, dot, mode, handle, stringPath };
    renderApparatus = level.free ? drawLab(level, ink) : drawApparatus(level, ink);
    const plane = svg.querySelector('#plane');
    function placePlane() {
      plane.setAttribute('transform', `translate(${-camera.ox} ${-camera.oy})`);
    }
    camera.attach(board(), reset);
    placePlane();
    grid($('#grid').getAttribute('aria-pressed') === 'true');
    camera.onRebase = () => {
      placePlane();
      materialStamp = null;
      svg.querySelector('#devices').replaceChildren();
      svg.querySelector('#hitmarks').removeAttribute('data-hits');
      previousPath(Workspace.trace);
      sync(sim, Editor.ids);
      if (sim) {
        renderApparatus(sim);
        for (const update of moving) update(sim);
      }
    };
    previousPath(Workspace.trace);
    materials();
    devices();
    if (level.free) {
      if (reset && mode === 'edit') fitStart();
      drawMatter();
    } else {
      cast(Assembly.design(l).balls);
      const p = Physics.startPoint(l);
      svg.querySelector('#marble').setAttribute('transform', `translate(${X(p.x)} ${Y(p.y)})`);
    }
  }
  function viewport() {
    const narrow = (level.pivot || level.wheel) && svg.clientWidth < 600 && innerHeight > innerWidth;
    svg.setAttribute('viewBox', narrow ? '188 0 544 384' : '0 0 920 384');
    camera.aspect = svg.clientWidth / svg.clientHeight;
    viewportScale = svg.getScreenCTM()?.a || 1;
  }
  function homePose() {
    const base = { x: 460, y: 192, z: 1 };
    const origin = Physics.startPoint(level);
    const width = svg.clientWidth,
      height = svg.clientHeight;
    if ((Assembly.frameAll(level) || (level.free && HistoryPlot.active &&
        Rigging.hasApparatus({ level, world }))) && width && height) {
      const b = Rigging.bounds(level, world);
      if (!Number.isFinite(b.x + b.y)) return base;
      const unit = viewportScale * scale;
      if (HistoryPlot.active && !level.plan && b.y1 > 0 && b.y1 < 6) {
        // Leave room for a suspended load all the way to the ground.
        b.y1 = 0;
        b.y = b.y2 / 2;
      }
      const z = Math.min(width / (b.x2 - b.x1 + 4), height / (b.y2 - b.y1 + 4.6)) / unit;
      return { x: paperX(b.x), y: paperY(b.y - 0.3), z: clamp(z, 0.25, 3) };
    }
    // Fit the local apparatus to both dimensions of the actual SVG viewport.
    // Keep far-away destinations out of this framing (e.g. the 200 m spring).
    if (level.free && (width <= 670 || height > width * 0.56)) {
      const rigs = Objects.keys.flatMap((key) => world[key].map((item) => ({ key, item })));
      if (rigs.length) {
        const wheels = Assembly.wheels(level, world);
        const local = [...level.balls, ...level.pins, ...wheels].filter((p) => !origin || delta(origin, p) < 22);
        for (const w of wheels)
          if (local.includes(w)) local.push({ x: w.x, y: w.y + 1.5 * w.r });
        const b = Objects.bounds([...rigs, ...local.map((item) => ({ key: 'node', item }))]);
        const unit = svg.getScreenCTM().a * scale;
        const z = Math.min(2.1, width / ((b.x2 - b.x1 + 3) * unit), height / ((b.y2 - b.y1 + 3.6) * unit));
        if (z > 1.04) return { x: paperX(b.x), y: paperY(b.y), z };
      }
    }
    if (!origin) return width <= 670 && height > width * 0.56 ? { x: paperX(3.5), y: paperY(3.2), z: 1.85 } : base;
    if (level.free && width <= 670 && height > width * 0.56) {
      // Magnify the relevant part of the sheet once, when opening a drawing.
      // Panning, adding an object or moving a mass never changes its scale.
      const points = [...level.balls, ...level.pins].filter((p) => delta(origin, p) < 22);
      if (level.h && Math.abs(origin.x) < 14) points.push({ x: -8, y: 0 }, { x: 3, y: level.h });
      if (level.slope) {
        const ramp = Mechanics.slope(level, Physics.radius);
        points.push(ramp, { x: ramp.end, y: 0 });
      }
      for (const w of Assembly.wheels(level, world))
        if (delta(origin, w) < 22) points.push({ x: w.x, y: w.y + 1.5 * w.r }, { x: w.x, y: 0 });
      const xs = points.map((p) => p.x),
        ys = points.map((p) => p.y);
      const left = Math.min(...xs),
        right = Math.max(...xs),
        top = Math.max(...ys),
        bottom = Math.min(...ys);
      const cx = (left + right) * 0.5 + (level.plan ? 0 : 0.3),
        cy = (top + bottom) * 0.5;
      const unit = svg.getScreenCTM().a * scale;
      const target = Math.min(
        width / (right - left + (level.plan ? 6 : 3.3)),
        height / (top - bottom + 4),
        39,
      );
      return { x: paperX(cx), y: paperY(cy), z: clamp(target / unit, 0.68, 2.5) };
    }
    const x = paperX(origin.x),
      y = paperY(origin.y);
    return x < R + 20 || x > 920 - R - 20 || y < R + 20 || y > 364 ? { x, y, z: 1 } : base;
  }
  function fitStart() {
    const { x, y, z } = homePose();
    if (x !== 460 || y !== 192 || z !== 1) camera.centerAt(x, y, z);
    camera.atHome = true;
    $('#fit').hidden = true;
  }
  function drawMatter(sheet = level, layout = world) {
    if (level.free && mode === 'edit') {
      sheet = Hinges.preview(sheet, layout);
      renderApparatus(null, sheet, layout);
      cast(sheet.balls, null, sheet);
      if (world.fans.length) for (const update of moving) update(null, sheet);
    }
  }
  function stringPath(path, wheels, slack = 0) {
    const { spans, active, turns } = path;
    const xy = (p) => X(p.x) + ' ' + Y(p.y);
    const free = spans.reduce((n, s) => n + s.length, 0);
    let d = 'M' + xy(spans[0].a);
    for (const [i, span] of spans.entries()) {
      if (i) {
        const index = active[i - 1], w = wheels[index], r = w.r * scale;
        if (turns[index] > 0)
          d += 'A' + r + ' ' + r + ' 0 ' + +(turns[index] > Math.PI) + ' ' + +(w.side < 0) + ' ' + xy(span.a);
      }
      const extra = free ? slack * span.length / free : slack / spans.length;
      if (extra * scale > 0.04) {
        const left = wheels[active[i - 1]]?.side;
        const right = wheels[active[i]]?.side;
        for (const [control, end] of Printing.drape(span, extra, left, right))
          d += 'Q' + xy(control) + ' ' + xy(end);
      } else d += 'L' + xy(span.b);
    }
    return d;
  }
  function buildGuide(kind, p, a, via = []) {
    let art = '', length;
    if (p) {
      const x = X(p.x),
        y = Y(p.y);
      if (a) {
        if (!via.length) length = delta(a, p);
        let thread = 'M' + [a, ...via, p].map((q) => X(q.x) + ' ' + Y(q.y)).join('L');
        if (via.length && delta(a, via[0]) > via[0].r && delta(p, via.at(-1)) > via.at(-1).r) {
          const wheels = Rigging.orient(a, p, via);
          const path = Rigging.path(a, p, wheels);
          thread = stringPath(path, wheels);
          length = path.length;
        }
        if (Object.hasOwn(Couplings.names, kind) && delta(a, p) > 0.01)
          art += machineInk(X, Y, scale).element({ kind, rest: delta(a, p) }, a, p, 0, true);
        else art += line(thread, kind === 'rod' ? 3 : 2, 'style="stroke:var(--red)" stroke-dasharray="6 4"');
      }
      const r = p.r ? p.r * scale + 4 : kind === 'ball' ? R : kind === 'pulley' && !p.id ? 0.75 * scale :
        p.m ? R + 5 : 9;
      const mark = kind === 'pin' ? bearingRig(true) : kind === 'motor' || kind === 'power'
        ? '<g opacity="' + (kind === 'power' ? '.52' : '1') + '">' + motorRig({ enabled: true, spin: 0, torque: 0 }, true) + '</g>'
        : `<circle r="${r}" stroke="var(--red)" stroke-dasharray="4 3" fill="white" fill-opacity=".38" stroke-width="1.7"/><circle r="2.5" fill="var(--red)"/>`;
      art += move(x, y, mark);
    }
    svg.querySelector('#guides').innerHTML = art;
    return length;
  }
  function visible(p) {
    const { left, top, right, bottom } = camera.localBounds,
      x = X(p.x),
      y = Y(p.y);
    return x > left + R && x < right - R && y > top + R && y < bottom - R;
  }
  function alignment(lines) {
    const root = svg.querySelector('#guides');
    root.querySelector('[data-align]')?.remove();
    if (!lines.length) return;
    const art = lines.map(({ a, b }) => line('M' + X(a.x) + ' ' + Y(a.y) + 'L' + X(b.x) + ' ' + Y(b.y),
      1.5, 'stroke-dasharray="3 4" style="stroke:var(--red)"')).join('');
    root.insertAdjacentHTML('afterbegin', '<g data-align pointer-events="none">' + art + '</g>');
  }
  function paperPoint(p) {
    return { x: paperX(p.x), y: paperY(p.y) };
  }
  function localPoint(p) {
    return { x: X(p.x), y: Y(p.y) };
  }
  function worldPoint(p) {
    return { x: (p.x - edge) / scale, y: (ground - R - p.y) / scale };
  }
  function base() {
    const left = X(-8);
    const wall = top + 1;
    let s =
      line('M' + start + ' ' + (top - 86) + 'v34M' + edge + ' ' + (top - 86) + 'v44', 1.1) +
      line('M' + start + ' ' + (top - 74) + 'H' + edge, 1.3, dbl) +
      label((start + edge) / 2, top - 66, '6 m', 'halo');
    if (level.free || level.second) s = '';
    // Put the stroke inside each solid. A resting marble just touches its edge.
    s += line(`M${left + 0.85} ${ground}V${top + 0.85}H${edge - 0.85}V${ground + 0.85}`, 1.7);
    s += `<path d="M${left} ${wall}H${edge - 1}V${ground}h-8V${wall + 8}H${left}Z" fill="url(#hatch)"/>`;
    s += line(`M${left} ${ground}H${edge}`, 1, 'stroke-dasharray="5 4"');
    s +=
      line(`M${(left + start) / 2} ${top}V${ground}`, 1.2, dbl) +
      label((left + start) / 2, (ground + top) / 2 + 8, level.h + ' m', 'halo');
    s +=
      dot(edge, top) +
      (level.free ? '' : label(edge + 13, mode === 'edit' ? top - 10 : top - 37, 'P', 'halo')) +
      dot(edge, ground) +
      label(edge, ground + 40, 'O');
    s +=
      label((edge + 24) / 2, ground + 28, '수평면', 'kr') +
      label(867, ground - 19, level.moon ? '달 표면' : '지면', 'kr halo');
    s += label(903, ground + 42, 'm', 'ticks halo');
    if (mode === 'edit' && !level.free && !level.second) {
      s +=
        '<g id="initialVelocity">' +
        line('M110 ' + Y(level.h) + 'h78', 1.7, arrow) +
        label(151, top - 34, level.v + ' m/s') +
        '</g>' +
        label(44, top - 12, 'A');
      s += repeat(7, (i) => line('M' + (start + i * scale) + ' ' + (top + 9) + 'v6', 0.9));
    }
    svg.querySelector('#plane').innerHTML = s;
  }
  function surfacePoint(globe, x, offset) {
    const angle = Math.asin(clamp((x - globe.cx) / Orbit.earth, -1, 1));
    const dx = Math.cos(angle), dy = Math.sin(angle);
    return { angle, dx, dy, x: X(x) - offset * dy, y: Y(Orbit.surface(globe, x)) + offset * dx };
  }
  function groundArc(globe, a, b, offset) {
    if (b <= a) return '';
    // Short visible sections have a well-conditioned cubic approximation.
    // A full 200-million-pixel SVG arc can miss the ground by metres.
    const from = surfacePoint(globe, a, offset), to = surfacePoint(globe, b, offset);
    const length = (4 / 3) * (scale * Orbit.earth - offset) * Math.tan((to.angle - from.angle) / 4);
    return `M${from.x} ${from.y}C${from.x + length * from.dx} ${from.y + length * from.dy} ` +
      `${to.x - length * to.dx} ${to.y - length * to.dy} ${to.x} ${to.y}`;
  }
  function strip(key, ids) {
    const wall = key === 'wallGrip',
      rubber = key === 'pads',
      floor = rubber || key === 'groundGrip';
    const globe = floor && Orbit.system(level, Physics.radius);
    const paired = floor && Object.keys(world.pads).length && Object.keys(world.groundGrip).length;
    const slope = level.slope && key === 'paint' ? Mechanics.slope(level, Physics.radius) : null;
    const y = wall || slope ? 0 : (floor ? ground + (paired && rubber ? 10 : 0) : top) - camera.oy;
    const height = paired ? 9 : 16;
    const transform = slope
      ? ` transform="translate(${X(slope.x)} ${Y(slope.y)}) rotate(${level.slope})"`
      : wall
        ? ` transform="translate(${X(0)} ${ground - camera.oy}) rotate(-90) scale(1 -1)"`
        : '';
    return Objects.strips(world[key])
      .map(({ a, b, strength, id }) => {
        if (globe) {
          const from = Math.max(globe.cx - Orbit.earth, a / 10);
          const to = Math.min(globe.cx + Orbit.earth, b / 10);
          if (to <= from) return '';
          const dy = (paired && rubber ? 10 : 0) + height / 2;
          const d = groundArc(globe, from, to, dy);
          const grip = (x, role) => {
            const p = surfacePoint(globe, x, dy);
            return handle(p.x, p.y, role);
          };
          return `<g data-rig="${key}" data-id="${id}">
            <path d="${d}" fill="none" stroke="#eee" stroke-width="${height}"/>
            <path d="${d}" fill="none" stroke="url(#${rubber ? 'rubber' : 'grit'})" stroke-width="${height - 1}"/>
            <path d="${d}" fill="none" stroke="transparent" stroke-width="${paired ? 17 : 30}"/>
            ${ids.has(id) ? grip(from, 'first') + grip(to, 'second') : ''}</g>`;
        }
        const x = (wall || slope ? 0 : (floor ? edge : start) - camera.ox) + (a * scale) / 10,
          w = ((b - a) * scale) / 10;
        let art = `<rect x="${x}" y="${y + 0.4}" width="${w}" height="${height + 0.6}" fill="#eee" stroke="#111" stroke-width=".8"/><rect x="${x}" y="${y + 1}" width="${w}" height="${height - 1}" fill="url(#${rubber ? 'rubber' : 'grit'})"/>`;
        if (key === 'paint' && w > 48)
          art += label(x + w / 2, y + 43, fmt((b - a) / 10) + ' m', 'ticks halo');
        if (key === 'paint' && w > 90)
          art += label(x + w / 2, y + 66, 'μ = ' + strength.toFixed(2), 'ticks halo');
        art += hitbox(x, paired && rubber ? y : y - 7, w, paired ? 17 : 30);
        if (ids.has(id)) art += handle(x, y + height / 2, 'first') + handle(x + w, y + height / 2, 'second');
        return `<g data-rig="${key}" data-id="${id}"${transform}>${art}</g>`;
      })
      .join('');
  }
  function strokeArt(stroke, selected, patch = false) {
    const d = 'M' + stroke.points.map(([x, y]) => fmt(X(x)) + ' ' + fmt(Y(y))).join('L') + 'h0';
    const thickness = (stroke.size ?? 0.96) * scale;
    return `<g stroke-linecap="round" stroke-linejoin="round" fill="none">
    ${patch ? `<path d="${d}" stroke="#aaa" opacity=".42" stroke-width="${thickness + 2}"/>` : ''}
    <path d="${d}" stroke="url(#${patch ? 'hatch' : 'grit'})" pointer-events="stroke" stroke-width="${thickness}" opacity="${0.27 + 0.73 * Math.min(1, stroke.strength)}"/>
    ${selected ? `<path d="${d}" stroke="var(--red)" stroke-dasharray="3 5" stroke-width="1.5"/>` : ''}</g>`;
  }
  let materialStamp;
  function materials(ids = new Set()) {
    const stamp = JSON.stringify([
      ...Objects.stripKeys.map((k) => world[k]),
      world.sand,
      sim?.grainBrushes,
      world.patches,
      [...ids],
      ids.size ? screenScale() : 0,
    ]);
    if (stamp === materialStamp) {
      for (const g of svg.querySelectorAll('#coating > [opacity]')) g.removeAttribute('opacity');
      return;
    }
    materialStamp = stamp;
    const strokes = ['patches', 'sand']
      .map((key) =>
        world[key]
          .map(
            (s, i) =>
              mode === 'film' && key === 'sand' && !s.fixed && sim?.grainBrushes?.includes(s.id)
                ? ''
                : `<g data-rig="${key}" data-id="${s.id}" data-index="${i}">${strokeArt(s, ids.has(s.id), key === 'patches')}</g>`,
          )
          .join(''),
      )
      .join('');
    const layers = svg.querySelector('#coating');
    layers.innerHTML = Objects.stripKeys.map((k) => strip(k, ids)).join('') + strokes;
    const picked = layers.querySelector('[data-handle]')?.closest('[data-rig]');
    if (picked) layers.append(picked);
  }
  function target(mine) {
    const mark =
      '<path d="M0 3 -5 14H5Z" fill="var(--red)"/>' +
      line(
        'M9 27C-4 18 -19 28 -17 40C-15 57 18 55 18 39Q17 24 -1 24',
        1.9,
        'style="stroke:var(--red)"' + (mine % 1 ? ' transform="scale(1.45 1)"' : ''),
      );
    // A handwritten answer can land between two printed tick labels.
    const custom = mine !== null && !level.answers?.includes(mine);
    const note = '<path d="M0 3 -5 14H5Z" fill="var(--red)"/>' +
      '<text y="43" text-anchor="middle" style="font-size:22px;font-weight:bold;fill:var(--red);stroke:white;stroke-width:7;paint-order:stroke">' +
      mine + '</text>';
    svg.querySelector('#aim').innerHTML =
      mine !== null && (level.kind === 'range' || level.kind === 'transfer')
        ? move(X(mine), ground, custom ? note : mark)
        : '';
    spaceAnswer();
  }
  // Leave a gap for the handwritten number on the ruler. Regenerate
  // it too when a pan replaces the printed graduations.
  function spaceAnswer() {
    const label = svg.querySelector('#aim text');
    const x = label && X(Number(label.textContent));
    const room = label && 6 * label.textContent.length + 19;
    for (const tick of svg.querySelectorAll('#terrain text.ticks')) {
      const covered = label && Math.abs(+tick.getAttribute('x') - x) < room;
      tick.style.visibility = covered ? 'hidden' : '';
    }
  }
  function handle(x, y, role) {
    const z = clamp(1 / screenScale(), 0.58, 2.25);
    const touch = matchMedia('(pointer: coarse)').matches;
    return `<g data-handle="${role}" transform="translate(${x} ${y})"><g transform="scale(${z})"><circle r="${touch ? 20 : 14}" fill="transparent"/><circle class="grip" r="${touch ? 8 : 6.5}" fill="#fff" stroke="var(--red)" stroke-width="1.7"/><circle r="2.1" fill="var(--red)"/></g></g>`;
  }
  const hitbox = (x, y, w, h) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="transparent" pointer-events="all"/>`;
  function fan(f, selected, t, preview = false) {
    const art = preview
      ? FieldInk.breeze(f, 0, scale, Occlusion.screens(Assembly.design(level), world, sim, run.points()))
      : '';
    const air = f.power ? `<g data-wind stroke="#222" stroke-linecap="round" fill="none">${art}</g>` : '';
    const opening = (f.width * scale) / 2;
    const lip = opening > 24 ? line(`M-7 -19 Q1 -19 5 ${-opening} M-7 19 Q1 19 5 ${opening}`, 1.25) : '';
    const aim = scale * (0.9 + f.power * 0.084);
    const flip = Math.cos((f.angle * Math.PI) / 180) < 0;
    const body =
      '<g transform="scale(1 ' +
      (flip ? -1 : 1) +
      ')">' +
      fanRig(f.power, t, selected) +
      lip +
      '</g>' +
      hitbox(-37, -29, 47, 57);
    return move(
      X(f.x),
      Y(f.y),
      `<g transform="rotate(${-f.angle})"><g pointer-events="none">${air}</g>${body}${selected ? line('M10 0H' + aim, 1.9, 'style="stroke:var(--red)"') + handle(aim, 0, 'turn') : ''}</g>`,
    );
  }
  function spring(s, selected, compression) {
    const length = (s.length - compression) * scale;
    const half = Physics.halfWidth * scale;
    const rig =
      springRig(length, scale, selected, s.mu > 0) +
      hitbox(-9, -half, 21, half * 2) +
      '<g data-shaft-hit>' +
      hitbox(0, -15, length, 30) +
      '</g>' +
      '<g data-end-hit transform="translate(' +
      length +
      ' 0)">' +
      hitbox(-12, -half, 21, half * 2) +
      '</g>';
    return move(
      X(s.x),
      Y(s.y),
      `<g transform="rotate(${-s.angle})">${rig}${selected ? handle(length, 0, 'turn') : ''}</g>`,
    );
  }
  function segment(d, selected, support = false) {
    const a = X(d.x1),
      b = Y(d.y1),
      c = X(d.x2),
      e = Y(d.y2);
    const len = Math.hypot(a - c, b - e),
      r = Physics.rubberRadius * scale;
    const diameter = 2 * r;
    const arcRadius = d.bend ? len / 2 / Math.sin((Math.abs(d.bend) * Math.PI) / 360) : 0;
    const path = arcRadius
      ? `M0 0A${arcRadius} ${arcRadius} 0 0 ${d.bend > 0 ? 1 : 0} ${len} 0`
      : `M0 0H${len}`;
    let adjust = '';
    if (selected && d.kind !== 'rod' && len) {
      const h = (-len / 2) * Math.tan(((d.bend || 0) * Math.PI) / 720);
      const z = clamp(1 / screenScale(), 0.58, 2.25);
      const touch = matchMedia('(pointer: coarse)').matches;
      const offset = (touch ? 32 : 26) * z * (c >= a ? -1 : 1);
      adjust = `<path d="M${len / 2} ${h}v${offset}" class="dash" pointer-events="none"/>
        <g data-handle="bend" transform="translate(${len / 2} ${h + offset}) scale(${z})">
        <title>끌어서 판 휘기</title><circle r="${touch ? 18 : 12}" fill="transparent"/>
        <path class="grip" fill="white" stroke="var(--red)" stroke-width="1.8" d="M0 -7 7 0 0 7 -7 0Z"/></g>`;
    }
    if (d.kind === 'rod') {
      // The drilled holes coincide with the actual snap locations.
      const count = len > 7 * r ? 4 : 2;
      adjust += repeat(count + 1, (i) =>
        `<circle cx="${(i * len) / count}" r="${r * 0.41}" fill="white" stroke="#353535" stroke-width="1.1"/>`);
      adjust += line(`M0 ${-r * 0.58} H${len}`, 0.9, 'style="stroke:white"');
    }
    const fill = d.mu > 0 ? 'url(#grit)' : d.kind === 'rod' ? '#bcbcbc' : 'url(#hatch)';
    let art = `<g transform="translate(${a} ${b}) rotate(${(Math.atan2(e - b, c - a) * 180) / Math.PI})">
      <g stroke-linecap="round" fill="none">
        <path class="barOutline" d="${path}" stroke="#111" stroke-width="${diameter}"/>
        <path d="${path}" stroke="white" stroke-width="${diameter - 2.5}"/>
        <path d="${path}" stroke="${fill}" stroke-width="${diameter - 2.5}"/>
        <path d="${path}" stroke="transparent" stroke-width="28" pointer-events="stroke"/>
      </g>${adjust}</g>`;
    if (selected) art += handle(a, b, 'first') + handle(c, e, 'second');
    if (d.kind === 'rod' && d.pivot != null) {
      const x = a + (c - a) * d.pivot,
        y = b + (e - b) * d.pivot;
      const joint = d.parent != null;
      const px = mode === 'edit' && (selected || support) ? clamp(1 / screenScale(), 0.5, 3) : 0;
      const caption = joint ? '연결축 · 받치는 막대를 따라 이동' : '회전축 · 막대 위를 끌어 옮기기';
      art += `<g data-handle="pin" transform="translate(${x} ${y})"><title>${caption}</title>
        <circle r="15" fill="transparent"/>${bearingRig(selected, joint, px)}
        ${selected ? '<circle r="13" fill="none" stroke="var(--red)" stroke-width="1.45"/>' : ''}</g>`;
    }
    return art;
  }
  function magnet(m, selected) {
    const grip = Magnet.grip(m.force) * scale;
    return move(
      X(m.x),
      Y(m.y),
      FieldInk.magnetic(m, selected, scale) +
        magnetRig(m.force, selected) +
        hitbox(-17, -17, 34, 34) +
        (selected
          ? line('M18 0H' + grip, 1.25, 'style="stroke:var(--red)"') + handle(grip, 0, 'strength')
          : ''),
    );
  }
  let moving = [];
  function devices(ids = new Set()) {
    // Only the adjusted device needs fresh ink, even during a continuous drag.
    const root = svg.querySelector('#devices');
    root.querySelector('.bound')?.remove();
    const previous = new Map([...root.children].map((node) => [+node.dataset.id, node]));
    const screen = ids.size === 1 ? screenScale() : 0;
    const drive = screen && world.motors.find((m) => ids.has(m.id));
    const order = [];
    function draw(key, render) {
      return world[key].map((item, i) => {
        const chosen = ids.has(item.id);
        const node = previous.get(item.id) || document.createElementNS(svg.namespaceURI, 'g');
        previous.delete(item.id);
        const support = key === 'lines' && drive?.target === item.id;
        const stamp = key + ':' + (chosen ? screen : support ? -screen : 0) + ':' + JSON.stringify(item);
        if (node.ink !== stamp) {
          node.ink = stamp;
          node.removeAttribute('transform');
          node.dataset.rig = key;
          node.dataset.id = item.id;
          node.innerHTML = render(item, chosen && ids.size === 1, key === 'lines' ? support : 0);
        }
        node.removeAttribute('opacity');
        node.toggleAttribute('data-picked', chosen);
        const probe = sim && level.free && Lab.deviceId(item);
        if (probe && probe === Lab.observed) node.dataset.chart = 'main';
        else if (probe && probe === HistoryPlot.compared) node.dataset.chart = 'other';
        else delete node.dataset.chart;
        if (+node.dataset.index !== i) node.dataset.index = i;
        order.push(node);
        return node;
      });
    }
    const boards = draw('lines', segment),
      springs = draw('springs', spring);
    draw('magnets', magnet);
    const fans = draw('fans', fan);
    const motors = draw('motors', motorRig);
    for (const node of previous.values()) node.remove();
    // Keep selected grips above other objects at a shared endpoint.
    if (ids.size === 1) {
      const j = order.findIndex((node) => node.hasAttribute('data-picked'));
      if (j >= 0) {
        const [node] = order.splice(j, 1);
        // Selecting a supporting bar must leave every powered hinge
        // reachable, including motors on the bars hanging from it.
        if (node.dataset.rig === 'lines') order.splice(order.length - motors.length, 0, node);
        else order.push(node);
      }
    }
    order.forEach((node, i) => {
      if (root.children[i] !== node) root.insertBefore(node, root.children[i] || null);
    });
    if (ids.size > 1) {
      const selected = Objects.list(world, -1).filter(
        ({ key, item }) => Objects.keys.includes(key) && ids.has(item.id),
      );
      if (selected.length) {
        const b = Objects.bounds(selected);
        root.insertAdjacentHTML(
          'beforeend',
          `<rect class="bound" pointer-events="none" x="${X(b.x1) - 18}" y="${Y(b.y2) - 18}" width="${(b.x2 - b.x1) * scale + 36}" height="${(b.y2 - b.y1) * scale + 36}"/>`,
        );
      }
    }
    moving = [];
    boards.forEach((node, i) => {
      const o = world.lines[i];
      if (o.kind !== 'rod') return;
      const foot = node.querySelector('[data-foot]');
      const cx = X((o.x1 + o.x2) / 2),
        cy = Y((o.y1 + o.y2) / 2);
      moving.push((state) => {
        const r = state?.rotors?.[o.id];
        if (foot) foot.setAttribute('transform', 'rotate(' + ((r?.turn || 0) * 180) / Math.PI + ')');
        if (!r) {
          node.removeAttribute('transform');
          return;
        }
        node.setAttribute(
          'transform',
          `translate(${X(r.x)} ${Y(r.y)}) rotate(${(-r.turn * 180) / Math.PI}) translate(${-cx} ${-cy})`,
        );
      });
    });
    motors.forEach((node, i) => {
      const m = world.motors[i],
        spindle = node.querySelector('[data-spindle]');
      const p = Motors.bearing(Assembly.design(level), world, m.target);
      node.setAttribute('display', p ? 'inline' : 'none');
      if (!p) return;
      node.setAttribute('transform', `translate(${X(p.x)} ${Y(p.y)})`);
      const arm = world.lines.find((o) => o.id === m.target && o.parent != null);
      moving.push((state) => {
        if (arm) {
          const hub = Hinges.at(Physics.pose(arm, state), arm.pivot);
          node.setAttribute('transform', `translate(${X(hub.x)} ${Y(hub.y)})`);
        } else if (state?.gears?.[m.target]) {
          node.setAttribute('transform', `translate(${X(p.x + state.gears[m.target].travel)} ${Y(p.y)})`);
        }
        const turn = state?.motors[m.id]?.turn ?? 0;
        spindle.setAttribute('transform', `rotate(${fmt((-turn * 180) / Math.PI)})`);
      });
    });
    const jets = fans.map((node, i) => ({
      f: world.fans[i],
      blades: node.querySelector('[data-blades]'),
      plume: node.querySelector('[data-wind]'),
    }));
    if (jets.length)
      moving.push((state, scene = Assembly.design(level)) => {
        const points = state ? run.points(state) : scene.balls;
        const walls = Occlusion.screens(scene, world, state, points);
        for (const { f, blades, plume } of jets) {
          const phase = state?.flowDistance[f.id] || 0;
          blades.setAttribute('transform', `scale(.54 1) rotate(${fmt((18 + phase * 58) % 120)})`);
          if (plume) plume.innerHTML = FieldInk.breeze(f, phase, scale, walls);
        }
      });
    springs.forEach((node, i) => {
      const rest = world.springs[i].length * scale,
        cap = Physics.cap * scale;
      const coil = node.querySelector('[data-coil]'),
        head = node.querySelector('[data-cap]'),
        handle = node.querySelector('[data-handle="turn"]');
      const endHit = node.querySelector('[data-end-hit]'),
        shaftHit = node.querySelector('[data-shaft-hit] rect');
      let previous;
      moving.push((state) => {
        const pressed = fmt((state?.compression[i] || 0) * scale);
        if (pressed === previous) return;
        previous = pressed;
        const ratio = 1 - pressed / (rest - 2 * cap);
        coil.setAttribute('transform', `translate(${cap} 0) scale(${ratio} 1)`);
        const trans = `translate(${rest - pressed} 0)`;
        head.setAttribute('transform', trans);
        endHit.setAttribute('transform', trans);
        shaftHit.setAttribute('width', rest - pressed);
        handle?.setAttribute('transform', trans);
      });
    });
    for (const update of moving) update(sim);
  }
  function cursor(x, y, caption) {
    const out = svg.querySelector('#hover');
    if (!caption) {
      out.innerHTML = '';
      return;
    }
    out.innerHTML = move(
      X(x),
      Y(y) + R,
      line('M0 -12V21', 1.8, 'style="stroke:var(--red)"') + label(0, -25, caption, 'ticks red halo'),
    );
  }
  function flecks(x, y, n = 6) {
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const group = document.createElementNS(svg.namespaceURI, 'g');
    group.setAttribute('transform', 'translate(' + X(x) + ' ' + Y(y) + ')');
    for (let i = 0; i < n; i++) {
      const grain = document.createElementNS(svg.namespaceURI, 'circle');
      grain.setAttribute('r', 1 + (i % 5) * 0.25);
      group.append(grain);
      const dx = Math.sin(i * 2.39) * (10 + n);
      grain.animate(
        [
          { transform: 'translate(0,0)' },
          { transform: 'translate(' + dx + 'px,-' + ((i % 7) * 4 + 6) + 'px)', offset: 0.45 },
          { transform: 'translate(' + dx * 1.6 + 'px,2px)', opacity: 0 },
        ],
        { duration: 190 + i * 15, fill: 'forwards' },
      );
    }
    svg.querySelector('#effects').append(group);
    setTimeout(() => group.remove(), 500);
  }
  const annotations = '#plane text,#tags text,#rigging text,#terrain text,#launchArrow text';
  const masses = '#marble,#marbleB,[data-ball]';
  const shifted = [];
  // The impulse endpoint must stay at the exact angle and distance chosen.
  // Move any printed caption beneath it by the minimum free screen distance.
  function clearHandle(out) {
    const rect = (node) => node.getBoundingClientRect();
    const marks = [...out.querySelectorAll('.grip,[data-kick],text')].map(rect);
    const labels = [...svg.querySelectorAll(annotations)]
      .map((node) => ({ node, box: rect(node) }))
      .filter((o) => o.box.width);
    const bodies = [...svg.querySelectorAll(masses)].map(rect);
    const paper = rect(svg);
    const hits = (a, b) =>
      a.left < b.right + 1 && a.right > b.left - 1 && a.top < b.bottom + 1 && a.bottom > b.top - 1;
    for (const item of labels) {
      const { node, box } = item,
        obstacles = marks.filter((m) => hits(box, m));
      if (!obstacles.length) continue;
      const candidates = [];
      for (const m of obstacles) {
        candidates.push([0, m.top - box.bottom - 4], [0, m.bottom - box.top + 4]);
        if (!node.closest('#terrain'))
          candidates.push([m.left - box.right - 4, 0], [m.right - box.left + 4, 0]);
      }
      if (!node.closest('#terrain')) {
        for (const d of [12, 19, 27, 35])
          for (const x of [-d, 0, d]) for (const y of [-d, 0, d]) if (x || y) candidates.push([x, y]);
      }
      candidates.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
      for (const [dx, dy] of candidates) {
        const b = { left: box.left + dx, right: box.right + dx, top: box.top + dy, bottom: box.bottom + dy };
        if (b.left < paper.left || b.right > paper.right || b.top < paper.top || b.bottom > paper.bottom)
          continue;
        if (
          marks.some((a) => hits(a, b)) ||
          bodies.some((a) => hits(a, b)) ||
          labels.some((o) => o !== item && hits(o.box, b))
        )
          continue;
        const inv = node.getScreenCTM().inverse();
        node.setAttribute('dx', inv.a * dx + inv.c * dy);
        node.setAttribute('dy', inv.b * dx + inv.d * dy);
        item.box = b;
        shifted.push(node);
        break;
      }
    }
  }
  // Reserve space for the reading and its erase button together. In particular
  // the button must never cover the grip or a second, nearby, movable mass.
  function kickLabel(x, y, endX, endY, vertical, nearTop, adjusting, gripScale, delayed) {
    const { left, right, top: ceiling, bottom } = camera.localBounds;
    const z = Math.min(gripScale, 1.85);
    const offset = (adjusting ? 0 : 14) * z,
      w = (adjusting ? 77 : 59) * z,
      h = (delayed ? 23 : 16) * z;
    const step = 23 * z + h,
      side = w + 29 * z;
    const above = [endX, endY - step],
      below = [endX, endY + step];
    const sides = [
      [endX + side, endY],
      [endX - side, endY],
    ];
    const options = vertical
      ? [...sides, above, below]
      : endY < y
        ? [above, below, ...sides]
        : [below, above, ...sides];
    if (nearTop) options.unshift([start + 88, top + 39 * z]);
    if (level.kind === 'collision' && endY > ground - 38 && endY < ground + 76) {
      const row = ground + 54 + h;
      options.unshift([endX, row]);
      if (gripScale > 1.65) options.unshift([endX + side, row], [endX - side, row]);
    }
    options.push([x, y - R - step], [x, y + R + step], [x + side + R, y], [x - side - R, y]);
    // On narrow pages the printed dimensions can occupy all four sides.
    for (const dy of [step, 2 * step]) {
      for (const px of [endX + side, endX - side]) options.push([px, endY - dy], [px, endY + dy]);
    }
    const m = board().getScreenCTM();
    const ink = Array.from(svg.querySelectorAll(annotations + ',' + masses), (n) =>
      n.getBoundingClientRect(),
    ).filter((r) => r.width);
    let fallback;
    for (const [px, py] of options) {
      const cx = clamp(px, left + w + 3, right - w - 3),
        cy = clamp(py, ceiling + h + 3, bottom - h - 3);
      if (Math.abs(cx - endX) < w + 11 * gripScale && Math.abs(cy - endY) < h + 11 * gripScale) continue;
      const pos = { tx: cx - offset, ty: cy, z };
      fallback ??= pos;
      if (
        !ink.some(
          (b) =>
            m.e + (cx - w) * m.a < b.right &&
            m.e + (cx + w) * m.a > b.left &&
            m.f + (cy - h) * m.d < b.bottom &&
            m.f + (cy + h) * m.d > b.top,
        )
      )
        return pos;
    }
    return fallback || { tx: x - offset, ty: y - R - step, z };
  }
  function impulse(point, jx, jy, placed = false, adjusting = false) {
    for (const node of shifted) {
      node.removeAttribute('dx');
      node.removeAttribute('dy');
    }
    shifted.length = 0;
    const out = svg.querySelector('#impulse');
    const initial = svg.querySelector('#initialVelocity');
    const resting = svg.querySelector('#initialRest');
    if (initial) initial.style.display = point && point.id !== 'B' ? 'none' : '';
    if (resting) resting.style.display = point && point.id === 'B' ? 'none' : '';
    if (!point || !visible(point)) {
      if (run.sim?.kickUsed && kickFlash(run.sim)) return;
      if (out.firstChild) out.replaceChildren();
      return;
    }
    const x = X(point.x),
      y = Y(point.y);
    const angle = Math.atan2(-jy, jx);
    const magnitude = Math.hypot(jx, jy);
    const vx = Math.cos(angle),
      vy = Math.sin(angle);
    const { left, right, top: ceiling, bottom } = camera.localBounds;
    // Keep the arrowhead inside the paper even for a launch toward its top-left corner.
    const alongX = vx === 0 ? Infinity : vx < 0 ? (left + 8 - x) / vx : (right - 8 - x) / vx;
    const alongY = vy === 0 ? Infinity : vy < 0 ? (ceiling + 8 - y) / vy : (bottom - 8 - y) / vy;
    // Keep even weak impulse handles outside the mass. The editor compensates
    // for this inset, as well as clipping, at the start of a drag.
    const gripScale = clamp(1 / screenScale(), 0.58, 2.25);
    const length = Math.max(0, Math.min(R + 11 * gripScale + (magnitude * scale) / 4, alongX, alongY));
    const head = Math.max(0, length - (placed ? 6 * gripScale : 0));
    const tip = Math.min(13, head * 0.65);
    const endX = x + vx * length,
      endY = y + vy * length;
    const vertical = Math.abs(vy) > 0.65;
    const nearTop = level.h && x >= X(-8) && x < edge && Math.abs(y + R - top) < 6 && vy < 0.3;
    const delayed = !run.sim && run.kick?.tick > 0 && !adjusting;
    const { tx, ty, z } = kickLabel(x, y, endX, endY, vertical, nearTop, adjusting, gripScale, delayed);
    const reading = magnitude.toFixed(2).replace(/0$/, '') + ' N·s';
    out.innerHTML =
      move(
        x,
        y,
        `<g transform="rotate(${(angle * 180) / Math.PI})" fill="var(--red)" stroke-linejoin="round">
        <path d="M0 0H${head - tip * 0.5}" stroke="white" stroke-width="5.8"/>
        <path d="M0 0H${head - tip * 0.5}" stroke="var(--red)" stroke-width="2.7" ${delayed ? 'stroke-dasharray="6 3"' : ''}/>
        <path d="M${head} 0l${-tip} ${-tip * 0.45}v${tip * 0.9}Z" stroke="var(--red)"/>
        <circle r="3.5" stroke="white"/>
        ${placed ? `<path data-vector pointer-events="stroke" d="M${Math.min(R + 4, length * 0.7)} 0H${length}" stroke="transparent" stroke-width="16"/>` : ''}
      </g>`,
      ) +
      (placed
        ? `<g data-vector pointer-events="all"><title>끌어서 방향과 세기 조절</title>${handle(endX, endY, 'kick')}</g>`
        : '') +
      `<g transform="translate(${tx} ${ty}) scale(${z})">` +
      (placed && !adjusting
        ? '<g data-kick-value pointer-events="all"><title>충격량 고치기</title>' +
          '<rect x="-41" y="-18" width="82" height="36" fill="transparent"/>' +
          '<path d="M-36 ' + (delayed ? 21 : 10) + 'H36" stroke="var(--red)" stroke-dasharray="3 3"/>'
        : '') +
      label(0, delayed ? -3 : 6, (adjusting ? degree(jx, jy) + '° · ' : '') + reading, 'ticks red halo') +
      (delayed ? label(0, 17, Flight.clock(run.kickSeconds), 'ticks red halo') : '') +
      (placed && !adjusting
        ? '</g>' + move(
            56,
            0,
            `<g data-kick pointer-events="all"><title>튕기기 삭제</title><circle r="14" fill="white"/><path d="M-5 -5 5 5M5 -5 -5 5" stroke="var(--red)" stroke-width="2.1"/></g>`,
          )
        : '') +
      '</g>';
    if (placed && !adjusting) clearHandle(out);
  }
  function fieldVector(state, load, i = 0) {
    const arrow = svg.querySelector('#fieldForce' + (i ? (level.free ? i : 'B') : ''));
    const magnitude = load ? Math.hypot(load.fx, load.fy) : 0;
    if (magnitude < 0.01) {
      arrow.setAttribute('display', 'none');
      return;
    }
    const length = R + Math.min(110, 11 + 10 * Math.sqrt(magnitude));
    const tail = 'M' + (R + 0.5) + ' 0H' + (length - 5);
    arrow.setAttribute('display', 'inline');
    arrow.setAttribute(
      'transform',
      `translate(${X(state.x)} ${Y(state.y)}) rotate(${(-Math.atan2(load.fy, load.fx) * 180) / Math.PI})`,
    );
    arrow.children[0].setAttribute('d', tail);
    arrow.children[1].setAttribute('d', tail);
    arrow.children[2].setAttribute('d', `M${length} 0l-14 -5 3 5-3 5Z`);
  }
  function contactFlash(state) {
    const hit = state.lastContact;
    const mark = svg.querySelector('#impact');
    if (!hit || state.t - hit.t > 0.09) {
      mark.replaceChildren();
      return;
    }
    const phase = Math.max(0, state.t - hit.t) / 0.09;
    const angle = (Math.atan2(-hit.ny, hit.nx) * 180) / Math.PI;
    mark.innerHTML = move(
      X(hit.x),
      Y(hit.y),
      `<g transform="rotate(${angle}) scale(${0.85 + 0.6 * phase})" opacity="${1 - phase}">
        <circle r="2.4" fill="#111"/>
        <path d="M1-5 3-18 4-6ZM6-9 14-18 9-8ZM1 5 3 18 4 6ZM6 9 14 18 9 8Z" stroke="white" stroke-width=".8" fill="#111"/>
      </g>`,
    );
  }
  // Read the original impact point from the same timeline as the ball.
  // The accent also runs backwards with the playhead.
  function kickFlash(state) {
    const k = run.kick;
    const age = state.t - state.kickTime;
    if (age >= 0.15 || reduced()) return false;
    const pose = run.poses[k.tick],
      p = run.at(k.target, pose);
    const d = R + 8 + Math.hypot(k.jx, k.jy) * 1.5;
    const f = age / 0.15;
    svg.querySelector('#impulse').innerHTML = move(
      X(p.x),
      Y(p.y),
      `<g opacity="${1 - f * f}" transform="rotate(${-degree(k.jx, k.jy)}) translate(${-d - 12 * f} 0)" fill="var(--red)">
      <path d="M-21 0L0 -2V2ZM-13 -14L3 -10 2 -7ZM-13 14L3 10 2 7Z"/>
      <path d="M4 -6L13 0 4 6 6 0Z"/>
     </g>`,
    );
    return true;
  }
  // A short arrow on the measured path, one radius after separation.
  // It cannot point along a later velocity or project past the playhead.
  function outgoing(trace, depart, k, ball) {
    let x = trace[depart][k],
      y = trace[depart][k + 1],
      left = Physics.radius;
    for (let j = depart + 1; j < trace.length; j++) {
      const dx = trace[j][k] - x,
        dy = trace[j][k + 1] - y;
      const d = Math.hypot(dx, dy);
      if (d >= left) {
        const a = x + (dx * left) / d,
          b = y + (dy * left) / d;
        const alpha = clamp((Math.hypot(ball.x - a, ball.y - b) / Physics.radius - 1.15) * 2, 0, 1);
        if (!alpha) return '';
        return move(
          X(a),
          Y(b),
          `<path transform="rotate(${fmt((Math.atan2(-dy, dx) * 180) / Math.PI)})" d="M5 0L-5-3.5-3 0-5 3.5Z" fill="#222" opacity="${fmt(alpha)}"/>`,
        );
      }
      left -= d;
      x += dx;
      y += dy;
    }
    return '';
  }
  function drawGrains(state) {
    const grains = svg.querySelector('#grains');
    if (grains.childElementCount || state?.grains?.length)
      grains.innerHTML = FieldInk.grains(state, scale, X, Y);
  }
  function frame(state, trace, track) {
    const brushesChanged = sim?.grainBrushes !== state.grainBrushes;
    sim = state;
    if (brushesChanged) materials(Editor.ids);
    const x = X(state.x),
      y = Y(state.y);
    const points = run.points(state),
      focus = run.at(level.free ? Lab.watched : (level.observe ?? state.id), state) ?? state;
    Flight.track(level, state, focus);
    const starts = Assembly.design(level).balls;
    let minX = x,
      maxX = x,
      minY = y;
    function coord(x, y) {
      const u = X(x),
        v = Y(y);
      minX = Math.min(minX, u);
      maxX = Math.max(maxX, u);
      minY = Math.min(minY, v);
      return fmt(u) + ' ' + fmt(v);
    }
    const fadedBefore = level.free || state.inFlight ? trace.length - 150 : -1;
    const apparatus = level.free && level.links.some(Couplings.has);
    // A falling weight's trajectory and its string can coincide. Keep
    // the former dotted so a slack rope never looks like two strings.
    const dotted = level.free && !apparatus && level.links.some((link) => link.kind === 'rope');
    const first = state.pathCount - trace.length;
    let past = '',
      tips = '';
    for (let i = 0; i < points.length; i++) {
      const p = points[i],
        k = 2 * i;
      const depart = (state.departures?.[p.id] ?? -1) - first;
      const cut = Math.max(fadedBefore, depart);
      if (depart >= 0 && cut === depart) tips += outgoing(trace, depart, k, p);
      let last = first ? coord(trace[0][k], trace[0][k + 1]) : coord(starts[i].x, starts[i].y);
      let path = 'M' + last;
      const tail = svg.querySelector(i === 0 ? '#path' : i === 1 ? '#secondPath' : '#trail' + i);
      if (dotted && !tail.hasAttribute('data-trace')) {
        tail.setAttribute('data-trace', '');
        tail.setAttribute('stroke-dasharray', '1.2 4');
        tail.setAttribute('stroke-opacity', '0.52');
      }
      if (apparatus && (tail.ppm !== Plate.ppm || tail.focused !== (p === focus))) {
        tail.ppm = Plate.ppm;
        tail.focused = p === focus;
        tail.setAttribute('stroke', '#486199');
        tail.setAttribute('stroke-opacity', p === focus ? '0.64' : '0.35');
        tail.removeAttribute('stroke-dasharray');
        tail.setAttribute('stroke-width', Math.max(1.8, Math.min(3.2, 28 / Plate.ppm)));
      }
      for (let j = 0; j < trace.length; j++) {
        const pt = coord(trace[j][k], trace[j][k + 1]);
        if (pt !== last) path += 'L' + pt;
        last = pt;
        if (j === cut) {
          past += path;
          path = 'M' + pt;
        }
      }
      // Anchor dashes to the path, even when the tail scrolls or is rewound.
      const skipped = first + Math.max(0, cut);
      if ((i || dotted) && skipped && !apparatus) {
        const a = run.path[skipped];
        let n = tail.count || 0;
        let distance = tail.distance || 0;
        if (n > skipped || run.path[n] !== tail.start) {
          n = 0;
          distance = 0;
        }
        for (; n < skipped; n++) {
          const prev = run.path[n],
            next = run.path[n + 1];
          distance += Math.hypot(next[k] - prev[k], next[k + 1] - prev[k + 1]);
        }
        tail.start = a;
        tail.count = skipped;
        tail.distance = distance;
        tail.setAttribute('stroke-dashoffset', distance * scale);
      } else if (i || dotted) tail.removeAttribute('stroke-dashoffset');
      const end = coord(p.x, p.y);
      tail.setAttribute('d', path + (end === last ? '' : 'L' + end));
      if (!level.free)
        svg
          .querySelector(i ? '#marbleB' : '#marble')
          .setAttribute('transform', `translate(${X(p.x)} ${Y(p.y)})`);
    }
    const tracked = run.kick?.tick === run.tick ? run.at(run.kick.target) : focus;
    const { ox, oy } = camera;
    camera.follow(minX + ox, maxX + ox, minY + oy, paperX(tracked.x), paperY(tracked.y), R, track);
    // The paths above were built before the camera followed this frame.
    if (camera.ox !== ox || camera.oy !== oy) return frame(state, trace, track);
    renderApparatus(state);
    for (const update of moving) update(state);
    cast(points, state);
    drawGrains(state);
    contactFlash(state);
    const directions = svg.querySelector('#directions');
    if (directions.ink !== tips) {
      directions.innerHTML = tips;
      directions.ink = tips;
    }
    const faded = svg.querySelector('#fadedPath');
    if (past || faded.getAttribute('d')) faded.setAttribute('d', past);
    const marks = svg.querySelector('#hitmarks');
    const hits = state.hits.map((h) => h.x).join(',');
    if (marks.dataset.hits !== hits) {
      marks.dataset.hits = hits;
      marks.innerHTML = state.hits.map((hit) => dot(X(hit.x), hit.y == null ? ground : Y(hit.y), 3)).join('');
    }
    const end = svg.querySelector('#finishmark');
    if (state.done && points.length)
      end.innerHTML = move(
        X(focus.x),
        Y(focus.y),
        `<ellipse rx="${R + 9}" ry="${R + 7}" transform="rotate(-18)" fill="none" stroke="var(--red)" stroke-width="2.3"/>`,
      );
    else if (end.childElementCount) end.replaceChildren();
  }
  function grid(enabled) {
    svg.querySelector('#gridPaper').setAttribute('display', enabled ? 'inline' : 'none');
    camera.onMove();
  }
  function previousPath(trace) {
    const path = (i) => 'M' + trace.map((p) => fmt(X(p[i])) + ' ' + fmt(Y(p[i + 1]))).join('L');
    const d = trace?.length
      ? Array.from({ length: trace[0].length / 2 }, (_, i) => path(i * 2)).join('')
      : '';
    svg.querySelector('#lastPath').setAttribute('d', d);
  }
  function copyGuide(parts, dx, dy, invalid) {
    const root = svg.querySelector('#ghost');
    let group = root.querySelector('[data-copy-guide]');
    if (!group) {
      group = document.createElementNS(svg.namespaceURI, 'g');
      group.setAttribute('data-copy-guide', '');
      const source = '#rigging > [data-part], #devices > [data-id], #board > [data-ball]';
      for (const node of svg.querySelectorAll(source)) {
        const id = node.dataset.part ?? +node.dataset.id;
        if (!parts.has(id)) continue;
        const copy = node.cloneNode(true);
        for (const item of [copy, ...copy.querySelectorAll('*')]) {
          item.removeAttribute('id');
          for (const key of Object.keys(item.dataset)) delete item.dataset[key];
        }
        group.append(copy);
      }
      root.replaceChildren(group);
    }
    group.setAttribute('transform', 'translate(' + dx * scale + ' ' + -dy * scale + ')');
    group.setAttribute('opacity', invalid ? '0.45' : '1');
  }
  function ghost(items = [], invalid = false) {
    const root = svg.querySelector('#ghost');
    if (!items.length) {
      root.replaceChildren();
      return;
    }
    const art = {
      lines: segment,
      springs: (s) => spring(s, false, 0),
      fans: (f) => fan(f, true, 0, true),
      magnets: magnet,
      sand: strokeArt,
      patches: (s, selected) => strokeArt(s, selected, true),
    };
    let result = items.map(({ key, item, drive }) => {
      const drawing = art[key]?.(item, false) || '';
      if (key !== 'lines' || item.pivot == null) return drawing;
      const motor = drive ?? world.motors.find((m) => m.target === item.id);
      if (!motor) return drawing;
      const hub = Hinges.at(item, item.pivot);
      return drawing + move(X(hub.x), Y(hub.y), motorRig(motor, true));
    }).join('');
    if (invalid) {
      const b = Objects.bounds(items);
      result += move(
        X(b.x),
        Y(b.y),
        '<circle r="13" fill="#fff" stroke="var(--red)" stroke-width="2"/>' +
          line('M-9-9L9 9', 2.5, 'style="stroke:var(--red)"'),
      );
    }
    root.innerHTML = result;
  }
  function box(a, b) {
    svg.querySelector('#guides').innerHTML =
      `<rect x="${X(Math.min(a.x, b.x))}" y="${Y(Math.max(a.y, b.y))}" width="${Math.abs(a.x - b.x) * scale}" height="${Math.abs(a.y - b.y) * scale}" class="bound"/>`;
  }
  function guide(p, type, size = 0.96) {
    let art = '';
    if (p) {
      const d = (size * scale) / 2;
      if (Objects.brush(type) || type === 'erase')
        art = move(X(p.x), Y(p.y), `<circle r="${d}" class="dash" />`);
      else if (type === 'snap')
        art = move(X(p.x), Y(p.y), '<circle r="10" fill="none" stroke="var(--red)" stroke-width="2"/>');
      else if ((type === 'surface' || type === 'floor') && Orbit.system(level, Physics.radius)) {
        const globe = Orbit.system(level, Physics.radius);
        const bounds = camera.bounds;
        const from = Math.max(globe.cx - Orbit.earth, (bounds.left - edge) / scale - 1);
        const to = Math.min(globe.cx + Orbit.earth, (bounds.right - edge) / scale + 1);
        let d = groundArc(globe, from, to, 5);
        if (type === 'surface' && level.h)
          d += `M${X(-8)} ${top - camera.oy + 5}H${X(0) - 5}V${ground - camera.oy}`;
        if (type === 'surface' && level.slope) {
          const slope = Mechanics.slope(level, Physics.radius);
          d += `M${X(slope.x)} ${Y(slope.y) + 4}L${X(slope.end)} ${ground - camera.oy + 4}`;
        }
        art = line(d, 7, 'style="stroke:var(--red)" opacity=".3"');
      } else if (type === 'surface' && !level.h) {
        const slope = level.slope ? Mechanics.slope(level, Physics.radius) : null;
        const floor =
          level.pivot || level.wheel ? '' : `M${camera.localBounds.left} ${ground - camera.oy + 5}H${camera.localBounds.right}`;
        art = line(
          floor + (slope ? `M${X(slope.x)} ${Y(slope.y) + 4}L${X(slope.end)} ${ground - camera.oy + 4}` : ''),
          7,
          'style="stroke:var(--red)" opacity=".3"',
        );
      } else if (type === 'surface')
        art = line(
          `M${Math.min(camera.localBounds.left, X(-8))} ${ground - camera.oy + 5}H${X(-8)}V${top - camera.oy + 5}H${X(0) - 5}V${ground - camera.oy + 5}H${Math.max(X(0), camera.localBounds.right)}`,
          7,
          'style="stroke:var(--red)" opacity=".3"',
        );
      else if (type === 'floor')
        art = line(
          !level.h ? `M${camera.localBounds.left} ${ground - camera.oy + 5}H${camera.localBounds.right}` : `M${Math.min(camera.localBounds.left, X(-8))} ${ground - camera.oy + 5}H${X(-8)} M${X(0)} ${ground - camera.oy + 5}H${Math.max(X(0), camera.localBounds.right)}`,
          7,
          'style="stroke:var(--red)" opacity=".3"',
        );
      else if (type === 'point') art = move(X(p.x), Y(p.y), '<path class="dash" d="M-20 0h40M0-20v40"/>');
    }
    svg.querySelector('#guides').innerHTML = art;
  }
  // A temporary second view of the same SVG, only while a finger
  // covers a joint. Never zoom or pan the actual sheet during a drag.
  function note(e, caption, invalid = false, focus) {
    const out = $('#floatNote');
    if (!caption) {
      out.hidden = true;
      if (out.firstElementChild) out.replaceChildren();
      return;
    }
    const touch = e.pointerType === 'touch', b = svg.getBoundingClientRect();
    const close = focus && touch && !invalid && b.height >= 160 && screenScale() < 1.45;
    if (close) {
      if (!out.firstElementChild) {
        out.innerHTML = '<svg width="144" height="54" aria-hidden="true">' +
          '<use href="#rigging"/><use href="#devices"/><use href="#ghost"/><use href="#guides"/></svg><span></span>';
      }
      const z = clamp(screenScale() * 2.5, 1.08, 1.75);
      out.firstElementChild.setAttribute('viewBox',
        [X(focus.x) - 72 / z, Y(focus.y) - 24 / z, 144 / z, 54 / z].join(' '));
      out.lastElementChild.textContent = caption;
    } else out.textContent = caption;
    out.hidden = false;
    out.classList.toggle('warn', invalid);
    const x = e.clientX - b.left, y = e.clientY - b.top;
    const w = out.offsetWidth, h = out.offsetHeight;
    const dy = h + (touch ? 42 : 17);
    const above = y >= dy || y + dy > b.height;
    let left = x - w / 2;
    if (touch && above && y < dy) left = x < b.width / 2 ? x + 32 : x - w - 32;
    out.style.left = clamp(left, 4, b.width - w - 4) + 'px';
    out.style.top = clamp(above ? y - dy : y + (touch ? 42 : 22), 4, b.height - h - 4) + 'px';
  }
  const shifting = new Set();
  function shiftDevices(ids, dx, dy) {
    for (const node of svg.querySelectorAll('#devices > [data-id]')) {
      if (!ids.has(+node.dataset.id)) continue;
      shifting.add(node);
      node.style.transform = 'translate(' + dx * scale + 'px,' + -dy * scale + 'px)';
    }
  }
  function clearGuide() {
    for (const node of shifting) node.style.removeProperty('transform');
    shifting.clear();
    ghost();
    guide();
    note();
    cursor(0, 0, null);
  }
  function magnify(objects) {
    const entries = objects.filter((o) => Objects.keys.includes(o.key));
    if (!entries.length && (level.pivot || level.wheel)) {
      // Leave room for the end of the arc and the labels on both sides.
      const radius = level.pivot ? delta(Physics.startPoint(level), level.pivot) : 0;
      const fitArc = svg.viewBox.baseVal.width / (2 * scale * (radius + 1.75));
      camera.centerAt(460, 192, level.wheel ? 1.15 : Math.min(1.34, fitArc));
      return;
    }
    let z = svg.clientWidth < 600 ? 2.05 : 1.34;
    let anchor = entries.length ? Objects.bounds(entries) :
      (sim && level.observe && run.at(level.observe)) || sim || Physics.startPoint(level);
    if (!entries.length && !level.free && !sim) {
      // Keep the starting ball and the edge of the table, second ball or
      // foot of the incline in the same close-up. Range questions start
      // at x = -6, well outside a view centred on the middle of the ruler.
      const end = level.h ? 0 : level.slope ? Mechanics.slope(level, Physics.radius).end : level.second?.x;
      if (end != null) {
        const padding = level.kind === 'collision' ? 3.6 : 2.3;
        z = Math.min(z, svg.viewBox.baseVal.width / (scale * (Math.abs(end - anchor.x) + 2 * padding)));
        anchor = { x: (end + anchor.x) / 2, y: anchor.y };
      }
    }
    anchor ??= { x: 2, y: level.h * 0.5 };
    camera.centerAt(paperX(anchor.x), paperY(anchor.y), z);
  }
  function sync(state, ids) {
    sim = state;
    materials(ids);
    if (state) drawGrains(state);
    devices(ids);
    if (level.free && mode === 'edit') drawMatter();
    else cast(run.points(state), state);
  }
  return {
    camera,
    fitStart,
    homePose,
    fieldVector,
    drawMatter,
    shiftDevices,
    copyGuide,
    buildGuide,
    alignment,
    visible,
    paperPoint,
    localPoint,
    worldPoint,
    magnify,
    grid,
    ghost,
    guide,
    note,
    clearGuide,
    box,
    previousPath,
    sync,
    cover,
    sphere,
    setup,
    viewport,
    target,
    spaceAnswer,
    frame,
    pos,
    impulse,
    cursor,
    flecks,
    get scale() {
      return scale;
    },
    get radius() {
      return R;
    },
    get ppm() {
      return scale * screenScale();
    },
    get maxY() {
      return (ground - R - camera.bounds.top - 10) / scale;
    },
  };
})();
