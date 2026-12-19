// Each bar may carry other bars. Its own pivot is a fraction along the bar.
// With a parent, the other side of the hinge follows that parent's seat.
// With no parent, it is a stationary bearing in the drawing.
const Hinges = (() => {
  function bar(id, a, b) {
    const o = Objects.withLineMode({ id, x1: a.x, y1: a.y, x2: b.x, y2: b.y, e: 0.55 }, 'free');
    const mount = a.rod != null ? a : b.rod != null ? b : null;
    if (mount) Object.assign(o, { parent: mount.rod, seat: mount.t, pivot: mount === a ? 0 : 1 });
    return o;
  }
  const at = (bar, t) => Assembly.between(...Objects.ends(bar), t);
  const relative = (a, b) => a.id != null && b.id != null && (a.parent === b.id || b.parent === a.id);
  const joined = (lines, id) => lines.some((o) => o.parent != null && (o.parent === id || o.id === id));
  function issue(lines) {
    if (!lines.some((o) => o.parent != null)) return '';
    const map = new Map(lines.map((o) => [o.id, o]));
    for (const o of lines) {
      if (o.parent == null) continue;
      const parent = map.get(o.parent);
      if (!parent || parent.bend || o.kind !== 'rod' || o.pivot == null ||
          !(o.pivot >= 0 && o.pivot <= 1 && o.seat >= 0 && o.seat <= 1))
        return '연결축의 두 막대와 축 위치를 확인하세요.';
      const seen = new Set([o.id]);
      for (let p = parent; p; p = map.get(p.parent)) {
        if (seen.has(p.id)) return '연결된 막대를 다시 그 아래 막대에 달 수 없습니다.';
        seen.add(p.id);
      }
      if (delta(at(o, o.pivot), at(parent, o.seat)) > 1e-6) return '연결축의 두 위치가 떨어져 있습니다.';
    }
    return '';
  }
  function release(o) {
    const next = { ...o };
    if (o.pivot != null) next.lastPivot = o.pivot;
    delete next.parent;
    delete next.seat;
    delete next.pivot;
    return next;
  }
  function prune(world) {
    if (!world.lines) return;
    for (const [i, o] of world.lines.entries()) {
      if (o.parent != null && !world.lines.some((p) => p.id === o.parent))
        world.lines[i] = release(o);
    }
  }
  // A mass on a bar is still a ball. Ropes, fields, measurements, and
  // collisions use the same ball ID. Only the design position follows
  // the mounting point here. The solver handles motion during playback.
  function positionLoads(l, world, release = false) {
    for (const b of l.balls) {
      if (!b.mount) continue;
      if (b.mount.gear) {
        const pin = Gears.point(l, b.mount);
        if (pin) Object.assign(b, pin);
        else if (release) delete b.mount;
        continue;
      }
      const bar = world.lines.find((o) => o.id === b.mount.rod);
      if (bar) Object.assign(b, at(bar, b.mount.t));
      else if (release) delete b.mount;
    }
  }
  function preview(l, world) {
    if (!l.balls.some((b) => b.mount)) return l;
    const next = { ...l, balls: l.balls.map((b) => b.mount ? { ...b } : b) };
    positionLoads(next, world);
    return next;
  }
  function loaded(l, id) {
    return id != null && l.balls.some((b) => b.mount?.rod === id);
  }
  function anchor(o, t, p) {
    const from = at(o, t);
    const dx = p.x - from.x, dy = p.y - from.y;
    if (Math.abs(dx) + Math.abs(dy) < 1e-10) return o;
    return { ...o, x1: o.x1 + dx, x2: o.x2 + dx, y1: o.y1 + dy, y2: o.y2 + dy };
  }
  // Angle and length edits keep the bearing in place. For a free
  // bar the opposite end is the reference when dragging either tip.
  function shape(o, angle, length, t = o.pivot ?? 0) {
    const pin = at(o, t);
    const x = Math.cos(angle) * length, y = Math.sin(angle) * length;
    return { ...o, x1: pin.x - t * x, y1: pin.y - t * y,
      x2: pin.x + (1 - t) * x, y2: pin.y + (1 - t) * y };
  }
  // Grabbing either side of the arm turns it about the same world
  // bearing. Only the separate end grips can change the length.
  function swing(o, from, to) {
    const pin = at(o, o.pivot);
    if (delta(pin, to) < 1e-6) return o;
    const dx = o.x2 - o.x1, dy = o.y2 - o.y1;
    const side = (from.x - pin.x) * dx + (from.y - pin.y) * dy < 0 ? -1 : 1;
    const angle = Math.atan2(side * (to.y - pin.y), side * (to.x - pin.x));
    return shape(o, angle, Math.hypot(dx, dy));
  }
  function tip(o, p, first) {
    const t = o.pivot ?? (first ? 1 : 0);
    const pin = at(o, t), arm = (first ? 0 : 1) - t;
    if (Math.abs(arm) < 1e-6 || delta(p, pin) < 1e-6) return o;
    const angle = Math.atan2((p.y - pin.y) / arm, (p.x - pin.x) / arm);
    return shape(o, angle, o.keepLength ? delta(...Objects.ends(o)) : delta(p, pin) / Math.abs(arm), t);
  }
  // Translate descendants without altering their lengths or initial angles.
  // Work on copies until the entire arrangement passes the collision checks.
  function align(lines) {
    if (!lines.some((o) => o.parent != null)) return lines;
    const map = new Map(lines.map((o) => [o.id, o])), seen = new Set();
    function visit(o) {
      if (seen.has(o.id)) return map.get(o.id);
      seen.add(o.id);
      const parent = map.get(o.parent);
      if (!parent || o.parent == null) return o;
      const next = anchor(o, o.pivot, at(visit(parent), o.seat));
      map.set(o.id, next);
      return next;
    }
    return lines.map(visit);
  }
  function edit(lines, group) {
    if (!group.some((g) => g.key === 'lines')) return group;
    if (!lines.length) {
      const aligned = align(group.filter((g) => g.key === 'lines').map((g) => g.item));
      return group.map((g) => g.key === 'lines' ? { ...g, item: aligned.find((o) => o.id === g.item.id) } : g);
    }
    if (!lines.some((o) => o.parent != null)) return group;
    const targets = new Map(group.map((g) => [g.item.id, g.item]));
    const next = align(lines.map((o) => targets.get(o.id) ?? o));
    const result = group.slice();
    for (const [i, item] of next.entries()) {
      if (lines[i] === item) continue;
      const k = result.findIndex((g) => g.item.id === item.id);
      if (k < 0) result.push({ key: 'lines', item });
      else result[k] = { ...result[k], item };
    }
    return result;
  }
  function family(lines, id) {
    const ids = new Set([id]);
    for (const n of ids) for (const o of lines) {
      if (o.parent === n) ids.add(o.id);
      if (o.id === n && o.parent != null) ids.add(o.parent);
    }
    return ids;
  }
  return { bar, at, relative, joined, issue, release, prune, positionLoads, preview, loaded,
    anchor, shape, swing, tip, align, edit, family };
})();
