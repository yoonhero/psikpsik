// Rope ends refer to a ball or pin by ID, or to a material point on a bar.
// Numeric bar IDs belong to the device timeline. String IDs belong to the
// massless frames. Both use the same fractional distance from the first end.
const Rigging = (() => {
  const A = Assembly;
  const owner = (p) => p?.gear ?? p?.rod ?? p;
  const ref = (p) => typeof p === 'string' ? p : p.gear ? { gear: p.gear, t: p.t, angle: p.angle }
    : p.rod != null ? { rod: p.rod, t: p.t } : p.id;
  const tag = (id) => typeof id === 'string' ? id : id.gear ? id.gear + '@' + id.t + '/' + (id.t ? (id.angle % 360 + 360) % 360 : 0)
    : id.rod + '@' + id.t;
  function point(l, world, end, state, points) {
    const node = (id) => points?.find((p) => p.id === id) ?? A.node(l, id);
    if (typeof end === 'string') return node(end);
    if (!end || !(end.t >= 0 && end.t <= 1)) return;
    if (end.gear) return Gears.point(l, end, state);
    if (typeof end.rod === 'number') {
      const o = world.lines?.find((o) => o.id === end.rod);
      if (o && !o.bend) return A.between(...Objects.ends(Physics.pose(o, state)), end.t);
    } else {
      const j = l.links.find((j) => j.id === end.rod && j.kind === 'rod');
      if (j && node(j.a) && node(j.b)) return A.between(node(j.a), node(j.b), end.t);
    }
  }
  function prune(l, world) {
    Hinges.positionLoads(l, world, true);
    for (const w of l.wheels ?? []) if (w.hub && !point(l, world, w.hub)) A.remove(l, w.id);
    l.links = l.links.filter((j) => (j.kind !== 'rope' && !Couplings.has(j)) ||
      (point(l, world, j.a) && point(l, world, j.b)));
  }
  // A strand is a convenient handle for its whole connected mechanism.
  // Use IDs (including numeric bar IDs) so a loop cannot move a node twice.
  function cluster(l, world, id) {
    const graph = new Map();
    function edge(u, v) {
      if (!graph.has(u)) graph.set(u, []);
      graph.get(u).push(v);
    }
    function link(u, end) {
      const v = owner(end);
      edge(u, v);
      edge(v, u);
    }
    for (const j of l.links) {
      link(j.id, j.a);
      link(j.id, j.b);
      for (const w of j.via ?? []) link(j.id, w.id);
    }
    for (const b of l.balls) if (b.mount) link(b.id, b.mount);
    for (const [a, b] of Gears.pairs(l)) link(a.id, b.id);
    for (const w of l.wheels ?? []) if (w.hub) link(w.id, w.hub);
    for (const o of world.lines) if (o.parent != null) link(o.id, o.parent);
    for (const m of world.motors) link(m.id, m.target);
    const parts = new Set([id]);
    for (const u of parts) for (const v of graph.get(u) ?? []) parts.add(v);
    return parts;
  }
  function translate(l, world, parts, dx, dy) {
    const scene = structuredClone(l);
    for (const p of [...scene.balls, ...scene.pins, ...(scene.wheels ?? []), ...(scene.gears ?? [])]) {
      if (!parts.has(p.id)) continue;
      p.x += dx;
      p.y += dy;
    }
    for (const j of scene.links) if (j.kind === 'pulley' && parts.has(j.id)) j.height += dy;
    const lines = world.lines.map((o) => parts.has(o.id) ?
      { ...o, x1: o.x1 + dx, x2: o.x2 + dx, y1: o.y1 + dy, y2: o.y2 + dy } : o);
    return { scene, layout: { ...world, lines } };
  }
  function midpoint(l, world, parts) {
    const nodes = [...l.balls, ...l.pins, ...wheels(l, world), ...(l.gears ?? [])].filter((p) => parts.has(p.id));
    for (const o of world.lines) if (parts.has(o.id)) nodes.push(...Objects.ends(o));
    for (const j of l.links) if (j.kind === 'pulley' && parts.has(j.id)) nodes.push(A.wheel(l, j));
    return Objects.bounds(nodes.map((item) => ({ key: 'node', item })));
  }
  // Allocate every new identifier before reconnecting anything. A moving
  // wheel may be on a bar whose own pivot is on an even later bar.
  function duplicate(l, world, parts, nextId, dx, dy, source) {
    const from = source?.world ?? world;
    const moved = translate(source?.level ?? l, from, parts, dx, dy);
    const scene = structuredClone(l);
    const layout = { ...world, lines: world.lines.slice(), motors: world.motors.slice() };
    const ids = new Map(), copies = [];
    function insert(src, target, type) {
      for (const o of src) {
        if (!parts.has(o.id)) continue;
        const id = type ? A.fresh(scene, type) : nextId++;
        const copy = { ...o, id };
        // A ball in an older saved drawing inherits its bounce from that
        // sheet. Preserve it on import even when the destination differs.
        if (type === 'ball' && source?.level.restitution != null && source.level.restitution !== l.restitution)
          copy.restitution ??= source.level.restitution;
        ids.set(o.id, id);
        copies.push(copy);
        target.push(copy);
      }
    }
    insert(moved.scene.balls, scene.balls, 'ball');
    insert(moved.scene.pins, scene.pins, 'pin');
    insert(moved.scene.wheels, scene.wheels, 'wheel');
    if (scene.gears) insert(moved.scene.gears, scene.gears, 'gear');
    insert(moved.scene.links, scene.links, 'link');
    insert(moved.layout.lines, layout.lines);
    insert(from.motors, layout.motors);
    const resolve = (p) => p.gear ? { ...p, gear: ids.get(p.gear) }
      : p.rod != null ? { ...p, rod: ids.get(p.rod) } : ids.get(p);
    for (const o of copies) {
      for (const key of ['a', 'b', 'mount', 'hub', 'parent', 'target'])
        if (o[key] != null) o[key] = resolve(o[key]);
      if (o.via) o.via = o.via.map((w) => ({ ...w, id: ids.get(w.id) }));
    }
    return { scene, layout, ids, nextId };
  }
  function bounds(l, world) {
    const points = [...l.balls, ...l.pins];
    for (const g of [...A.wheels(l, world), ...(l.gears ?? [])]) {
      const r = g.kind === 'gear' ? Gears.radius(g) : g.r;
      points.push({ x: g.x - r, y: g.y - r }, { x: g.x + r, y: g.y + r * 1.5 });
    }
    const devices = Objects.keys.flatMap((key) => (world[key] ?? []).map((item) => ({ key, item })));
    return Objects.bounds([...devices, ...points.map((item) => ({ key: 'node', item }))]);
  }
  // The orbit templates set up a planet and launch conditions. They
  // contain no apparatus to transplant into another gravitational field.
  function hasApparatus(entry) {
    const l = entry.level;
    return !!(l?.free && (l.links.length || l.gears?.length || l.wheels?.length || l.pins.length ||
      Objects.keys.some((key) => entry.world[key]?.length)));
  }
  // Bring one drawing into another without sharing IDs, timeline events
  // or mutable arrays. The receiving sheet owns terrain and surface coatings.
  function append(l, world, nextId, entry) {
    const { level: other, world: from } = entry;
    const parts = new Set([other.balls, other.pins, other.wheels ?? [], other.gears ?? [], other.links,
      from.lines, from.motors].flat().map((o) => o.id));
    const existing = bounds(l, world), incoming = bounds(other, from);
    if (!Number.isFinite(incoming.x)) return;
    const edge = Math.max(existing.x2, l.h ? 0 : -Infinity, l.slope ? Mechanics.slope(l, Physics.radius).end : -Infinity);
    const dx = Number.isFinite(edge) ? Math.ceil((edge + 2.5 - incoming.x1) * 10) / 10 : 0;
    const sceneY = l.plan || !other.plan ? 0 : Math.max(0, -incoming.y1);
    const result = duplicate(l, world, parts, nextId, dx, sceneY, entry);
    const { scene, layout, ids } = result;
    scene.joined = true;
    if (!l.balls.length && scene.balls.length) scene.observe = ids.get(other.observe) ?? scene.balls[0].id;
    for (const key of Objects.keys) {
      if (key === 'lines' || !from[key]?.length) continue;
      const extra = Objects.transform(from[key].map((item) => ({ key, item })), dx, sceneY);
      layout[key] = [...world[key], ...extra.map(({ item }) => ({ ...item, id: result.nextId++ }))];
    }
    if (!l.induction && other.induction) {
      scene.induction = other.induction;
      if (other.fieldBox)
        scene.fieldBox = { ...other.fieldBox, x: other.fieldBox.x + dx, y: other.fieldBox.y + sceneY };
    }
    return result;
  }
  function center(l, world, w, state, points) {
    if (!w.hub) return w;
    const p = point(l, world, w.hub, state, points);
    return p && { ...w, x: p.x, y: p.y };
  }
  const wheels = (l, world, state, points) => (l.wheels ?? [])
    .map((w) => center(l, world, w, state, points)).filter(Boolean);
  // Snap the line of action, not the centre of a sheave. This works in
  // either order: dropping a load beneath a rim or adding a wheel above it.
  function align(l, world, p, gap, { id, origin, radius = 0 }) {
    const result = { x: p.x, y: p.y, guides: [] };
    const best = { x: gap, y: gap }, lines = {};
    function match(q, axis, offset = 0) {
      const other = axis === 'x' ? 'y' : 'x';
      if (Math.abs(p[other] - q[other]) < 0.5) return;
      const d = Math.abs(p[axis] - q[axis] - offset);
      if (d >= best[axis]) return;
      best[axis] = d;
      result[axis] = q[axis] + offset;
      lines[axis] = { a: q, b: { ...p, [axis]: q[axis] } };
    }
    if (origin) {
      match(origin, 'x');
      match(origin, 'y');
    }
    for (const w of wheels(l, world)) {
      if (w.id === id || (id && w.hub === id)) continue;
      for (const sign of [-1, 1]) {
        match({ x: w.x + sign * w.r, y: w.y }, 'x', -sign * radius);
        match({ y: w.y + sign * w.r, x: w.x }, 'y', -sign * radius);
      }
    }
    if (radius) {
      const supports = [...l.balls, ...l.pins, ...world.lines.flatMap(Objects.ends)];
      for (const a of supports) for (const sign of [-1, 1]) {
        match(a, 'x', sign * radius);
        match(a, 'y', sign * radius);
      }
    }
    for (const q of [...l.balls, ...l.pins]) if (q.id !== id) match(q, 'y');
    result.guides = Object.values(lines);
    return result;
  }
  const via = (l, world, j) => (j.via ?? []).map(({ id, side }) => {
    const w = l.wheels?.find((w) => w.id === id);
    const c = w && center(l, world, w);
    return c && { ...c, side };
  });
  // A knot pulled over a wheel specifies the end of the route. When the
  // user picks just a wheel, thread the nearest free span. Reuse the other
  // references unchanged, including any manually chosen winding directions.
  function thread(l, world, j, w, end) {
    const route = j.via ?? [];
    if (route.some((q) => q.id === w.id)) return route.filter((q) => q.id !== w.id);
    let at = end === 'b' ? route.length : 0;
    if (!end && route.length) {
      let best = Infinity;
      for (const [i, span] of design(l, world, j).initial.spans.entries()) {
        const { a, u, v, length } = span;
        const d = clamp((w.x - a.x) * u + (w.y - a.y) * v, 0, length);
        const gap = Math.hypot(a.x + u * d - w.x, a.y + v * d - w.y);
        if (gap < best) { best = gap; at = i; }
      }
    }
    return [...route.slice(0, at), { id: w.id }, ...route.slice(at)];
  }
  function issue(l, world, j, pairs) {
    const a = point(l, world, j.a), b = point(l, world, j.b);
    if (!a || !b) return '실 끝을 공, 고정점, 곧은 막대 중 하나에 묶으세요.';
    const wheels = via(l, world, j);
    if (wheels.some((w) => !w)) return '실을 걸 도르래를 다시 고르세요.';
    if (new Set(wheels.map((w) => w.id)).size !== wheels.length)
      return '같은 도르래를 두 번 지납니다. 실의 경로를 확인하세요.';
    if (tag(j.a) === tag(j.b) || (!wheels.length && delta(a, b) < 0.01))
      return '실의 두 끝을 서로 다른 지점에 묶으세요.';
    if (!Number.isFinite(j.slack) || j.slack < 0) return '실의 여유 길이는 0 m 이상이어야 합니다.';
    if (wheels.length && (delta(a, wheels[0]) <= wheels[0].r || delta(b, wheels.at(-1)) <= wheels.at(-1).r))
      return '실 끝을 도르래 바깥에 놓으세요.';
    if (j.fixedLength != null) {
      if (!Number.isFinite(j.fixedLength) || j.fixedLength <= 0) return '실의 전체 길이는 0 m보다 커야 합니다.';
      const needed = design(l, world, j).initial.length;
      if (needed > j.fixedLength + 1e-8)
        return '실 ' + j.id.slice(1) + '이 짧습니다. 이 배치에는 ' + Math.ceil(needed * 1000) / 1000 + ' m 이상 필요합니다.';
    }
    const keys = [tag(j.a), ...wheels.map((w) => w.id + '/' + (w.side || 0)), tag(j.b)];
    const reverse = [tag(j.b), ...wheels.map((w) => w.id + '/' + (-w.side || 0)).reverse(), tag(j.a)];
    const key = 'rope/' + [keys.join(':'), reverse.join(':')].sort()[0];
    if (pairs.has(key)) return '같은 경로로 이미 실이 연결돼 있습니다.';
    pairs.add(key);
    return '';
  }

  // The straight part touches both circles. In its local coordinates the
  // centre separation is (length, signedRadiusB - signedRadiusA).
  // A point is a circle of radius zero. Positive side means CCW travel.
  const tau = Math.PI * 2;
  function tangent(a, b) {
    const ra = a.side ? a.side * a.r : 0, rb = b.side ? b.side * b.r : 0;
    const x = b.x - a.x, y = b.y - a.y, h = rb - ra;
    const d2 = x * x + y * y;
    const length = Math.sqrt(Math.max(0, d2 - h * h));
    const u = d2 ? (length * x + h * y) / d2 : 0;
    const v = d2 ? (length * y - h * x) / d2 : 0;
    return {
      length, u, v,
      a: { x: a.x + ra * v, y: a.y - ra * u },
      b: { x: b.x + rb * v, y: b.y - rb * u },
    };
  }
  function wrap(w, left, right, previous) {
    const raw = w.side * Math.atan2(left.u * right.v - left.v * right.u, left.u * right.u + left.v * right.v);
    if (previous != null) return raw + tau * Math.round((previous - raw) / tau);
    return raw < -1e-10 ? raw + tau : Math.max(0, raw);
  }
  // A wheel can be threaded in two directions. Pick the shortest continuous
  // initial thread, respecting any explicit choices. Only the last tangent
  // affects the price of extending a route, so there are at most four states.
  function orient(a, b, wheels) {
    if (!wheels.length) return [];
    let paths = [{ w: a, cost: 0 }];
    for (const next of [...wheels, b]) {
      const best = new Map();
      for (const prev of paths) {
        for (const side of next === b ? [0] : next.side ? [next.side] : [-1, 1]) {
          const w = side ? { ...next, side } : next;
          const span = tangent(prev.w, w);
          const arc = prev.span ? prev.w.r * wrap(prev.w, prev.span, span) : 0;
          const cost = prev.cost + span.length + arc;
          const key = (prev.w.side ?? 0) * 3 + side;
          if (!best.has(key) || cost < best.get(key).cost) best.set(key, { prev, w, span, cost });
        }
      }
      paths = [...best.values()];
    }
    const result = [];
    let chain = paths.reduce((x, y) => x.cost <= y.cost ? x : y).prev;
    while (chain.prev) {
      result.push(chain.w);
      chain = chain.prev;
    }
    return result.reverse();
  }
  function path(a, b, wheels, previous) {
    // Track the arc continuously through a full revolution. When a tangent
    // clears a rim the rope lifts away until it touches the rim again.
    const active = wheels.map((_, i) => i);
    const turns = Array(wheels.length).fill(0);
    for (;;) {
      const spans = [];
      let length = 0, from = a, lift = -1;
      for (let i = 0; i <= active.length; i++) {
        const to = i < active.length ? wheels[active[i]] : b;
        const span = tangent(from, to);
        if (i) {
          const k = active[i - 1];
          const angle = wrap(from, spans[i - 1], span, previous?.[k]);
          if (angle < -1e-9) {
            lift = i - 1;
            turns[k] = 0;
            break;
          }
          turns[k] = Math.max(0, angle);
          length += turns[k] * from.r;
        }
        length += span.length;
        spans.push(span);
        from = to;
      }
      if (lift === -1) return { spans, active, turns, length };
      active.splice(lift, 1);
    }
  }
  function design(l, world, j) {
    const a = point(l, world, j.a), b = point(l, world, j.b);
    const route = via(l, world, j);
    if (!a || !b || route.some((w) => !w)) return;
    const wheels = orient(a, b, route);
    const initial = path(a, b, wheels);
    const length = j.fixedLength ?? initial.length + j.slack;
    return { wheels, initial, length, slack: Math.max(0, length - initial.length) };
  }
  // During playback, a bar can be moved into the slack of an existing
  // rope, but the initial rope length is already part of the experiment.
  // Do not absorb a teleport as an enormous artificial impulse.
  function liveIssue(r, edits) {
    const l = r.level, s = r.sim;
    const layout = { ...r.world, lines: r.world.lines.map((o) => edits.get(o.id) ?? o) };
    const live = { ...layout, lines: r.world.lines.map((o) => edits.get(o.id) ?? Physics.pose(o, s)) };
    const points = r.points(s);
    const pos = (ref) => point(l, live, ref, ref?.gear ? s : null, points);
    for (const j of l.links) {
      if (j.kind === 'strut' && [j.a, j.b].some((p) => edits.has(p?.rod))) {
        const a = pos(j.a), b = pos(j.b);
        if (a && b && Math.abs(delta(a, b) - Couplings.span(l, r.design, j)) > 0.0001)
          return '진자봉의 길이가 달라집니다. 배치 화면에서 두 끝을 옮기세요.';
      }
      if (j.kind !== 'rope') continue;
      const spec = design(l, r.design, j);
      if (![j.a, j.b, ...spec.wheels.map((w) => w.hub)].some((p) => edits.has(p?.rod))) continue;
      const a = pos(j.a), b = pos(j.b);
      const rims = spec.wheels.map((w) => center(l, live, w, null, points));
      if (!a || !b || rims.some((w) => !w)) continue; // separated on an earlier edit
      const reason = issue(l, layout, j, new Set());
      if (reason) return reason;
      const next = path(a, b, rims, s.cords?.[j.id]?.turns ?? spec.initial.turns);
      if (next.length > spec.length + 0.0001)
        return '실 ' + j.id.slice(1) + '의 길이를 넘습니다. 배치 화면에서 실을 늘리세요.';
    }
    return '';
  }
  return { ref, tag, owner, point, center, wheels, prune, cluster, translate, midpoint, duplicate, bounds, hasApparatus, append,
    align, issue, via, thread, tangent, orient, path, design, liveIssue };
})();
