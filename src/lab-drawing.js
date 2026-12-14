// The editable drawings use the same nodes, radii and real joint endpoints as the solver.
function drawLab(l, { svg, X, Y, R, scale, ground, mode, line, label, move, handle }) {
  const find = (id) => svg.querySelector('#' + id),
    edit = mode === 'edit';
  const rigging = find('rigging'),
    launch = find('launchArrow'),
    tags = find('tags'),
    plane = find('plane');
  if (edit) rigging.removeAttribute('pointer-events');
  const red = 'var(--red)',
    dark = '#161616',
    dashes = 'stroke-dasharray="5 5"';
  const tr = (x, y) => `translate(${X(x)} ${Y(y)})`;
  const at = (p) => tr(p.x, p.y);
  const axis = (hot = false) =>
    `<circle r="16" fill="transparent"/><circle r="9" stroke="${hot ? red : dark}" fill="white" stroke-width="2"/><circle r="3.8" fill="${hot ? red : dark}"/>`;
  const spokes = Array.from(
    { length: 6 },
    (_, i) =>
      `<path transform="rotate(${60 * i})" d="M-4 -8 L-2 -50h4L4 -8" stroke="currentColor" stroke-width="1.3" fill="none"/>`,
  ).join('');
  function wheel(w, turn) {
    const s = (w.r * scale) / 58;
    return move(
      X(w.x),
      Y(w.y),
      `<g transform="scale(${s})"><path d="M-38 -79H38M0 -79V0" stroke="currentColor" stroke-width="2"/>
      <rect x="-38" y="-86" width="76" height="7" fill="url(#hatch)"/>
      <circle r="58" fill="white" stroke="currentColor" stroke-width="2.5"/>
      <circle r="54" fill="none" stroke="currentColor"/><circle r="51" fill="none" stroke="currentColor"/>
      <g transform="rotate(${turn})">${spokes}<circle cy="-46" r="2" fill="currentColor"/></g></g>` + axis(),
    );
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
  function linkArt(scene, j, a, b, active) {
    const xa = X(a.x),
      ya = Y(a.y),
      xb = X(b.x),
      yb = Y(b.y);
    let path = `M${xa} ${ya}L${xb} ${yb}`,
      art = '';
    if (j.kind === 'pulley') {
      const w = Assembly.wheel(scene, j),
        offset = a.y - Assembly.node(scene, j.a).y;
      path = `M${xa} ${ya}V${Y(w.y)}M${xb} ${yb}V${Y(w.y)}`;
      art =
        line(path, 2, 'stroke-linecap="round"') +
        wheel(w, (offset * (a.x < b.x ? 1 : -1) * 180) / Math.PI / w.r);
    } else if (j.kind === 'rope') {
      // Fit a sagging quadratic to the unconsumed length, then straighten it under tension.
      const length = (delta(...Assembly.ends(scene, j)) + j.slack) * scale,
        d = delta(a, b) * scale;
      if (length - d > 0.04) {
        const bend = Math.sqrt(Math.max(0, length * length - d * d));
        const dx = Math.abs(xb - xa) < 3 ? Math.min(18, bend * 0.4) : 0;
        path = `M${xa} ${ya}Q${(xa + xb) * 0.5 + dx} ${(ya + yb) * 0.5 + bend * 0.89} ${xb} ${yb}`;
      }
      art = line(path, 2.1, 'stroke-linecap="round"');
    } else {
      const width = (j.width ?? 0.12) * scale;
      art = line(path, width) + line(path, Math.max(0.65, width - 2.7), 'style="stroke:white"');
    }
    if (edit)
      art += line(
        path,
        Math.max(16, (15 * scale) / Plate.ppm),
        'style="stroke:transparent;pointer-events:stroke"',
      );
    if (j.axis != null) {
      const p = Assembly.between(a, b, j.axis);
      art += `<g transform="${at(p)}" data-rod-axis>${axis(active)}${active && edit ? '<circle r="13.7" stroke="var(--red)" stroke-width="1.5" fill="none"/>' : ''}</g>`;
    }
    return `<g data-part="${j.id}" class="tie" color="${active ? red : dark}">${art}</g>`;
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
      <path d="M${R + 3} 0H${len - 4}m-10 -5 10 5-10 5" stroke="${c}" fill="none" stroke-width="1.9" stroke-linejoin="round"/>
      ${active ? handle(len, 0, 'launch') : ''}</g>`;
    const span = (R + len) * 0.5,
      vertical = Math.abs(dy) > 0.65;
    const tx = x + dx * span + (vertical ? (dx < -0.1 ? -45 : 45) : Math.sign(dx) * Math.max(0, 60 - span));
    const ty = y + dy * span + (vertical ? 5 : -15);
    return (
      part +
      (p.v > 0 && len > R + 35 ? label(tx, ty, Flight.speed(p.v), 'halo ticks ' + (active ? 'red' : '')) : '')
    );
  }
  const guides = document.createElementNS(svg.namespaceURI, 'g');
  guides.setAttribute('pointer-events', 'none');
  rigging.before(guides);
  function draw(state, scene = l) {
    const selection = edit ? Lab.selected : null;
    const B = scene.balls,
      points = state ? run.points(state) : B;
    const node = (id) => points.find((p) => p.id === id) ?? scene.pins.find((p) => p.id === id);
    let art = '',
      names = '',
      vectors = '',
      drawing = '';
    for (const j of scene.links) art += linkArt(scene, j, node(j.a), node(j.b), selection === j.id);
    for (const [i, p] of scene.pins.entries())
      art += `<g transform="${at(p)}" data-part="${p.id}">${axis(p.id === selection)}${scene.pins.length < 4 || p.id === selection ? label(0, -18, scene.pins.length === 1 ? 'O' : 'O' + (i + 1), 'math halo') : ''}</g>`;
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
      edit && run.world.lines.length ? Occlusion.screens(scene, run.world, state, points) : null;
    for (let i = 0; i < B.length; i++) {
      const b = B[i],
        p = points[i],
        hot = selection === b.id;
      const n = marbles[i];
      if (!n) continue;
      n.setAttribute('transform', at(p));
      n.classList.toggle('pickedBall', hot);
      if (b.fixed) names += move(X(p.x), Y(p.y), axis(true));
      if (hot || (edit && Lab.first === b.id))
        names += `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${R + 5}" fill="none" stroke="var(--red)" stroke-width="1.9"/>`;
      const active = edit && !b.fixed && (hot || (!selection && !Lab.tool && i === 0 && b.v > 0));
      if (edit && !b.fixed && (active || b.v > 0)) vectors += speedMark(b, active);
      const pulley = scene.links.find((j) => j.kind === 'pulley' && (j.a === b.id || j.b === b.id));
      const linked = scene.links
        .filter((j) => j.kind === 'rope' && (j.a === b.id || j.b === b.id))
        .map((j) => node(j.a === b.id ? j.b : j.a));
      const roof =
        screens &&
        !b.v &&
        !linked.length &&
        Occlusion.stop(screens, { x: p.x, y: p.y, u: 0, v: 1 }, 1.55, p.id) < 1.55;
      const shift =
        roof ||
        pulley ||
        b.drive ||
        linked.length > 1 ||
        (edit && b.v && Math.sin((b.angle * Math.PI) / 180) > 0.62);
      const crowded = points.some((q) => q !== p && Math.abs(q.y - p.y) < 0.86 && Math.abs(q.x - p.x) < 2.6);
      const name = edit && B.length < 7 && (!crowded || hot) ? b.id + '　' + b.m + ' kg' : b.id;
      const close = points.some((q) => q !== p && Math.abs(q.y - p.y) < 0.8 && q.x < p.x && p.x - q.x < 2.75);
      const bar = scene.links.find((j) => j.kind === 'rod' && (j.a === b.id || j.b === b.id));
      const other = bar ? node(bar.a === b.id ? bar.b : bar.a) : linked[0];
      const outward = pulley
        ? Math.sign(p.x - Assembly.wheel(scene, pulley).x)
        : other
          ? Math.sign(p.x - other.x) || 1
          : points.some((q) => q.x > p.x && q.x - p.x < 5 && Math.abs(p.y - q.y) < 1)
            ? -1
            : 1;
      const lx = X(p.x) + (shift ? outward * (R + (name.length > 2 ? 54 : 21)) : 0);
      const hanging = linked.some((q) => q.y > p.y + 0.3);
      const ly =
        shift && (!active || b.v)
          ? Y(p.y) + 6
          : hanging && (scene.plan || p.y > 1.3)
            ? Y(p.y) + R + 26 + (hot && crowded ? 26 : 0)
            : Y(p.y) - R - 15 - (edit && close && hot ? 26 : 0);
      names += label(lx, ly, name, 'ticks halo labTag ' + (hot ? 'red' : ''));
    }
    rigging.innerHTML = art;
    tags.innerHTML = names;
    launch.innerHTML = vectors;
  }
  return draw;
}
