// Fixed ink explains the geometry. The moving layer reads exactly the same
// centres as the contacts and the editable impulse handles.
function drawApparatus(q, { svg, X, Y, scale, R, ground, line, label, move, dot, mode }) {
  const fixed = svg.querySelector('#plane'),
    moving = svg.querySelector('#rigging');
  const left = Physics.startPoint(q),
    right = q.second;
  const edit = mode === 'edit';
  const arrow = 'marker-end="url(#head)"',
    both = arrow + ' marker-start="url(#head)"';
  const dash = 'stroke-dasharray="5 5"';
  const ring = (x, y, r, attrs = '') =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#191919" stroke-opacity="${edit ? 1 : 0.42}" stroke-width="1.3" ${attrs}/>`;
  const pin = (x, y) =>
    move(x, y, `<circle r="9" stroke="#121212" fill="white" stroke-width="1.75"/>` + dot(0, 0, 4));
  const dim = (x1, x2, y, txt) =>
    line(`M${x1} ${y - 10}v21M${x2} ${y - 10}v21`, 1) +
    line(`M${x1} ${y}H${x2}`, 1.2, both) +
    label((x1 + x2) / 2, y + 6, txt, 'halo ticks');
  const set = (node, x, y, angle = 0) =>
    node.setAttribute('transform', `translate(${x} ${y}) rotate(${angle})`);
  let print = '',
    parts = '';
  const ax = X(left.x),
    ay = Y(left.y);
  const tags = svg.querySelector('#tags');
  if (right) tags.innerHTML = label(0, 0, 'A', 'halo math') + label(0, 0, 'B', 'halo math');
  if (q.kind === 'collision') {
    const bx = X(right.x);
    if (edit) {
      print +=
        dim(ax + R, bx - R, ay - 108, '6 m') +
        line(`M${ax + R} ${ay - 99}v74M${bx - R} ${ay - 99}v74`, 1, dash);
      print +=
        '<g id="initialVelocity">' +
        line(`M${ax + R + 5} ${ay}h100`, 1.8, arrow) +
        label(ax + R + 56, ay - 14, '6 m/s', 'ticks halo') +
        '</g>' +
        '<g id="initialRest">' +
        label(bx + 61, ay + 4, '정지', 'kr') +
        '</g>';
      print += label(ax - 64, ay + 4, '1 kg', 'ticks') + label(bx + 102, ay - 34, '2 kg', 'ticks');
      // This label is on B's path during playback.
      print += label(850, ground - 19, '수평면', 'kr halo');
    }
  }
  if (q.kind === 'transfer' && edit) {
    const bx = X(right.x);
    print +=
      `<g id="initialVelocity">` +
      line(`M${ax + R + 5} ${ay}H${bx - R - 6}`, 1.65, arrow) +
      label((ax + bx) / 2, ay - 15, '7.5 m/s', 'ticks halo') +
      '</g>' +
      '<g id="initialRest">' +
      label(bx, ay - 72, '정지', 'kr') +
      '</g>';
  }
  if (q.slope) {
    const ramp = Mechanics.slope(q, Physics.radius);
    const x = X(ramp.x),
      y = Y(ramp.y),
      bx = X(ramp.end);
    print += `<path d="M${x} ${ground}V${y}L${bx} ${ground}Z" fill="white" stroke="#111" stroke-width="1.6"/>
      <path d="M${x} ${y}L${bx} ${ground}h-19L${x} ${y + 11}Z" fill="url(#hatch)"/>`;
    print +=
      line(`M${bx - 76} ${ground}a76 76 0 0 1 ${76 * (1 - ramp.c)} ${-76 * ramp.s}`, 1.4) +
      label(bx - 110, ground - 22, '30°', 'halo') +
      label(852, ground - 19, '수평면', 'kr halo');
    if (edit) print += label(ax + 33, ay - 15, 'A', 'math') + label(ax + 90, ay - 15, '1 kg', 'ticks');
  }
  if (q.wheel) {
    const w = q.wheel,
      x = X(w.x),
      y = Y(w.y),
      r = w.r * scale,
      bx = X(right.x);
    const spokes = Array.from(
      { length: 6 },
      (_, i) => `<g transform="rotate(${60 * i})">${line(`M-4 -6L-2 ${-r + 8}h4L4 -6`, 1.2)}</g>`,
    ).join('');
    print +=
      line(`M${ax - 164} ${ay}H${bx + 164}`, 1.2, dash) +
      line(`M${x - 49} 7h98M${x} 7V${y}`, 2) +
      `<rect x="${x - 49}" y="0" width="98" height="7" fill="url(#hatch)"/>`;
    for (const a of [ax, bx])
      print += line(
        `M${a - 23} ${y + 28}V${ground - 4}M${a + 23} ${y + 28}V${ground - 4}`,
        1,
        'stroke-dasharray="2 4" opacity=".6"',
      );
    parts += move(
      x,
      y,
      `<circle r="${r}" fill="white" stroke="#111" stroke-width="2.5"/>` +
        ring(0, 0, r - 4) +
        ring(0, 0, r - 8) +
        `<g id="wheelSpokes">${spokes}${dot(0, r - 12, 2.5)}</g>` +
        pin(0, 0),
    );
    parts += `<path id="cord" fill="none" stroke="#171717" stroke-width="2.2"/>
      <g id="weightA">${label(-99, 6, '3 kg', 'ticks halo')}</g><g id="weightB">${label(99, 6, '2 kg', 'ticks halo')}</g>
      <path id="dropMeasure" stroke="#333" stroke-width="1.2" fill="none" ${both}/>`;
  }
  if (q.pivot) {
    const x = X(q.pivot.x),
      y = Y(q.pivot.y),
      r = Math.abs(ax - x);
    const stick = right ? X(right.x) - x : 0;
    const from = Math.min(ax - x, stick),
      to = Math.max(ax - x, stick);
    if (q.kind === 'orbit') {
      print +=
        ring(x, y, r, dash) +
        line(`M${x - r} ${y}H${x + r}`, 1, dash) +
        dot(x - r, y, 3.5) +
        dot(x + r, y, 3.5) +
        label(x - r - 47, y + 6, 'Q', 'math halo') +
        label(x + r - 27, y + R + 24, 'P', 'math halo');
      if (edit)
        print +=
          label(ax + R + 21, ay + 6, 'A', 'math halo') +
          label(x + r / 2, y - 17, '2.5 m', 'ticks halo') +
          `<g id="initialVelocity">` +
          line(`M${ax} ${ay - R - 5}v-79`, 1.8, arrow) +
          label(ax + 61, ay - 72, '5 m/s', 'ticks halo') +
          '</g>';
    }
    if (q.kind === 'pendulum') {
      print +=
        line(
          `M${x - r} ${y}a${r} ${r} 0 0 0 ${2 * r} 0M${x} ${y}v${r}M${x - r - 45} ${y}H${x + r + 45}`,
          1.3,
          dash,
        ) +
        dot(x, y + r, 3.5) +
        label(x, y + r + 57, 'Q', 'math halo');
      if (edit) print += label(ax - 48, ay + 6, 'A', 'math') + dim(ax, x, y - 49, '3.2 m');
    }
    if (q.kind === 'torque') {
      print += ring(x, y, r, dash) + ring(x, y, Math.abs(stick), 'stroke-dasharray="2 5"');
      if (edit) {
        print +=
          dim(x + stick, x, y + 88, '1 m') +
          dim(x, x + r, y + 88, '2 m') +
          line(
            `M${x + stick} ${y + R + 6}V${y + 78}M${x} ${y + 40}V${y + 78}M${x + r} ${y + R + 6}V${y + 78}`,
            1,
            dash,
          ) +
          label(ax + 83, ay + 8, '1 kg', 'halo') +
          label(x + stick - 88, y + 8, '2 kg', 'halo');
      }
      parts +=
        '<g id="push">' +
        line(`M0 ${-R - 2}v-62`, 2.2, arrow) +
        '</g>' +
        label(0, 0, '6 N', 'halo ticks forceName');
    }
    if (q.kind === 'torque') parts += label(0, 0, 'O', 'math halo originName');
    else
      print +=
        q.kind === 'pendulum'
          ? label(x + 22, y - 17, 'O', 'math halo')
          : label(x + 4, y + 32, 'O', 'math halo');
    const thickness = (q.kind === 'orbit' ? 0.08 : 0.12) * scale;
    parts +=
      move(
        x,
        y,
        `<g id="bar"><path d="M${from} 0H${to}" fill="none" stroke="#191919" stroke-width="${thickness}"/>
      <path d="M${from} 0H${to}" fill="none" stroke="white" stroke-width="${thickness - 3}"/></g>`,
      ) + pin(x, y);
  }
  fixed.insertAdjacentHTML('beforeend', print);
  moving.innerHTML = parts;
  const wheel = svg.querySelector('#wheelSpokes'),
    bar = svg.querySelector('#bar'),
    push = svg.querySelector('#push'),
    force = svg.querySelector('.forceName'),
    cord = svg.querySelector('#cord'),
    ma = svg.querySelector('#weightA'),
    mb = svg.querySelector('#weightB'),
    axis = svg.querySelector('.originName'),
    measure = svg.querySelector('#dropMeasure');
  function draw(s) {
    const a = s || left,
      b = s?.others[0] || right;
    const ax = X(a.x),
      ay = Y(a.y),
      angle = s?.turn || 0;
    if (bar) bar.setAttribute('transform', `rotate(${(-angle * 180) / Math.PI})`);
    if (push) {
      set(push, ax, ay, (-angle * 180) / Math.PI);
      const dx = Math.cos(angle),
        dy = -Math.sin(angle);
      set(force, ax + (R + 37) * dy + dx * 36, ay - (R + 37) * dx + dy * 36 + 6);
      set(axis, X(q.pivot.x) - 27 * dy, Y(q.pivot.y) + 27 * dx + 7);
    }
    if (!b) return;
    const bx = X(b.x),
      by = Y(b.y);
    if (wheel) {
      const w = q.wheel,
        origin = Y(w.y),
        offset = ay - Y(left.y);
      wheel.setAttribute('transform', `rotate(${(-offset * 180) / (Math.PI * w.r * scale)})`);
      cord.setAttribute('d', `M${ax} ${origin}V${ay - R}M${bx} ${origin}V${by - R}`);
      set(ma, ax, ay);
      set(mb, bx, by);
      set(tags.firstChild, ax - 45, ay + 7);
      set(tags.lastChild, bx + 45, by + 7);
      measure.setAttribute('d', Math.abs(offset) > 29 ? `M${ax - 151} ${Y(left.y)}V${ay}` : '');
    } else if (q.kind === 'torque') {
      const z = R + 23,
        dx = Math.cos(angle) * z,
        dy = -Math.sin(angle) * z;
      if (edit) {
        set(tags.firstChild, ax + 43, ay - 22);
        set(tags.lastChild, bx - 43, by - 22);
      } else {
        set(tags.firstChild, ax + dx, ay + dy + 6);
        set(tags.lastChild, bx - dx, by - dy + 6);
      }
    } else {
      const close = Math.abs(bx - ax) < 52;
      set(tags.firstChild, ax - (close ? 13 : 0), ay - R - 13);
      set(tags.lastChild, bx + (close ? 13 : 0), by - R - 13);
    }
  }
  draw(null);
  return draw;
}
