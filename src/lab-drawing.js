// The editable drawings use the same nodes, radii and real joint endpoints as the solver.
function drawLab(l, { svg, X, Y, R, scale, ground, mode, line, label, move, handle, stringPath }) {
  const find = (id) => svg.querySelector('#' + id),
    edit = mode === 'edit';
  const rigging = find('rigging'),
    launch = find('launchArrow'),
    tags = find('tags'),
    plane = find('plane');
  rigging.removeAttribute('pointer-events');
  const touch = matchMedia('(pointer: coarse)').matches;
  const red = 'var(--red)',
    dark = '#161616',
    dashes = 'stroke-dasharray="5 5"';
  const tr = (x, y) => `translate(${X(x)} ${Y(y)})`;
  const at = (p) => tr(p.x, p.y);
  const ink = rigLayer(rigging, !edit);
  // Keep the blue comparison on the corresponding apparatus, including
  // joints and gears whose SVG is retained across animation frames.
  const chart = (id) => !edit && id === HistoryPlot.compared ? ' data-chart="other"' : '';
  const part = (id) => inkAttribute('data-part', id) + chart(id);
  const machines = machineInk(X, Y, scale, ink.attr, part);
  const axis = (hot = false) =>
    `<circle r="16" fill="transparent"/><circle r="9" stroke="${hot ? red : dark}" fill="white" stroke-width="2"/><circle r="3.8" fill="${hot ? red : dark}"/>`;
  const spokes = Array.from(
    { length: 6 },
    (_, i) =>
      `<path transform="rotate(${60 * i})" d="M-4 -8 L-2 -50h4L4 -8" stroke="currentColor" stroke-width="1.3" fill="none"/>`,
  ).join('');
  function wheel(w, turn, hot = false, attr = ink.attr) {
    const s = (w.r * scale) / 58;
    const hub = Math.min(1, w.r * scale / 24);
    return '<g ' + attr('transform', at(w)) + '>' +
      `<g transform="scale(${s})">${w.hub ? '' : '<path d="M-38 -79H38M0 -79V0" stroke="currentColor" stroke-width="2"/><rect x="-38" y="-86" width="76" height="7" fill="url(#hatch)"/>'}
      <circle r="58" fill="white" stroke="currentColor" stroke-width="2.5"/>
      <circle r="54" fill="none" stroke="currentColor"/><circle r="51" fill="none" stroke="currentColor"/>
      <g ${attr('transform', 'rotate(' + turn + ')')}>${spokes}<circle cy="-46" r="2" fill="currentColor"/></g></g>
      <g transform="scale(${hub})">${axis(hot)}</g></g>`;
  }
  const plate = svg.querySelector('#marble');
  const marbles = l.balls.map((b, i) => {
    const node = i === 0 ? plate : plate.cloneNode(true);
    if (i) {
      node.id = 'marble' + b.id;
      plate.after(node);
      const f = find('fieldForce').cloneNode(true);
      f.id = 'fieldForce' + i;
      find('fieldForce').after(f);
      const path = svg.querySelector('#secondPath');
      if (i > 1) {
        const other = path.cloneNode(false);
        other.id = 'trail' + i;
        other.setAttribute('stroke-dasharray', i % 2 ? '3 3' : '6 3 1 3');
        path.after(other);
      }
    }
    node.dataset.part = b.id;
    node.dataset.ball = b.id;
    return node;
  });
  if (!l.balls.length) plate.setAttribute('display', 'none');
  if (l.slope) {
    const ramp = Mechanics.slope(l, Physics.radius),
      x = X(ramp.x),
      y = Y(ramp.y),
      u = X(ramp.end);
    plane.innerHTML =
      `<path d="M${x} ${ground}V${y}L${u} ${ground}Z" fill="white" stroke="#111" stroke-width="1.6"/>
      <path d="M${x} ${y}L${u} ${ground}h-19L${x} ${y + 11}Z" fill="url(#hatch)"/>` +
      line(`M${u - 68} ${ground}a68 68 0 0 1 ${68 * (1 - ramp.c)} ${-68 * ramp.s}`) +
      label(u - 102, ground - 18, l.slope + '°', 'halo');
  } else if (!l.h && !l.plan && !Orbit.system(l, Physics.radius)) {
    plane.innerHTML = label(854, ground - 17, l.moon ? '달 표면' : '지면', 'kr halo');
  }
  function linkArt(scene, j, a, b, active, thread) {
    const xa = X(a.x),
      ya = Y(a.y),
      xb = X(b.x),
      yb = Y(b.y);
    let path = `M${xa} ${ya}L${xb} ${yb}`,
      art = '';
    const stroke = (w, attrs = '') =>
      `<path ${ink.attr('d', path)} fill="none" stroke="currentColor" stroke-width="${w}" ${attrs}/>`;
    if (j.kind === 'pulley') {
      const w = Assembly.wheel(scene, j),
        offset = a.y - Assembly.node(scene, j.a).y;
      path = `M${xa} ${ya}V${Y(w.y)}M${xb} ${yb}V${Y(w.y)}`;
      art =
        stroke(2, 'stroke-linecap="round"') +
        wheel(w, (offset * (a.x < b.x ? 1 : -1) * 180) / Math.PI / w.r);
    } else if (j.kind === 'rope') {
      path = thread;
      art = (edit ? '<title>실을 끌면 연결된 장치가 함께 움직입니다. 매듭을 끌어 다시 묶으세요.</title>' : '') +
        stroke(active ? 3 : 2.1, 'style="stroke:currentColor" stroke-linecap="round"');
    } else {
      const width = (j.width ?? 0.12) * scale;
      art = stroke(width) + stroke(Math.max(0.65, width - 2.7), 'style="stroke:white"');
    }
    // A generous grab area should follow the cord without protruding
    // into neighbouring parts at a sharp turn around a wheel.
    art += stroke(clamp((touch ? 26 : 15) * scale / Plate.ppm, 16, touch ? 76 : 58),
      'stroke-linejoin="round" style="stroke:transparent;pointer-events:stroke"');
    if (j.axis != null) {
      const p = Assembly.between(a, b, j.axis);
      art += `<g transform="${at(p)}" data-rod-axis>${axis(active)}${active && edit ? '<circle r="13.7" stroke="var(--red)" stroke-width="1.5" fill="none"/>' : ''}</g>`;
    }
    return `<g ${part(j.id)} class="tie" color="${active ? red : dark}">${art}</g>`;
  }
  function speedMark(p, active) {
    const angle = (-p.angle * Math.PI) / 180,
      dx = Math.cos(angle),
      dy = Math.sin(angle);
    const { left, right, top, bottom } = Plate.camera.localBounds,
      x = X(p.x),
      y = Y(p.y);
    if (x < left - R || x > right + R || y < top - R || y > bottom + R) return '';
    const len = Math.max(
      R + 12,
      Math.min(
        Lab.launchLength(p.v) * scale,
        dx < 0 ? (left + 12 - x) / dx : dx > 0 ? (right - 12 - x) / dx : Infinity,
        dy < 0 ? (top + 12 - y) / dy : dy > 0 ? (bottom - 12 - y) / dy : Infinity,
      ),
    );
    const c = active ? red : dark;
    const part = `<g transform="${at(p)} rotate(${-p.angle})" data-part="${p.id}" data-velocity>
      ${active ? `<path d="M${R + 3} 0H${len}" fill="none" stroke="transparent" stroke-width="${touch ? 24 : 14}" vector-effect="non-scaling-stroke" pointer-events="stroke"/>` : ''}
      <path d="M${R + 3} 0H${len - 4}m-10 -5 10 5-10 5" stroke="${c}" fill="none" stroke-width="1.9" stroke-linejoin="round"/>
      ${active ? handle(len, 0, 'launch') : ''}</g>`;
    const span = (R + len) * 0.5,
      vertical = Math.abs(dy) > 0.65;
    // A launch label beside the mass needs enough room for the first
    // digit, including the white halo of the mass label above it.
    const speed = Flight.speed(p.v);
    const textScale = Math.max(1, 0.47 * scale / Plate.ppm);
    const half = speed.length * 5 * textScale;
    const offset = vertical ? dx * span + (dx < -0.1 ? -1 : 1) * (half + 9)
      : Math.sign(dx) * Math.max(Math.abs(dx) * span, 44 * textScale + half);
    const tx = clamp(x + offset, left + half, right - half);
    const ty = y + dy * span + (vertical ? 5 : -15);
    return (
      part +
      (p.v > 0 && len > R + 35 ? label(tx, ty, speed, 'halo ticks ' + (active ? 'red' : '')) : '')
    );
  }
  const guides = document.createElementNS(svg.namespaceURI, 'g');
  guides.setAttribute('pointer-events', 'none');
  rigging.before(guides);
  const knots = document.createElementNS(svg.namespaceURI, 'g');
  knots.setAttribute('pointer-events', 'none');
  tags.before(knots);
  // Each straight strand pulls on the two bodies at its ends. Show the
  // directions on a single string, or the one chosen for measurement.
  function pulls(path, reverse = false) {
    const z = clamp(scale / Plate.ppm, 0.55, 2.4);
    return path.spans.map((s) => {
      if (s.length * scale < 46 * z) return '';
      const angle = -Math.atan2(s.v, s.u) * 180 / Math.PI + (reverse ? 180 : 0);
      return [0.34, 0.66].map((t, i) => {
        const p = Assembly.between(s.a, s.b, t);
        return move(X(p.x), Y(p.y), `<path data-pull transform="rotate(${angle + i * 180}) scale(${z})"
          d="M5 0 -6 -5 -4 0 -6 5Z" fill="${red}" stroke="white" stroke-width="0.8"/>`);
      }).join('');
    }).join('');
  }
  function draw(state, scene = l, layout = run.world) {
    const selection = edit ? Lab.selected : Lab.observed;
    const B = scene.balls,
      points = state ? run.points(state) : B;
    const ref = state && !state.sky && HistoryPlot.reference;
    const node = (id) => Rigging.point(scene, layout, id, state, points);
    let art = machines.field(scene.fieldBox, scene.induction),
      names = '',
      vectors = '',
      drawing = '';
    const spin = new Map(), route = edit ? Lab.route ?? [] : [];
    const complex = scene.links.some(Couplings.has) || scene.gears?.length;
    const sparse = complex && (B.length > 5 || Plate.ppm < 24);
    const lanes = complex && machines.lanes(scene.links);
    if (scene.gears?.length) {
      const phases = Gears.phases(scene);
      for (const g of scene.gears) {
        const hot = g.id === selection || (edit && Lab.prefer === g.id);
        art += machines.gear(g, phases?.get(g.id)?.phase ?? 0, state?.gears?.[g.id], hot, edit);
      }
    }
    for (const [i, b] of B.entries()) if (b.guide != null) art += machines.guide(b, points[i]);
    let marks = '';
    if (complex && scene.pins.length) {
      const top = Math.max(...scene.pins.map((p) => p.y));
      const roof = scene.pins.filter((p) => p.y === top).map((p) => X(p.x));
      if (roof.length >= 3) {
        const x = Math.min(...roof) - 32, right = Math.max(...roof) + 32;
        const y = Y(top) - 8;
        art += `<rect x="${x}" y="${y - 9}" width="${right - x}" height="9" fill="url(#hatch)" pointer-events="none"/>` +
          line('M' + x + ' ' + y + 'H' + right, 2.4, 'pointer-events="none"');
      }
    }
    for (const j of scene.links) {
      const a = node(j.a), b = node(j.b);
      if (!a || !b) continue;
      const hot = selection === j.id;
      let thread;
      if (j.kind === 'rope') {
        const spec = Rigging.design(scene, state ? run.design : layout, j);
        if (!spec) continue;
        const meter = state?.cords?.[j.id];
        const route = state ? spec.wheels.map((w) => Rigging.center(scene, layout, w, state, points)) : spec.wheels;
        if (route.some((w) => !w)) continue;
        const path = state ? Rigging.path(a, b, route, meter?.turns) : spec.initial;
        thread = stringPath(path, route, meter?.slack ?? spec.slack);
        const show = hot || (!selection && scene.links.length === 1) ||
          (selection && (j.a === selection || j.b === selection || j.via?.some((w) => w.id === selection)));
        if (show && meter?.tension > 0.00001 && meter.slack < 0.0001) marks += pulls(path);
        for (const k of path.active) {
          const w = spec.wheels[k];
          if (!spin.has(w.id)) spin.set(w.id, -w.side * (meter?.travel[k] ?? 0) * 180 / (Math.PI * w.r));
        }
      }
      if (j.kind === 'rope' || Couplings.has(j)) {
        for (const [key, p] of [['a', a], ['b', b]]) {
          if (j[key].rod != null || j[key].gear)
            marks += move(X(p.x), Y(p.y), `<circle r="4.3" fill="white" stroke="${hot ? red : dark}" stroke-width="2"/>`);
          if (hot && edit)
            marks += `<g transform="${at(p)}" data-part="${j.id}" data-knot="${key}" pointer-events="all">
              <title>끌어서 다른 곳에 묶기</title><circle r="16" fill="transparent"/>
              <circle r="9" fill="white" stroke="${red}" stroke-width="2"/><circle r="3" fill="${red}"/></g>`;
        }
      }
      if (Couplings.has(j)) {
        const rest = j.kind === 'damper' && state ? Couplings.span(scene, run.design, j) : null;
        art += machines.element(j, a, b, lanes.get(j.id), hot, rest);
        const value = state?.axial?.[j.id];
        if (hot && Math.abs(value?.force) > 0.00001)
          marks += pulls({ spans: [Rigging.tangent(a, b)] }, value.force < 0);
      } else art += linkArt(scene, j, a, b, hot, thread);
    }
    const wheels = Rigging.wheels(scene, layout, state, points);
    if (edit && Lab.start && route.length) {
      const path = [Lab.start, ...route].map((p) => X(p.x) + ' ' + Y(p.y)).join('L');
      art += line('M' + path, 2, 'style="stroke:var(--red)" stroke-dasharray="5 4" pointer-events="none"');
    }
    for (const w of wheels) {
      const index = route.findIndex((q) => q.id === w.id);
      const hot = selection === w.id || index >= 0 ||
        (edit && Assembly.get(scene, selection)?.via?.some((q) => q.id === w.id));
      const turn = spin.get(w.id) || 0;
      const face = wheel(w, turn, hot);
      art += `<g ${part(w.id)} class="tie" color="${hot ? red : dark}">${face}</g>`;
      // A small sheave shares its centre with the load. Put the rim in
      // front of the ball so it stays legible at the specified radius.
      if (typeof w.hub === 'string' && w.r <= Physics.radius + 0.08)
        marks += `<g data-rim="${w.id}"${chart(w.id)} color="${hot ? red : dark}">${wheel(w, turn, hot, inkAttribute)}</g>`;
      if (edit && (hot || Lab.tool === 'rope' || Lab.tool === 'reroute' || (!sparse && scene.wheels.length > 1))) {
        const x = X(w.x), left = x + w.r * scale + 54 > Plate.camera.localBounds.right;
        names += label(x + (left ? -1 : 1) * (w.r * scale + 17), Y(w.y) - w.r * scale,
          'P' + w.id.slice(1), 'ticks halo ' + (hot ? 'red' : ''));
      }
      if (index >= 0) marks += move(X(w.x), Y(w.y), '<circle r="12" fill="var(--red)"/>' +
        `<text y="6" text-anchor="middle" style="fill:white;font:700 17px var(--sans)">${index + 1}</text>`);
    }
    if (edit && Lab.motorPin)
      marks += move(X(Lab.motorPin.x), Y(Lab.motorPin.y),
        '<circle r="15" stroke="var(--red)" stroke-dasharray="4 3" fill="white" stroke-width="2"/>' +
        '<circle r="5" fill="var(--red)"/>');
    if (edit && Lab.start)
      marks += move(X(Lab.start.x), Y(Lab.start.y), '<circle r="7" fill="var(--red)" stroke="white" stroke-width="2"/>');
    if (edit && (['rope', 'motor', 'pin', 'rod', 'joint', 'pulley', 'ball'].includes(Lab.tool) ||
        Object.hasOwn(Couplings.names, Lab.tool))) {
      const bars = [...layout.lines.filter((o) => !o.bend), ...scene.links.filter((j) => j.kind === 'rod')];
      for (const bar of bars) {
        if (Lab.prefer != null && Lab.prefer !== bar.id) continue;
        if (['joint', 'rod', 'ball'].includes(Lab.tool) && (typeof bar.id !== 'number' || bar.kind !== 'rod')) continue;
        if (Lab.tool === 'motor') {
          const axis = Motors.bearing(scene, layout, bar.id);
          if (axis)
            marks += move(X(axis.x), Y(axis.y), '<circle r="17.5" stroke="var(--red)" stroke-dasharray="4 3" fill="none" stroke-width="1.8"/>');
          continue;
        }
        const ends = typeof bar.id === 'number' ? Objects.ends(bar) : Assembly.ends(scene, bar);
        const marksAt = delta(...ends) * Plate.ppm > 100 ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1];
        for (const t of marksAt) {
          const p = Assembly.between(...ends, t);
          marks += move(X(p.x), Y(p.y), '<circle r="4.5" stroke="var(--red)" fill="white" stroke-width="1.8"/>');
        }
      }
    }
    // The balls are printed above the bars. Keep the selected bar's
    // covered handles reachable until the selection is cleared.
    const picked = edit && Editor.selected;
    const bar = picked?.kind === 'rod' && layout.lines.find((o) => o.id === picked.id);
    if (bar && Hinges.loaded(scene, bar.id)) {
      let handles = '';
      for (const [t, role] of [[0, 'first'], [1, 'second'], [bar.pivot, 'pin']]) {
        if (t == null) continue;
        const p = Hinges.at(bar, t);
        if (!B.some((b) => b.mount?.rod === bar.id && delta(p, b) < Physics.radius)) continue;
        handles += handle(X(p.x), Y(p.y), role);
      }
      marks += `<g data-rig="lines" data-id="${bar.id}" pointer-events="all">${handles}</g>`;
    }
    knots.innerHTML = marks;
    for (const p of scene.pins)
      art += `<g transform="${at(p)}" data-part="${p.id}"><circle r="16" fill="transparent"/>${bearingRig(p.id === selection)}${(!complex && scene.pins.length < 4) || p.id === selection ? label(0, -18, edit || scene.pins.length > 1 ? 'O' + p.id.slice(1) : 'O', 'math halo') : ''}</g>`;
    for (const g of Assembly.groups(scene)) {
      if (!g.links.length) continue;
      const c = g.pivot || {
        x: g.balls.reduce((s, b) => s + node(b.id).x * b.m, 0) / g.mass,
        y: g.balls.reduce((s, b) => s + node(b.id).y * b.m, 0) / g.mass,
      };
      if (g.pivot && !g.fixed) {
        if (g.links.some((j) => j.axis != null)) names += label(X(c.x) + 21, Y(c.y) - 14, 'O', 'math halo');
        for (const b of g.balls) {
          const r = delta(c, b) * scale;
          if (r > R)
            drawing += `<circle cx="${X(c.x)}" cy="${Y(c.y)}" r="${r}" stroke="#888" stroke-opacity=".7" stroke-width="1.05" fill="none" ${dashes}/>`;
        }
      }
      for (const b of g.balls) {
        if (!b.drive) continue;
        const p = node(b.id),
          a = Math.atan2(p.y - c.y, p.x - c.x) + ((b.drive > 0 ? 1 : -1) * Math.PI) / 2;
        const dx = Math.cos(a),
          dy = -Math.sin(a);
        art += move(
          X(p.x),
          Y(p.y),
          `<g transform="rotate(${(-a * 180) / Math.PI})">${line('M' + (R + 3) + ' 0h59', 2, 'marker-end="url(#head)"')}</g>`,
        );
        names += label(
          X(p.x) + (R + 44) * dx - dy * 34,
          Y(p.y) + (R + 44) * dy + dx * 34,
          Math.abs(b.drive) + ' N',
          'ticks halo',
        );
      }
    }
    if (edit && guides.innerHTML !== drawing) guides.innerHTML = drawing;
    if (!edit && !guides.childElementCount && drawing) guides.innerHTML = drawing;
    // Name the mass beside it when a rail leaves no room above its rim.
    const screens =
      edit && layout.lines.length ? Occlusion.screens(scene, layout, state, points) : null;
    for (let i = 0; i < B.length; i++) {
      const b = B[i],
        p = points[i],
        hot = selection === b.id;
      const n = marbles[i];
      if (!n) continue;
      n.setAttribute('transform', at(p));
      n.classList.toggle('pickedBall', hot);
      if (b.fixed) names += move(X(p.x), Y(p.y), axis(true));
      const prior = hot && ref?.ball && ref.probe === b.id && Measures.sample(ref, state);
      if (prior) {
        const z = scale / Plate.ppm, rim = Math.max(R + 4 * z, 7 * z);
        names += `<g data-reference="${b.id}" fill="none" stroke="#245582" stroke-width="${1.7 * z}">
          <path d="M${X(p.x)} ${Y(p.y)}L${X(prior.x)} ${Y(prior.y)}" stroke-dasharray="${3 * z} ${3 * z}"/>
          <circle cx="${X(prior.x)}" cy="${Y(prior.y)}" r="${rim + 2 * z}" stroke-dasharray="${4 * z} ${2 * z}"/>
          <circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${rim}" stroke="${red}"/></g>`;
      } else if (hot || (edit && Lab.first === b.id))
        names += `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${R + 5}" fill="none" stroke="var(--red)" stroke-width="1.9"/>`;
      if (!edit && HistoryPlot.compared === b.id)
        names += `<rect x="${X(p.x) - R - 5}" y="${Y(p.y) - R - 5}" width="${2 * R + 10}" height="${2 * R + 10}"
          stroke="#245582" stroke-width="2" stroke-dasharray="5 3" fill="none" pointer-events="none"/>`;
      const active = edit && !b.fixed && !b.mount && (hot || (!selection && !Lab.tool && i === 0 && b.v > 0));
      if (edit && !b.fixed && !b.mount && (active || b.v > 0)) vectors += speedMark(b, active);
      if (b.mount?.gear || (b.mount && picked?.id !== b.mount.rod && layout.lines.some((o) => o.id === b.mount.rod)))
        names += move(X(p.x), Y(p.y), '<circle r="4.5" stroke="black" fill="white" stroke-width="1.7"/>');
      if (b.charge) names += move(X(p.x), Y(p.y), '<path d="M-7 0H7' + (b.charge > 0 ? 'M0 -7V7' : '') +
        '" stroke="#111" stroke-width="5"/><path d="M-7 0H7' + (b.charge > 0 ? 'M0 -7V7' : '') +
        '" stroke="white" stroke-width="2.5"/>');
      if (b.driveForce?.force) {
        const f = Mechanics.amplitude(b.driveForce, state?.t || 0);
        const len = 54 * Math.abs(f / b.driveForce.force);
        if (len > 3) names += move(X(p.x), Y(p.y),
          '<g transform="rotate(' + (-b.driveForce.angle + (f < 0 ? 180 : 0)) + ')">' +
          line('M' + (R + 2) + ' 0h' + len, 2, 'marker-end="url(#head)"') + '</g>');
      }
      if ((sparse || (!edit && complex)) && !hot) continue;
      if (sparse && hot && !edit) {
        const z = scale / Plate.ppm;
        const sign = prior && prior.y > p.y ? 1 : -1;
        const y = Y(p.y) + 4 * z + sign * (Math.max(R, 4 * z) + 14 * z);
        names += `<text x="${X(p.x)}" y="${y}" text-anchor="middle" fill="${red}" stroke="white"
          style="font:700 ${12 * z}px var(--sans);paint-order:stroke" stroke-width="${3 * z}">${b.id}</text>`;
        continue;
      }
      const pulley = scene.links.find((j) => j.kind === 'pulley' && (j.a === b.id || j.b === b.id));
      const linked = scene.links
        .filter((j) => (j.kind === 'rope' || Couplings.has(j)) && (j.a === b.id || j.b === b.id))
        .map((j) => {
          const from = j.a === b.id;
          const guide = from ? j.via?.[0] : j.via?.at(-1);
          return guide ? wheels.find((w) => w.id === guide.id) : node(from ? j.b : j.a);
        }).filter(Boolean);
      const roof =
        screens &&
        !b.v &&
        !linked.length &&
        Occlusion.stop(screens, { x: p.x, y: p.y, u: 0, v: 1 }, 1.55, p.id) < 1.55;
      const heading = b.angle * Math.PI / 180;
      const lifting = edit && b.v && Math.sin(heading) > 0.12;
      const shift =
        wheels.some((w) => w.hub === b.id) ||
        roof ||
        pulley ||
        b.drive ||
        linked.length > 1 ||
        lifting;
      const crowded = points.some((q) => q !== p && Math.abs(q.y - p.y) < 0.86 && Math.abs(q.x - p.x) < 2.6);
      const name = edit && B.length < 7 && (!crowded || hot) ? b.id + '　' + b.m + ' kg' : b.id;
      const close = points.some((q) => q !== p && Math.abs(q.y - p.y) < 0.8 && q.x < p.x && p.x - q.x < 2.75);
      const bar = scene.links.find((j) => j.kind === 'rod' && (j.a === b.id || j.b === b.id));
      const other = bar ? node(bar.a === b.id ? bar.b : bar.a) : linked[0];
      const outward = lifting && Math.abs(Math.cos(heading)) > 0.05
        ? -Math.sign(Math.cos(heading))
        : pulley
        ? Math.sign(p.x - Assembly.wheel(scene, pulley).x)
        : other
          ? Math.sign(p.x - other.x) || 1
          : points.some((q) => q.x > p.x && q.x - p.x < 5 && Math.abs(p.y - q.y) < 1)
            ? -1
            : 1;
      const rim = wheels.find((w) => w.hub === b.id);
      const lx = X(p.x) + (shift ? outward * (Math.max(R, (rim?.r ?? 0) * scale) + (name.length > 2 ? 54 : 21)) : 0);
      const hanging = linked.some((q) => q.y > p.y + 0.3);
      const ly =
        shift && (!active || b.v)
          ? Y(p.y) + 6
          : hanging && (scene.plan || p.y > 1.3)
            ? Y(p.y) + R + 26 + (hot && crowded ? 26 : 0)
            : Y(p.y) - R - 15 - (edit && close && hot ? 26 : 0);
      names += label(lx, ly, name, 'ticks halo labTag ' + (hot ? 'red' : ''));
    }
    ink.render(art);
    tags.innerHTML = names;
    launch.innerHTML = vectors;
  }
  return draw;
}
