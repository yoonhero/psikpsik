// Drawing in the same paper coordinates as the sockets and the ruler.
// Only the schematic thickness of parallel elements is offset, never their
// points of attachment or the line of action used by the solver.
const inkAttribute = (key, value) => key + '="' + value + '"';

// A moving joint changes a handful of path/transform attributes. Retain
// the SVG elements (including their hit areas) between frames. Comparing
// the static markup also covers a changed route, pick, zoom or live edit.
function rigLayer(root, moving) {
  const values = [], slots = [];
  let previous;
  function attribute(key, value) {
    values.push(value);
    return 'data-pose-' + key + '="' + (values.length - 1) + '"';
  }
  function render(art) {
    if (!moving) {
      root.innerHTML = art;
      return;
    }
    if (art !== previous) {
      root.innerHTML = art;
      previous = art;
      slots.length = 0;
      for (const node of root.querySelectorAll('*'))
        for (const attr of node.attributes)
          if (attr.name.startsWith('data-pose-')) slots[+attr.value] = { node, name: attr.name.slice(10) };
    }
    for (let i = 0; i < values.length; i++) {
      const slot = slots[i];
      if (slot.value === values[i]) continue;
      slot.node.setAttribute(slot.name, values[i]);
      slot.value = values[i];
    }
    values.length = 0;
  }
  return { render, attr: moving ? attribute : inkAttribute };
}

function machineInk(X, Y, scale, attr = inkAttribute, part = (id) => inkAttribute('data-part', id)) {
  const fmt = (n) => +n.toFixed(2);
  const shapes = new Map();
  function field(box, strength) {
    if (!box || !strength) return '';
    const w = scale * box.width, h = scale * box.height;
    const dx = w / Math.max(1, Math.round(w / 44)), dy = h / Math.max(1, Math.round(h / 44));
    const r = Math.min(8, dx * 0.34, dy * 0.34);
    const symbol = strength > 0 ? '<circle r="2.4" fill="#6085bb"/>' :
      '<path d="M-5 -5 5 5M-5 5 5 -5" stroke="#6085bb" stroke-width="1.8"/>';
    return '<g data-magnetic-field pointer-events="none" transform="translate(' + X(box.x) + ' ' +
      Y(box.y + box.height) + ')"><defs><pattern id="magneticGrid" width="' + dx + '" height="' + dy +
      '" patternUnits="userSpaceOnUse"><g transform="translate(' + dx / 2 + ' ' + dy / 2 + ') scale(' + r / 8 +
      ')"><circle r="8" stroke="#6085bb" stroke-width="1.6" fill="none"/>' + symbol + '</g></pattern></defs>' +
      '<rect width="' + w + '" height="' + h + '" fill="#7195cf" opacity=".055"/><rect width="' + w +
      '" height="' + h + '" fill="url(#magneticGrid)" stroke="#7195cf" stroke-dasharray="4 6" stroke-opacity=".6"/></g>';
  }
  function rim(g) {
    if (shapes.has(g.teeth)) return shapes.get(g.teeth);
    const r = Gears.radius(g) * scale;
    let d = '';
    for (let i = 0; i < g.teeth; i++) {
      for (const [phase, size] of [[-0.36, -1.15], [-0.25, 0], [-0.15, 0.94], [0.15, 0.94], [0.25, 0], [0.36, -1.15]]) {
        const a = (i + phase) * 2 * Math.PI / g.teeth, radius = r + size * scale / 6;
        d += (d ? 'L' : 'M') + fmt(Math.cos(a) * radius) + ' ' + fmt(Math.sin(a) * radius);
      }
    }
    shapes.set(g.teeth, d + 'Z');
    return d + 'Z';
  }
  function gear(g, phase, pose, hot, edit) {
    const r = Gears.radius(g) * scale;
    const turn = -(pose?.turn || 0) * 180 / Math.PI;
    const ring = g.rack ? '<circle r="' + r + '"/>' :
      '<path d="' + rim(g) + '" transform="rotate(' + -(phase * 180 / Math.PI) + ')"/>';
    const track = g.rack ? '<g pointer-events="none" transform="translate(' + X(g.x) + ' ' + (Y(g.y) + r) +
      ')"><path d="M-220 0H220" stroke="currentColor" stroke-width="2"/><rect x="-220" width="440" height="9" fill="url(#hatch)"/></g>' : '';
    const inner = r - (g.rack ? 5 : 12);
    return '<g ' + part(g.id) + ' class="tie" color="' + (hot ? 'var(--red)' : '#222') + '">' +
      track + '<g class="gearFace" ' + attr('transform', 'translate(' + X(g.x + (pose?.travel || 0)) + ' ' + Y(g.y) + ') rotate(' + turn + ')') + ' ' +
      'stroke="currentColor" stroke-width="' + clamp(30 / Plate.ppm, 1.9, 3) + '" stroke-linejoin="round" fill="' + (hot ? '#ffebe7' : '#e4e4e2') + '">' +
      ring + '<circle r="' + inner + '" fill="#fff" stroke-width="1.1"/>' +
      '<path d="M-' + inner + ' 0H' + inner + 'M0 -' + inner + 'V' + inner + '" stroke-width="1.25"/>' +
      '<circle cx="' + (inner * 0.76) + '" r="3.6" fill="currentColor"/>' +
      (edit && hot ? '<circle r="' + r + '" fill="none" stroke-dasharray="6 4" stroke-width="1.3"/>' : '') +
      '<circle r="9" fill="white"/><circle r="3" fill="currentColor"/></g></g>';
  }
  function guide(b, p) {
    const x = X(b.x), y = Y(b.y);
    const distance = Math.hypot(X(p.x) - x, Y(p.y) - y);
    const r = Math.max(75, distance + 28);
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + -b.guide + ')" pointer-events="none">' +
      '<path ' + attr('d', 'M-' + r + ' -20H' + r + 'M-' + r + ' 20H' + r) + ' stroke="#535353" stroke-width="1.8"/>' +
      '<rect ' + attr('x', -r) + ' y="-26" ' + attr('width', r * 2) + ' height="6" fill="url(#hatch)"/>' +
      '<rect ' + attr('x', -r) + ' y="20" ' + attr('width', r * 2) + ' height="6" fill="url(#hatch)"/></g>' +
      '<rect x="-19" y="-19" width="38" height="38" ' +
      attr('transform', 'translate(' + X(p.x) + ' ' + Y(p.y) + ') rotate(' + -b.guide + ')') +
      ' fill="#ddd" stroke="#171717" stroke-width="2" pointer-events="none"/>';
  }
  function lanes(links) {
    const groups = new Map(), shifts = new Map();
    for (const j of links) {
      if (!Couplings.has(j) && !(j.kind === 'rope' && !j.via?.length)) continue;
      const a = Rigging.tag(j.a), b = Rigging.tag(j.b);
      const key = [a, b].sort().join('/');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ j, sign: a < b ? 1 : -1 });
    }
    for (const group of groups.values()) {
      if (group.length === 1) continue;
      const elastic = group.filter(({ j }) => j.kind === 'spring' || j.kind === 'damper');
      const fixed = elastic.length < group.length;
      const pitch = Math.min(fixed ? 24 : 30, 110 / group.length);
      for (const [i, { j, sign }] of elastic.entries()) {
        const lane = fixed ? (Math.floor(i / 2) + 1) * (i % 2 ? -1 : 1) : i - (elastic.length - 1) / 2;
        shifts.set(j.id, lane * sign * pitch);
      }
    }
    return shifts;
  }
  function element(j, a, b, shift, hot, initial) {
    const x = X(a.x), y = Y(a.y), dx = X(b.x) - x, dy = Y(b.y) - y;
    const d = Math.hypot(dx, dy);
    const rotate = Math.atan2(dy, dx) * 180 / Math.PI;
    const r = Math.min(10.5, 0.16 * d);
    const gap = Math.min(26, d * 0.19);
    let path = '', box = '';
    const rod = j.kind === 'strut';
    if (rod) path = 'M0 0H' + d;
    if (j.kind === 'spring') {
      const turns = clamp(Math.round(j.rest * 1.9), 4, 14);
      const pitch = (d - 2 * gap) / turns;
      path = 'M0 0H' + gap;
      for (let i = 0; i < turns; i++) {
        // Cubic half-turns keep the number of windings fixed as the ends move.
        const p = gap + i * pitch;
        path += 'C' + fmt(p - pitch * 0.8) + ' ' + fmt(-r * 1.32) + ' ' + fmt(p + pitch * 0.98) + ' ' +
          fmt(-r * 1.32) + ' ' + fmt(p + pitch * 0.5) + ' 0S' + fmt(p + pitch * 1.8) + ' ' +
          fmt(r * 1.32) + ' ' + fmt(p + pitch) + ' 0';
      }
      path += 'H' + d;
    }
    if (j.kind === 'damper') {
      // Fixed barrel and shaft lengths around the design position. Beyond
      // the drawing's stroke, keep the ideal dashpot symbol connected.
      const rest = initial ? initial * scale : d;
      const h = Math.min(21, d * 0.21), pivot = clamp(rest * 0.48, d * 0.26, d * 0.65);
      const piston = clamp(d - rest * 0.52, pivot - h * 0.8, pivot + h * 0.8);
      path = 'M0 0H' + (pivot - h) + 'M' + d + ' 0H' + piston +
        'm0 ' + (-r * 0.75) + 'v' + (1.5 * r);
      box = '<path ' + attr('d', 'M' + (pivot + h) + ' ' + (-r) + 'h' + -2 * h + 'v' + 2 * r + 'h' + 2 * h) +
        ' fill="white" stroke-width="2.1"/>';
    }
    const active = hot ? 'var(--red)' : '#151515';
    const w = (rod ? 3.5 : 2) * clamp(17 / Plate.ppm, 1, 1.8);
    return '<g ' + part(j.id) + ' class="tie" data-element="' + j.kind + '" color="' + active + '" ' +
      attr('transform', 'translate(' + x + ' ' + y + ') rotate(' + rotate + ')') +
      ' fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' +
      (shift ? '<path ' + attr('d', 'M0 0V' + shift + 'M' + d + ' 0V' + shift) + ' stroke-width="1.6"/>' : '') +
      '<g transform="translate(0 ' + (shift || 0) + ')">' + box +
      '<path ' + attr('d', path) + ' stroke-width="' + (hot ? w + 1 : w) + '"/>' +
      '<path ' + attr('d', 'M0 0H' + d) + ' stroke="transparent" pointer-events="stroke" stroke-width="' +
        clamp(14 * scale / Plate.ppm, 16, shift ? 24 : 38) + '"/></g></g>';
  }
  return { field, gear, guide, element, lanes };
}
