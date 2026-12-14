// Positions and lengths everywhere in the drawing are metres. Angles increase counterclockwise.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const round = (x) => Math.round(x * 100) / 100;
const degree = (x, y) => (Math.round((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
const delta = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const atAngle = (p, angle, length) => ({
  x: round(p.x + Math.cos((angle * Math.PI) / 180) * length),
  y: round(p.y + Math.sin((angle * Math.PI) / 180) * length),
});
const Objects = (() => {
  const keys = ['lines', 'springs', 'magnets', 'fans', 'sand', 'patches'];
  const brush = (key) => key === 'sand' || key === 'patches';
  // A board's material and shape survive changing its support. A link
  // between point masses belongs to Assembly and has no mass of its own.
  const lineDefaults = { e: 0.8, mu: 0 };
  const lineMode = (o) => o.kind !== 'rod' ? 'fixed' : o.pivot == null ? 'free' : 'pivot';
  function withLineMode(o, mode) {
    if (mode !== 'fixed' && o.bend) return null;
    const line = { ...lineDefaults, ...o };
    if (line.pivot != null) line.lastPivot = line.pivot;
    if (mode !== 'pivot') delete line.pivot;
    if (mode === 'fixed') delete line.kind;
    else {
      line.kind = 'rod';
      line.mass ??= 1;
      if (mode === 'pivot') line.pivot = line.lastPivot ?? 0.5;
    }
    return line;
  }
  const stripKeys = ['paint', 'wallGrip', 'groundGrip', 'pads'];
  const stripKey = (k) => stripKeys.includes(k);
  function otherCoating(key, strip, world) {
    const other = key === 'groundGrip' ? 'pads' : 'groundGrip';
    const layer = strips(world[other]).find((o) => o.b > strip.a && o.a < strip.b);
    return { key: other, id: layer?.id, name: other === 'pads' ? '고무' : '사포' };
  }
  const solid = (k) => k === 'lines' || k === 'springs';
  function stripBounds(key) {
    if (key === 'paint' && level.slope)
      return [0, Math.floor(Mechanics.slope(level, Physics.radius).length * 10)];
    if (key === 'paint') return [-20, 60];
    if (key === 'wallGrip') return [0, Math.ceil(level.h * 10)];
    const globe = Orbit.system(level, Physics.radius);
    if (globe) return [Math.ceil((globe.cx - Orbit.earth) * 10), Math.floor((globe.cx + Orbit.earth) * 10)];
    return [-Infinity, Infinity];
  }
  function strips(cells) {
    const spans = [];
    for (const i of Object.keys(cells)
      .map(Number)
      .sort((a, b) => a - b)) {
      const c = cells[i],
        prev = spans.at(-1);
      if (prev && prev.b === i && prev.id === c.id && prev.strength === c.strength) prev.b++;
      else spans.push({ ...c, a: i, b: i + 1 });
    }
    return spans;
  }
  function list(world) {
    const items = [];
    for (const key of Object.keys(world))
      if (keys.includes(key)) for (const item of world[key]) items.push({ key, item });
    for (const key of stripKeys) for (const item of strips(world[key])) items.push({ key, item });
    return items;
  }
  function ends(o) {
    return [
      { x: o.x1, y: o.y1 },
      { x: o.x2, y: o.y2 },
    ];
  }
  function points({ key, item: o }) {
    if (key === 'lines') return Physics.rail(o);
    if (key === 'springs') return [o, atAngle(o, o.angle, o.length)];
    if (brush(key)) return o.points.map(([x, y]) => ({ x, y }));
    return [o];
  }
  function bounds(items) {
    let x1 = Infinity,
      x2 = -Infinity,
      y1 = Infinity,
      y2 = -Infinity;
    for (const entry of items) {
      for (const { x, y } of points(entry)) {
        x1 = Math.min(x1, x);
        x2 = Math.max(x2, x);
        y1 = Math.min(y1, y);
        y2 = Math.max(y2, y);
      }
    }
    return { x1, y1, x2, y2, x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
  }
  function transform(items, dx, dy, mirror = false) {
    const center = mirror ? bounds(items).x : 0;
    const X = (x) => round((mirror ? 2 * center - x : x) + dx);
    const Y = (y) => round(y + dy);
    return items.map(({ key, item, drive }) => {
      const o = { ...item };
      if (brush(key)) o.points = o.points.map(([x, y]) => [X(x), Y(y)]);
      else if (key === 'lines') {
        o.x1 = X(o.x1);
        o.y1 = Y(o.y1);
        o.x2 = X(o.x2);
        o.y2 = Y(o.y2);
        if (mirror && o.bend) o.bend = -o.bend;
      } else {
        o.x = X(o.x);
        o.y = Y(o.y);
        if (mirror && o.angle !== undefined) o.angle = (540 - o.angle) % 360;
      }
      if (drive) return { key, item: o, drive: mirror ? { ...drive, spin: -drive.spin } : drive };
      return { key, item: o };
    });
  }
  // Reject crossings even when pointer events are several metres apart.
  function valid(key, next, old, run) {
    if (!solid(key)) return true;
    const hit = (o) => run.blocked(key, o);
    if (hit(next)) return false;
    if (!old) return true;
    const line = key === 'lines';
    const turn = line ? 0 : ((next.angle - old.angle + 540) % 360) - 180;
    const fields = line ? ['x1', 'y1', 'x2', 'y2'] : ['x', 'y', 'length'];
    const bend = line ? (next.bend || 0) - (old.bend || 0) : 0;
    const travel =
      fields.reduce((n, f) => n + Math.abs(old[f] - next[f]), 0) +
      (line
        ? (Math.max(delta(...ends(old)), delta(...ends(next))) * Math.abs(bend) * Math.PI) / 720
        : ((Math.max(old.length, next.length) + Physics.halfWidth) * Math.abs(turn) * Math.PI) / 180);
    const steps = Math.ceil(travel / 0.06);
    const temp = { ...old };
    for (let i = 1; i < steps; i++) {
      for (const f of fields) temp[f] = old[f] + ((next[f] - old[f]) * i) / steps;
      if (bend) temp.bend = (old.bend || 0) + (bend * i) / steps;
      if (!line) temp.angle = old.angle + (turn * i) / steps;
      if (hit(temp)) return false;
    }
    return true;
  }
  return {
    keys,
    lineDefaults,
    lineMode,
    withLineMode,
    brush,
    stripKeys,
    stripBounds,
    stripKey,
    otherCoating,
    solid,
    strips,
    list,
    ends,
    points,
    bounds,
    transform,
    valid,
  };
})();
