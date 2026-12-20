const Physics = (() => {
  const {
    Vec2,
    World,
    Circle,
    Edge,
    Chain,
    Box,
    PrismaticJoint,
    RevoluteJoint,
    Transform,
    testOverlap,
    Settings,
  } = planck;
  const G = 10,
    LEFT = -6,
    dt = 1 / 480;
  const radius = 0.43,
    rubberRadius = 0.14,
    cap = 0.14,
    halfWidth = 1.2,
    shaft = 0.3;
  const EPS = 1e-9;
  const clean = (x) => (Math.abs(x) < EPS ? 0 : x);

  // SI units. Keep the contact skin below the precision of the printed ruler.
  Settings.linearSlop = 1e-6;
  Settings.velocityThreshold = 0.05;

  function axis(angle) {
    const radians = (angle * Math.PI) / 180;
    return [clean(Math.cos(radians)), clean(Math.sin(radians))];
  }

  function distanceSquared(x, y, ax, ay, bx, by) {
    const dx = bx - ax,
      dy = by - ay;
    const length2 = dx * dx + dy * dy;
    const t = length2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length2)) : 0;
    return (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2;
  }

  // Short sections of a long brush stroke share a bounding box. Test only those
  // near the marble instead of every segment on every physics substep.
  const brushCache = new WeakMap();
  function sections(points) {
    const saved = brushCache.get(points);
    if (saved?.length === points.length) return saved.groups;
    const groups = [];
    for (let start = 0; start < points.length; start += 16) {
      const end = Math.min(start + 16, points.length - 1);
      let x1 = Infinity,
        y1 = Infinity,
        x2 = -Infinity,
        y2 = -Infinity;
      for (let i = start; i <= end; i++) {
        const x = points[i][0],
          y = points[i][1];
        x1 = Math.min(x, x1);
        x2 = Math.max(x, x2);
        y1 = Math.min(y, y1);
        y2 = Math.max(y, y2);
      }
      groups.push({ x1, x2, y1, y2, start, end });
    }
    const [a, b] = [points[0], points.at(-1)];
    const straight = points.length >= 2 && points.every(([x, y]) =>
      distanceSquared(x, y, a[0], a[1], b[0], b[1]) < EPS,
    );
    brushCache.set(points, { length: points.length, groups, straight });
    return groups;
  }
  function insideStroke({ points, size = 0.96 }, x, y) {
    const r = size / 2;
    for (const section of sections(points)) {
      if (x < section.x1 - r || x > section.x2 + r || y < section.y1 - r || y > section.y2 + r) continue;
      for (let i = section.start; i <= section.end; i++) {
        const a = points[i],
          b = points[i + 1] ?? a;
        if (distanceSquared(x, y, a[0], a[1], b[0], b[1]) <= r * r + EPS) return true;
      }
    }
    return false;
  }
  function coverage(strokes, x, y) {
    let strongest = 0;
    for (const stroke of strokes) {
      if (stroke.strength > strongest && insideStroke(stroke, x, y)) strongest = stroke.strength;
    }
    return strongest;
  }

  // Disk quadrature for painted granular material. A grazing edge must
  // entrain less material than a fully buried ball. Overpainting takes max.
  const disk = [[0, 0]];
  for (let ring = 1; ring <= 4; ring++) {
    const r = (radius * ring) / 4.5;
    for (let j = 0; j < ring * 8; j++) {
      const a = ((j + 0.5) * Math.PI) / (ring * 4);
      disk.push([r * Math.cos(a), r * Math.sin(a)]);
    }
  }
  // For a straight strip away from its ends, integrate the circular
  // segment exactly. Thin strips otherwise alias the fixed sample points.
  function diskBelow(y) {
    const t = Math.max(-1, Math.min(1, y / radius));
    return 0.5 + (Math.asin(t) + t * Math.sqrt(1 - t * t)) / Math.PI;
  }
  function sandFraction(strokes, x, y) {
    let full = 0;
    const partial = [];
    for (const stroke of strokes) {
      if (stroke.strength <= full) continue;
      const r = (stroke.size ?? 0.96) * 0.5,
        points = stroke.points;
      let near = Infinity;
      for (const region of sections(points)) {
        if (
          x < region.x1 - r - radius ||
          x > region.x2 + r + radius ||
          y < region.y1 - r - radius ||
          y > region.y2 + r + radius
        )
          continue;
        for (let i = region.start; i <= region.end; i++) {
          const a = points[i],
            b = points[i + 1] ?? a;
          near = Math.min(near, distanceSquared(x, y, a[0], a[1], b[0], b[1]));
        }
      }
      if (near >= (r + radius) ** 2) continue;
      if (r >= radius && near <= (r - radius) ** 2) full = stroke.strength;
      else partial.push(stroke);
    }
    if (!partial.length || full >= 1) return full;
    // Deduplicate identical bands even if an overpainted stroke is reversed
    // or contains more intermediate samples than the original.
    const { points, size = 0.96 } = partial[0];
    const [ax, ay] = points[0], [bx, by] = points.at(-1);
    const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy);
    if (d >= 2 * radius && brushCache.get(points).straight) {
      const along = ((x - ax) * dx + (y - ay) * dy) / d;
      const same = (a, b) => a[0] === ax && a[1] === ay && b[0] === bx && b[1] === by;
      const uniform = partial.every((o) => {
        const a = o.points[0], b = o.points.at(-1);
        return (o.size ?? 0.96) === size && brushCache.get(o.points).straight && (same(a, b) || same(b, a));
      });
      if (uniform && along >= radius && along <= d - radius) {
        const across = ((y - ay) * dx - (x - ax) * dy) / d;
        const area = diskBelow(size / 2 - across) - diskBelow(-size / 2 - across);
        const peak = partial.reduce((max, o) => Math.max(max, o.strength), full);
        return full + (peak - full) * area;
      }
    }
    let sum = 0;
    for (const [dx, dy] of disk) sum += Math.max(full, coverage(partial, x + dx, y + dy));
    return sum / disk.length;
  }

  // A field has no designer-set range. Flags drive the readout only and
  // deliberately ignore forces below the visible scale. Integration does not.
  const airArea = 0.5 * 1.2 * 0.47 * Math.PI * radius * radius;
  const flow = {};
  function fieldAt(world, p, out = {}, screens, nozzles, fixed) {
    let fx = 0,
      fy = 0,
      wind = false,
      magnet = false;
    for (const f of nozzles ?? world.fans?.map(Air.nozzle) ?? []) {
      const jet = Air.sample(f, p.x, p.y, screens, p.id, flow);
      if (!jet) continue;
      const u = jet.vx - (p.vx ?? 0),
        v = jet.vy - (p.vy ?? 0);
      const k = airArea * jet.fill * Math.hypot(u, v);
      fx += u * k;
      fy += v * k;
      if (k * k * (u * u + v * v) > 0.0025) wind = true;
    }
    for (const { x, y, force } of world.magnets ?? []) {
      const dx = x - p.x,
        dy = y - p.y,
        d2 = dx * dx + dy * dy;
      const k = force * Magnet.factor(d2);
      fx += dx * k;
      fy += dy * k;
      if (k * k * d2 > 0.0025) magnet = true;
    }
    const layers = fixed ?? world.sand?.filter((o) => o.fixed);
    const fill = layers?.length ? sandFraction(layers, p.x, p.y) : 0;
    let drag = 0;
    if (fill) {
      // Smooth low-speed friction plus inertial drag. F · v <= 0.
      const speed = Math.hypot(p.vx ?? 0, p.vy ?? 0);
      drag = fill * (4.5 / Math.hypot(0.24, speed) + 0.54 * speed);
      fx -= drag * (p.vx ?? 0);
      fy -= drag * (p.vy ?? 0);
    }
    // Grain impulses already act on the body. Only include their tick-average
    // force here for the public vector readout, never integrate it twice.
    out.grainContact = !fixed && !!(p.sandFx || p.sandFy);
    if (out.grainContact) {
      fx += p.sandFx;
      fy += p.sandFy;
    }
    out.fx = fx;
    out.fy = fy;
    out.wind = wind;
    out.magnet = magnet;
    out.drag = drag;
    out.sand = fill;
    return out;
  }

  // Resolve both the edge of a field and its fastest possible velocity
  // relaxation. A translation cap alone cannot prevent quadratic drag from
  // reversing a light body in one substep at orbital speeds.
  function fieldSteps({ p, m }, nozzles, layers, magnets) {
    if (!nozzles.length && !layers.length && !magnets?.length) return 1;
    const speed = Math.hypot(p.vx, p.vy);
    const reach = speed * dt + 0.01;
    let rate = 0, steps = 1;
    for (const f of nozzles) {
      const fill = Air.maxFill(f, p, reach);
      rate += airArea * fill * (speed + Math.abs(f.speed));
      if (fill > 1e-6) steps = Math.max(steps, speed * dt / 0.02);
    }
    for (const layer of layers) {
      const width = reach + radius + (layer.size ?? 0.96) / 2;
      if (!sections(layer.points).some((box) => p.x >= box.x1 - width && p.x <= box.x2 + width &&
        p.y >= box.y1 - width && p.y <= box.y2 + width)) continue;
      rate += 4.5 / 0.24 + 0.54 * speed;
      steps = Math.max(steps, speed * dt / 0.01);
      break; // Overlapping brushes use the maximum density.
    }
    if (magnets?.some((o) => delta(o, p) < reach + 10)) steps = Math.max(steps, speed * dt / 0.02);
    return Math.ceil(Math.max(steps, 50 * rate * dt / m));
  }

  // A signed central angle keeps the circular profile when a player resizes or
  // mirrors a rail. Rendering, collision and the placement test share the same vertices.
  function rail({ x1, y1, x2, y2, bend = 0 }) {
    const vertices = [{ x: x1, y: y1 }];
    const dx = x2 - x1,
      dy = y2 - y1,
      len = Math.hypot(dx, dy);
    if (bend && len > EPS) {
      const a = (bend * Math.PI) / 360,
        r = len / 2 / Math.sin(a);
      // Keep chord error below 0.5 mm and adjacent normals within 0.5 degrees.
      // An odd number of spans gives a single tangent for a centered impact.
      const count =
        Math.ceil((2 * Math.abs(a)) / Math.min(Math.PI / 360, Math.sqrt(0.004 / Math.abs(r)))) | 1;
      for (let i = 1; i < count; i++) {
        const t = a * ((2 * i) / count - 1);
        const u = 0.5 + (r * Math.sin(t)) / len,
          v = (r * (Math.cos(t) - Math.cos(a))) / len;
        vertices.push({ x: x1 + u * dx - v * dy, y: y1 + u * dy + v * dx });
      }
    }
    vertices.push({ x: x2, y: y2 });
    return vertices;
  }

  function boardEdges(o, thickness = rubberRadius) {
    const points = rail(o);
    if (points.length === 2) {
      const edge = new Edge(points[0], points[1]);
      edge.m_radius = thickness;
      return [edge];
    }
    // Use the chain's neighbour data and each edge's radius-aware broad phase.
    const chain = new Chain(points);
    chain.m_radius = thickness;
    return Array.from({ length: chain.getChildCount() }, (_, i) => {
      const edge = new Edge();
      chain.getChildEdge(edge, i);
      return edge;
    });
  }

  function overlaps(level, key, rig, point, r = radius) {
    if (key === 'lines') {
      const vs = rail(rig);
      for (let i = 1; i < vs.length; i++) {
        const a = vs[i - 1],
          b = vs[i];
        if (distanceSquared(point.x, point.y, a.x, a.y, b.x, b.y) < (r + rubberRadius - EPS) ** 2)
          return true;
      }
      return false;
    }
    const [nx, ny] = axis(rig.angle);
    const x = point.x - rig.x,
      y = point.y - rig.y;
    const u = x * nx + y * ny,
      v = Math.abs(y * nx - x * ny);
    function box(lo, hi, width) {
      return Math.hypot(Math.max(0, lo - u, u - hi), Math.max(0, v - width)) < r - EPS;
    }
    return (
      box(0, cap, halfWidth) ||
      box(cap, rig.length - cap, shaft) ||
      box(rig.length - cap, rig.length, halfWidth)
    );
  }

  function overlapsBody(level, key, rig, p) {
    if (key === 'lines' && rig.id != null && level.balls?.find((b) => b.id === p.id)?.mount?.rod === rig.id)
      return false;
    return overlaps(level, key, rig, p);
  }
  function apparatusOverlap(level, key, rig, points, world = {}, state) {
    const l = Assembly.design(level);
    const onBar = (id) => key === 'lines' && rig.id != null && id != null &&
      (id.rod === rig.id || Assembly.node(l, id)?.mount?.rod === rig.id);
    if (Rigging.wheels(l, world, state, points).some((w) =>
      !onBar(w.hub) && overlaps(level, key, rig, w, w.r))) return true;
    const zero = new Transform();
    const at = (id) => points?.find((p) => p.id === id) ?? Assembly.node(l, id);
    return l.links.some((j) => {
      if (j.kind === 'pulley') {
        const w = Assembly.wheel(l, j);
        return overlaps(level, key, rig, w, w.r);
      }
      if (j.kind !== 'rod' || onBar(j.a) || onBar(j.b)) return false;
      const bar = Assembly.bar(at(j.a), at(j.b), j.width).shape();
      const hits = (part, xf) => testOverlap(bar, 0, part, 0, zero, xf);
      if (key === 'lines') return boardEdges(rig, rubberRadius - 0.001).some((edge) => hits(edge, zero));
      const xf = new Transform(new Vec2(rig.x, rig.y), (rig.angle * Math.PI) / 180);
      return (
        hits(new Box(cap / 2, halfWidth, new Vec2(cap / 2, 0)), xf) ||
        hits(new Box((rig.length - 2 * cap) / 2, shaft, new Vec2(rig.length / 2, 0)), xf) ||
        hits(new Box(cap / 2, halfWidth, new Vec2(rig.length - cap / 2, 0)), xf)
      );
    });
  }

  const material = { filterCategoryBits: 2, filterMaskBits: 5, friction: 0 };
  const solid = (body, shape, kind, restitution = 0, density = 0) =>
    body.createFixture(shape, { ...material, userData: kind, restitution, density });

  // The uniform bar has a rectangular mass distribution and rounded ends.
  // An optional pin removes translation, independently of a motor.
  function freeRod(engine, rig, anchor, motion) {
    const { x1, y1, x2, y2, pivot, mass } = rig;
    const dx = x2 - x1,
      dy = y2 - y1;
    const angle = Math.atan2(dy, dx),
      length = Math.hypot(dx, dy),
      half = length / 2;
    const center = motion ? new Vec2(motion.x, motion.y) : new Vec2((x1 + x2) / 2, (y1 + y2) / 2);
    const base = engine.createDynamicBody({ position: center, angle: angle + (motion?.turn ?? 0) });
    const pin = pivot == null || rig.parent != null ? null : base.getWorldPoint(new Vec2((pivot - 0.5) * length, 0));
    // One smooth capsule against the ball. The polygon and caps contact only other apparatus.
    const left = new Vec2(-half, 0),
      right = new Vec2(half, 0);
    const skin = new Edge(left, right);
    skin.m_radius = rubberRadius;
    base.createFixture(skin, { ...material, filterMaskBits: 1, userData: 'line' });
    const exterior = {
      filterCategoryBits: 4,
      filterMaskBits: 6,
      friction: 0.18,
      restitution: 0.05,
      userData: 'support',
    };
    const weight = base.createFixture(new Box(half, rubberRadius), {
      ...exterior,
      density: mass / (length * 2 * rubberRadius),
    });
    base.createFixture(new Circle(left, rubberRadius), exterior);
    base.createFixture(new Circle(right, rubberRadius), exterior);
    if (motion) {
      base.setLinearVelocity(new Vec2(motion.vx, motion.vy));
      base.setAngularVelocity(motion.speed);
    }
    const joint = pin
      ? engine.createJoint(new RevoluteJoint({ collideConnected: true }, anchor, base, pin))
      : null;
    return { base, weight, joint, angle, half, x1, y1, x2, y2, pivot, mass,
      parent: rig.parent, seat: rig.seat, kind: 'rod' };
  }

  function pose(rig, state) {
    const rot = state?.rotors?.[rig.id];
    return rot && rig.kind === 'rod' ? rotated(rig, rot) : rig;
  }

  function rotated(rig, rot) {
    const dx = (rig.x2 - rig.x1) / 2,
      dy = (rig.y2 - rig.y1) / 2;
    const c = Math.cos(rot.turn),
      s = Math.sin(rot.turn);
    const ux = c * dx - s * dy,
      uy = s * dx + c * dy;
    return { ...rig, x1: rot.x - ux, y1: rot.y - uy, x2: rot.x + ux, y2: rot.y + uy };
  }

  // The editor may commit the current endpoints or retain the original
  // drawing. A change of support at the same pose is not a new, resting bar.
  function remapRotor(a, b, rot) {
    if (!rot || a?.kind !== 'rod' || b?.kind !== 'rod') return null;
    const same = (o) => ['x1', 'x2', 'y1', 'y2'].every((k) => Math.abs(o[k] - b[k]) < 1e-8);
    const current = rotated(a, rot);
    const original = same(a);
    if (!original && !same(current)) return null;
    const factor = a.mass / b.mass;
    const motion = { x: rot.x, y: rot.y, turn: original ? rot.turn : 0,
      vx: rot.vx * factor, vy: rot.vy * factor, speed: rot.speed * factor };
    if (b.pivot == null || b.parent != null || a.pivot === b.pivot) return motion;
    // The pin impulse has zero moment about the new pin. Preserve L there,
    // then enforce zero velocity at the pin (inelastic capture).
    const dx = current.x2 - current.x1, dy = current.y2 - current.y1;
    const rx = (0.5 - b.pivot) * dx, ry = (0.5 - b.pivot) * dy;
    const j = (dx * dx + dy * dy + 4 * rubberRadius ** 2) / 12;
    const speed = (j * motion.speed + rx * motion.vy - ry * motion.vx) / (j + rx * rx + ry * ry);
    return { ...motion, speed, vx: -speed * ry, vy: speed * rx };
  }

  // A fixed drawing can intersect other fixed ink. A moving plank needs clearance.
  function clearance(level, lines, springs, t = 0) {
    if (!lines.some((o) => o.kind === 'rod')) return true;
    const zero = new Transform();
    const caps = lines.map((o) => boardEdges(o, rubberRadius - 0.001));
    const globe = Orbit.system(level, radius);
    const surface = globe && new Circle(new Vec2(globe.cx, globe.cy), Orbit.earth);
    const moon = globe && Orbit.moon(globe, t);
    const satellite = moon && new Circle(new Vec2(moon.x, moon.y), Orbit.lunar);
    const table = level.h
      ? new Box(4, level.h / 2, new Vec2(-4, level.h / 2 - radius))
      : level.slope
        ? Mechanics.slope(level, radius).shape()
        : null;
    for (let i = 0; i < lines.length; i++) {
      const o = lines[i];
      if (o.kind !== 'rod') continue;
      const overlaps = (part, xf = zero) => testOverlap(caps[i][0], 0, part, 0, zero, xf);
      if (surface ? overlaps(surface) : !level.plan && Math.min(o.y1, o.y2) < -radius + rubberRadius - EPS)
        return false;
      if (satellite && overlaps(satellite)) return false;
      if (table && overlaps(table)) return false;
      // Adjacent arms share the pin in parallel planes. Non-neighbours
      // still collide, and every arm contacts the floor and other devices.
      if (caps.some((vs, j) => j !== i && !Hinges.relative(o, lines[j]) && vs.some((v) => overlaps(v)))) return false;
      for (const r of springs) {
        const xf = new Transform(new Vec2(r.x, r.y), (r.angle * Math.PI) / 180);
        const { length } = r;
        if (
          overlaps(new Box(cap / 2, halfWidth, new Vec2(cap / 2, 0)), xf) ||
          overlaps(new Box((length - 2 * cap) / 2, shaft, new Vec2(length / 2, 0)), xf) ||
          overlaps(new Box(cap / 2, halfWidth, new Vec2(length - cap / 2, 0)), xf)
        )
          return false;
      }
    }
    return true;
  }

  function segment(engine, rig, anchor, motion) {
    if (rig.kind === 'rod') return freeRod(engine, rig, anchor, motion);

    const { x1, y1, x2, y2 } = rig;
    const base = engine.createBody();
    // Planck 1.5.1 uses the edge radius in its circle manifold, broad phase and
    // continuous distance proxy, including the rounded endpoints.
    for (const shape of boardEdges(rig)) solid(base, shape, 'line', rig.e);
    return { base, x1, y1, x2, y2, bend: rig.bend };
  }

  function spring(engine, rig) {
    const { x, y, angle, length } = rig;
    const [nx, ny] = axis(angle);
    const normal = new Vec2(nx, ny);
    const radians = (angle * Math.PI) / 180;
    const front = new Vec2(x + nx * (length - cap / 2), y + ny * (length - cap / 2));
    const base = engine.createBody({ position: new Vec2(x, y), angle: radians });
    const plate = engine.createDynamicBody({
      position: front,
      angle: radians,
      fixedRotation: true,
      gravityScale: 0,
      bullet: true,
    });
    const travel = (length - 2 * cap) / 2;
    // Two overlapping sleeves keep the shaft solid throughout its travel.
    solid(base, new Box(cap / 2, halfWidth, new Vec2(cap / 2, 0)), 'spring', 0.6);
    solid(base, new Box(travel / 2, shaft, new Vec2(cap + travel / 2, 0)), 'spring', 0.5);
    solid(plate, new Box(travel / 2, shaft, new Vec2(-(cap + travel) / 2, 0)), 'spring', 0.5);
    // A light 40 g plate transmits the impact to the spring without a motor.
    solid(plate, new Box(cap / 2, halfWidth), 'spring', 0, 0.04 / (2 * halfWidth * cap));
    const joint = engine.createJoint(
      new PrismaticJoint(
        { enableLimit: true, lowerTranslation: -travel, upperTranslation: 0 },
        base,
        plate,
        front,
        normal,
      ),
    );
    return { base, plate, joint, normal, travel, x, y, angle, length };
  }

  function startPoint(level) {
    return level.balls ? level.balls[0] : (level.spawn ?? { x: LEFT, y: level.h });
  }

  function layoutError(l, world) {
    const issue = Assembly.issue(l, world) || Hinges.issue(world.lines ?? []);
    if (issue) return issue;
    const globe = Orbit.system(l, radius);
    const moon = globe && Orbit.moon(globe, 0);
    const earth = globe && new Circle(new Vec2(globe.cx, globe.cy), Orbit.earth);
    const floor = l.slope ? Mechanics.slope(l, radius) : null;
    const obstacle = l.h ? new Box(4, l.h / 2, new Vec2(-4, l.h / 2 - radius)) : floor?.shape();
    const wheels = Assembly.wheels(l, world);
    const zero = new Transform();
    const bars = l.links
      .filter((j) => j.kind === 'rod')
      .map((j) => ({ j, shape: Assembly.bar(...Assembly.ends(l, j), j.width).shape() }));
    const touches = (p, r, shape) =>
      testOverlap(new Circle(new Vec2(p.x, p.y), r - 0.001), 0, shape, 0, zero, zero);
    if (!l.plan) {
      const buried = (p) => globe ? Math.hypot(p.x - globe.cx, p.y - globe.cy) < Orbit.earth - EPS : p.y < -radius - EPS;
      if (l.pins.some(buried)) return '고정점을 지면 위에 놓으세요.';
      if (world.lines?.some((o) => Objects.ends(o).some(buried))) return '판과 막대를 지면 위에 놓으세요.';
    }
    for (const [i, p] of l.balls.entries()) {
      if (globe ? Math.hypot(p.x - globe.cx, p.y - globe.cy) < Orbit.earth + radius - EPS : !l.plan && p.y < -EPS)
        return '공을 지면 위에 놓으세요.';
      if (moon && delta(moon, p) < Orbit.lunar + radius - EPS) return '공이 달과 겹칩니다.';
      if (l.h && Math.hypot(Math.max(0, p.x, -8 - p.x), Math.max(0, p.y - l.h + radius, -radius - p.y)) < radius - EPS)
        return '공이 탁자와 겹칩니다.';
      if (floor && touches(p, radius, floor.shape())) return '공이 빗면 안에 있습니다.';
      for (let k = 0; k < i; k++) if (delta(p, l.balls[k]) < 2 * radius - EPS) return '공끼리 겹칩니다.';
      if (wheels.some((w) => w.hub !== p.id && delta(w, p) < w.r + radius - EPS)) return '공이 도르래에 닿습니다.';
      if (bars.some(({ j, shape }) => j.a !== p.id && j.b !== p.id && touches(p, radius, shape)))
        return '막대가 다른 공을 통과합니다.';
    }
    for (const [i, w] of wheels.entries()) {
      const buried = globe
        ? Math.hypot(w.x - globe.cx, w.y - globe.cy) < Orbit.earth + w.r - EPS
        : !l.plan && w.y - w.r < -radius;
      if (buried || (obstacle && touches(w, w.r, obstacle))) return '도르래가 지형과 겹칩니다.';
      if (moon && delta(moon, w) < Orbit.lunar + w.r - EPS) return '도르래가 달과 겹칩니다.';
      for (let k = 0; k < i; k++) if (delta(w, wheels[k]) < w.r + wheels[k].r) return '도르래끼리 겹칩니다.';
      if (bars.some(({ j, shape }) => w.hub?.rod !== j.id && j.a !== w.hub && j.b !== w.hub && touches(w, w.r, shape)))
        return '도르래가 막대와 겹칩니다.';
    }
    for (const { shape, j } of bars) {
      if (moon && touches(moon, Orbit.lunar, shape)) return '연결봉이 달을 가로지릅니다.';
      if (
        (obstacle && testOverlap(shape, 0, obstacle, 0, zero, zero)) ||
        (earth ? testOverlap(shape, 0, earth, 0, zero, zero) :
          !l.plan && Assembly.ends(l, j).some((p) => p.y < -radius + 0.06))
      )
        return '막대가 지형을 가로지릅니다.';
    }
    if (bars.length > 1) {
      const groups = Assembly.groups(l);
      for (const [i, a] of bars.entries())
        for (const b of bars.slice(0, i)) {
          if (groups.some((g) => g.links.includes(a.j) && g.links.includes(b.j))) continue;
          if ([a.j.a, a.j.b].some((id) => id === b.j.a || id === b.j.b)) continue;
          if (testOverlap(a.shape, 0, b.shape, 0, zero, zero)) return '막대끼리 겹칩니다.';
        }
    }
    for (const key of ['lines', 'springs'])
      for (const o of world[key] ?? []) {
        if (l.balls.some((p) => overlapsBody(l, key, o, p)) || apparatusOverlap(l, key, o, null, world))
          return '공이나 연결 장치와 겹칩니다.';
      }
    if (!clearance(l, world.lines ?? [], world.springs ?? [])) return '막대가 다른 물체와 겹칩니다.';
    return '';
  }
  const canStart = (level, world) => !layoutError(Assembly.design(level), world);
  function create(level, world) {
    const { h, span, n = 1, kind, g = G, groundE = 1, free = false } = level;
    const l = Assembly.design(level);
    // A bar or sand can run alone. Give the camera an origin without
    // adding a hidden ball to the simulation.
    const firstRod = world.lines?.find((o) => o.kind === 'rod');
    const [x, y] = world.sand?.[0]?.points[0] ?? [0, 0];
    const origin = l.balls[0] ?? (firstRod ? Assembly.between(...Objects.ends(firstRod), 0.5) :
      l.gears?.length ? { x: l.gears[0].x, y: l.gears[0].y } : { x, y });
    const particles = l.balls.map((p) => {
      const [u, w] = axis(p.angle);
      return { id: p.id, x: p.x, y: p.y, vx: p.v * u, vy: p.v * w };
    });
    const planet = Orbit.system(level, radius);
    const engine = new World({
      gravity: new Vec2(0, l.plan || planet ? 0 : -g),
      allowSleep: false,
      continuousPhysics: true,
    });
    const terrain = engine.createBody();
    const slope = level.slope ? Mechanics.slope(level, radius) : null;
    if (h) solid(terrain, new Box(4, h / 2, new Vec2(-4, h / 2 - radius)), 'table');
    if (slope) solid(terrain, slope.shape(), 'incline');
    for (const w of Assembly.wheels(l, world))
      if (!w.hub) solid(terrain, new Circle(new Vec2(w.x, w.y), w.r), 'wheel');
    // Grow one continuous edge before anything reaches its end. Adjacent floor
    // pieces would otherwise create artificial landings at every seam.
    let floor = null, satellite = null, halfGround = 0;
    if (planet) {
      const center = new Vec2(planet.cx, planet.cy);
      floor = solid(terrain, new Circle(center, Orbit.earth), 'planet', groundE);
      const m = Orbit.moon(planet, 0);
      if (m) {
        satellite = engine.createKinematicBody({ position: new Vec2(m.x, m.y) });
        solid(satellite, new Circle(Orbit.lunar), 'moon', groundE);
      }
    }
    function coverFloor(x) {
      if (planet || l.plan || Math.abs(x) + 32 < halfGround) return;
      halfGround = Math.max(256, Math.abs(x) * 2 + 64);
      if (floor) terrain.destroyFixture(floor);
      floor = solid(
        terrain,
        new Edge(new Vec2(-halfGround, -radius), new Vec2(halfGround, -radius)),
        'ground',
        1,
      );
    }
    coverFloor(origin.x);

    const s = {
      ...(particles[0] ?? origin),
      others: particles.slice(1),
      t: 0,
      onTable: !!h && origin.x >= -8 && origin.x <= 0 && origin.y === h,
      pairHits: 0,
      high: origin.y,
      far: Math.abs(origin.x),
      inFlight: false,
      hits: [],
      done: false,
      stopped: false,
      value: null,
      step,
      lastContact: null,
      impacts: [],
      compression: (world.springs ?? []).map(() => 0),
      rotors: {},
      motors: {},
      motorUsed: false,
      hingeUsed: false,
      curveUsed: false,
      firstFloorGrip: false,
      springPeak: 0,
      lineHits: 0,
      springUsed: false,
      windUsed: false,
      flowDistance: {},
      magnetUsed: false,
      sandUsed: false,
      kickUsed: false,
      padUsed: false,
      roughUsed: false,
    };
    if (planet) s.planet = planet;
    const set = Mechanics.assemble(engine, terrain, level, l, s, radius);
    const focus = set.byId.get(l.observe);
    const inApparatus = focus && (Assembly.attached(l, l.observe).length ||
      Assembly.node(l, l.observe).mount || Assembly.node(l, l.observe).guide != null);
    const orbit = planet ? Orbit.create(l, set, s, radius, world) : null;
    let tick = 0,
      idle = 0,
      top = false,
      stepSize;
    const interval = free ? 15 : 10;
    let checkAt = interval,
      west = origin.x,
      east = origin.x,
      apex = origin.y,
      descending = origin.y;
    // Normal exercises retain a timeout for trapped orbits. Crossing fresh
    // stretches of paper extends the run, including the way back down.
    function measureFlight() {
      if (l.plan || !focus || (free && inApparatus)) return;
      const point = focus.p;
      s.high = Math.max(s.high, point.y);
      s.far = Math.max(s.far, Math.abs(point.x));
      const away = point.y > 12 || point.x < -8 || point.x > span + 2;
      if (!away) return;
      let advanced = !s.inFlight;
      s.inFlight = true;
      if (point.x < west - 0.5) {
        west = point.x;
        advanced = true;
      }
      if (point.x > east + 0.5) {
        east = point.x;
        advanced = true;
      }
      if (point.y > apex + 0.5) {
        apex = descending = point.y;
        advanced = true;
      }
      if (point.y < descending - 0.5) {
        descending = point.y;
        advanced = true;
      }
      if (advanced && (point.y > 0.01 || Math.abs(point.vy) > 0.05)) checkAt = s.t + interval;
    }
    // A distant piece of apparatus can be reached after the ordinary film
    // would have stopped, even on the floor or in a top-down drawing.
    const progress = new Map();
    function approaching() {
      for (const { p } of set.subjects) {
        if (Math.hypot(p.vx, p.vy) < 0.01 || Assembly.attached(l, p.id).length || Assembly.node(l, p.id).mount) continue;
        const source = Assembly.node(l, p.id);
        const travelled = delta(source, p);
        if (travelled < (progress.get(p.id) ?? 0) + 0.1) continue;
        progress.set(p.id, travelled);
        const ahead = (q) =>
          delta(source, q) > Math.max(span, travelled) &&
          (q.x - p.x) * (p.vx - (q.vx ?? 0)) + (q.y - p.y) * (p.vy - (q.vy ?? 0)) > 0.5;
        if (set.subjects.some((other) => other.p !== p && ahead(other.p))) return true;
        if (l.wheels?.some((w) => !w.hub && ahead(w))) return true;
        for (const key of Objects.keys)
          for (const item of world[key] ?? []) {
            if (Objects.points({ key, item }).some(ahead)) return true;
          }
        for (const key of ['groundGrip', 'pads']) {
          if (Object.keys(world[key] ?? {}).some((i) => ahead({ x: i / 10, y: 0 }))) return true;
        }
      }
      return false;
    }
    const devices = { lines: new Map(), springs: new Map() };
    const cords = Tension.create(engine, terrain, l, world, set, devices, s);
    const sand = Granular.create(l, world, s, set, devices);
    sand.sync();
    const geometry = {
      lines: ['kind', 'x1', 'y1', 'x2', 'y2', 'bend', 'pivot', 'parent', 'seat'],
      springs: ['x', 'y', 'angle', 'length'],
    };

    // Retain loaded joints across immutable editor snapshots, even if k changes.
    function sync(key, build) {
      const existing = devices[key];
      const items = world[key] ?? [];
      for (const rig of items) {
        const id = rig.id ?? rig;
        let device = existing.get(id), motion;
        if (device && geometry[key].some((field) => device[field] !== rig[field])) {
          motion = remapRotor(device, rig, s.rotors[id]);
          destroy(device);
          device = null;
        }
        if (!device) {
          if (rig.kind === 'rod')
            coverFloor(
              Math.max(Math.abs(rig.x1), Math.abs(rig.x2)) + Math.hypot(rig.x2 - rig.x1, rig.y2 - rig.y1),
            );
          device = build(engine, rig, terrain, motion);
          existing.set(id, device);
        }
        if (device.kind === 'rod' && device.mass !== rig.mass) {
          // Changing a weight without an impulse preserves P and L.
          const factor = device.mass / rig.mass,
            v = device.base.getLinearVelocity();
          device.weight.setDensity(rig.mass / (4 * device.half * rubberRadius));
          device.base.resetMassData();
          device.base.setLinearVelocity(new Vec2(v.x * factor, v.y * factor));
          device.base.setAngularVelocity(device.base.getAngularVelocity() * factor);
          device.mass = rig.mass;
        }
        device.base.setUserData(rig);
        device.plate?.setUserData(rig);
        device.tick = tick;
      }
      for (const [id, device] of existing) {
        if (device.tick === tick) continue;
        destroy(device);
        existing.delete(id);
      }
    }

    function destroy(device) {
      cords?.drop(device.base);
      if (device.plate) engine.destroyBody(device.plate);
      engine.destroyBody(device.base);
    }
    // Link after all bodies have been built. A live edit can replace the
    // supporting body, which also destroys its old joint inside Planck.
    const loads = l.balls.filter((b) => b.mount?.rod != null).map((b) => ({ mount: b.mount, item: set.byId.get(b.id) }));
    const seat = (parent, t) => parent.kind === 'rod'
      ? new Vec2((2 * t - 1) * parent.half, 0)
      : Hinges.at(parent, t);
    function joinBars() {
      for (const child of devices.lines.values()) {
        if (child.parent == null) continue;
        const parent = devices.lines.get(child.parent);
        if (!parent || child.support === parent.base) continue;
        child.support = parent.base;
        const a = seat(parent, child.seat);
        const b = new Vec2((2 * child.pivot - 1) * child.half, 0);
        child.joint = engine.createJoint(new RevoluteJoint({
          localAnchorA: a, localAnchorB: b, collideConnected: false,
          referenceAngle: child.angle - (parent.angle ?? 0),
        }, parent.base, child.base));
      }
      for (const load of loads) {
        const { mount, item } = load;
        const parent = devices.lines.get(mount.rod);
        if (!parent || load.support === parent.base) continue;
        load.support = parent.base;
        if (parent.base.isStatic() && item.body.isStatic()) continue;
        // Constrain only the centre. The point mass adds m*r² about
        // the fulcrum and remains available as a moving rope endpoint.
        engine.createJoint(new RevoluteJoint({
          localAnchorA: seat(parent, mount.t), localAnchorB: item.offset, collideConnected: false,
        }, parent.base, item.body));
      }
    }

    function stop(reason) {
      readRotors();
      s.stopped = reason;
      s.done = true;
    }

    function participant(contact) {
      const a = set.fixtures.get(contact.getFixtureA()),
        b = set.fixtures.get(contact.getFixtureB());
      return !a || (a.rod && b && !b.rod) ? b : a;
    }
    function other(contact, item) {
      return contact.getFixtureA() === item.fixture ? contact.getFixtureB() : contact.getFixtureA();
    }

    // The tracked flight ends at first contact with a celestial surface;
    // all other particles retain normal contacts with the same spheres.
    function arriving(item, fixture) {
      return item === orbit?.traveller && (fixture === floor || fixture.getBody() === satellite);
    }

    // Contact friction is based on the normal impulse actually solved by Box2D.
    function friction(cells, x, vx) {
      if (!cells) return 0;
      const a = x * 10;
      const b = a + vx * stepSize * 10;
      if (Math.abs(b - a) < EPS) return cells[Math.floor(a)]?.strength ?? 0;
      const low = Math.min(a, b),
        high = Math.max(a, b);
      let sum = 0;
      for (let i = Math.floor(low); i < high; i++) {
        const weight = Math.min(i + 1, high) - Math.max(i, low);
        sum += weight * (cells[i]?.strength ?? 0);
      }
      return sum / (high - low);
    }

    let railBody = null,
      railTouch = -Infinity;
    engine.on('pre-solve', (contact) => {
      const item = participant(contact);
      if (!item) {
        // Contacts of loose rods have no point-mass participant. Keep the
        // prescribed surface properties on the moving rectangular fixture.
        const a = contact.getFixtureA(),
          b = contact.getFixtureB();
        if (a.getUserData() === 'wheel' || b.getUserData() === 'wheel') {
          contact.setRestitution(0);
          contact.setFriction(0);
          return;
        }
        const support = a.getUserData() === 'support' ? a : b;
        const bar = support.getBody().getUserData();
        const face = support === a ? b : a;
        const material = face.getBody().getUserData();
        const type = face.getUserData();
        const { points, normal } = contact.getWorldManifold(null);
        const p = points[0], v = support.getBody().getLinearVelocityFromWorldPoint(p);
        let e = material?.e ?? face.getRestitution(), mu = material?.mu;
        if (type === 'ground' || (type === 'planet' && p.y >= planet.cy)) {
          const pad = world.pads?.[Math.floor(p.x * 10)];
          e = pad?.strength ?? groundE;
          mu = friction(world.groundGrip, p.x, v.x);
          if (pad) s.padUsed = true;
        } else if (type === 'table') {
          const top = (face === a ? normal.y : -normal.y) > 0.7;
          e = top ? 0 : 1;
          mu = top ? friction(world.paint, p.x - LEFT, v.x) : friction(world.wallGrip, p.y + radius, v.y);
        } else if (type === 'incline') {
          mu = friction(world.paint, slope.along(p), v.x * slope.c - v.y * slope.s);
        }
        if (mu || bar.mu) s.roughUsed = true;
        contact.setRestitution(Math.min(bar.e, e));
        contact.setFriction(Math.max(bar.mu ?? 0, mu ?? 0));
        return;
      }
      const fixture = other(contact, item);
      if (arriving(item, fixture) ||
        (planet && fixture === floor && !item.rod && Orbit.clearsSurface(planet, item.p))) {
        contact.setEnabled(false);
        return;
      }
      switch (fixture.getUserData()) {
        case 'rod': {
          const peer = set.fixtures.get(fixture);
          if (
            item.rod &&
            [item.joint.a, item.joint.b].some((id) => id === peer.joint.a || id === peer.joint.b)
          ) {
            // Two independent arms on a common hinge share its bearing.
            contact.setEnabled(false);
            return;
          }
          contact.setFriction(0);
          contact.setRestitution(l.restitution);
          break;
        }
        case 'ball': {
          const ball = set.fixtures.get(fixture);
          contact.setFriction(0);
          // Use the less elastic material, as for two moving bars.
          // Older papers specify a single coefficient for all balls.
          contact.setRestitution(item.rod ? l.restitution : Math.min(item.restitution, ball.restitution));
          break;
        }
        case 'incline': {
          const v = item.velocity();
          const mu = friction(world.paint, slope.along(item.center()), v.x * slope.c - v.y * slope.s);
          contact.setFriction(mu);
          contact.setRestitution(0);
          if (mu) s.roughUsed = true;
          break;
        }
        case 'table': {
          const normal = contact.getWorldManifold(null).normal;
          const upward = (fixture === contact.getFixtureA() ? normal.y : -normal.y) > 0.7;
          const p = item.center(),
            v = item.velocity();
          const mu = upward
            ? friction(world.paint, p.x - LEFT, v.x)
            : friction(world.wallGrip, p.y + radius, v.y);
          contact.setFriction(mu);
          contact.setRestitution(upward ? 0 : 1);
          if (mu) s.roughUsed = true;
          if (upward && item === set.a) top = true;
          break;
        }
        case 'planet':
        case 'ground': {
          const point = planet || item.rod ? contact.getWorldManifold(null).points[0] : item.center();
          if (planet && point.y < planet.cy) {
            contact.setRestitution(groundE);
            contact.setFriction(0);
            break;
          }
          const x = point.x;
          const pad = world.pads?.[Math.floor(x * 10)];
          contact.setRestitution(pad?.strength ?? groundE);
          const mu = friction(world.groundGrip, x, item.velocity().x);
          contact.setFriction(mu);
          if (s.hits.length === 1 && s.t - s.hits[0].t < stepSize && mu > 0) s.firstFloorGrip = true;
          if (mu) s.roughUsed = true;
          if (pad) s.padUsed = true;
          break;
        }
        case 'spring': {
          const mu = fixture.getBody().getUserData().mu ?? 0;
          contact.setFriction(mu);
          if (mu) s.roughUsed = true;
          break;
        }
        case 'support':
        case 'line': {
          const line = fixture.getBody().getUserData();
          if (line.bend) {
            s.curveUsed = true;
            railBody = fixture.getBody();
            railTouch = s.t;
          }
          contact.setRestitution(line.e);
          contact.setFriction(line.mu ?? 0);
          if (line.mu > 0) s.roughUsed = true;
          break;
        }
      }
    });

    engine.on('begin-contact', (contact) => {
      const item = participant(contact);
      if (!item) return;
      const fixture = other(contact, item);
      if (arriving(item, fixture)) return;
      const type = fixture.getUserData();
      const { normal, points } = contact.getWorldManifold(null);
      const sign = fixture === contact.getFixtureA() ? 1 : -1;
      const nx = sign * normal.x,
        ny = sign * normal.y;
      if (item === orbit?.traveller && (type === 'table' || type === 'incline'))
        s.sky.landed = true;
      if (type === 'table' && ny > 0.7) return;
      if (type === 'incline') return;
      const rod = item.rod;
      const p = rod ? points[0] : item.center(),
        velocity = rod ? item.base.getLinearVelocityFromWorldPoint(p) : item.velocity();
      const speed2 = velocity.x ** 2 + velocity.y ** 2;
      const relative = fixture.getBody().getLinearVelocityFromWorldPoint(points[0]);
      const approach = (relative.x - velocity.x) * nx + (relative.y - velocity.y) * ny;
      // Resting on the horizontal track at launch isn't an impact.
      if (type === 'planet' && !item.rod && Orbit.clearsSurface(planet, item.p)) return;
      if ((type === 'ground' || type === 'planet') && !s.t && approach <= 0) return;
      // Neighbouring segments share one sliding contact for sound, scoring and
      // timeline marks. Every individual contact is still resolved by the solver.
      if (
        type === 'line' &&
        fixture.getBody() === railBody &&
        s.t - railTouch < 0.1 &&
        approach < 0.4 + 0.025 * Math.sqrt(speed2)
      )
        return;
      if (approach < 0.025 && type !== 'ground' && s.lastContact && s.t - s.lastContact.t < 0.06) return;
      const dot = rod ? 0 : (p.x - item.p.x) * velocity.x + (p.y - item.p.y) * velocity.y;
      const elapsed = speed2 ? Math.min(stepSize, Math.max(0, dot / speed2)) : 0;
      const t = s.t + elapsed;
      // A manifold is a point on the contact skin, not a centre. Sample both
      // bodies at the same time of impact, before the solver applies impulses.
      // Non-participants in a CCD pass may already be ahead by a substep.
      const peer = fixture.getBody();
      const sample = [];
      for (const ball of set.subjects) {
        if (ball.body === (item.body ?? item.base) || ball.body === peer) {
          const { x, y } = ball.center();
          sample.push(x, y);
        } else {
          const q = ball.p;
          sample.push(q.x + q.vx * elapsed, q.y + q.vy * elapsed);
        }
      }
      s.impacts.push(sample);
      s.lastContact = {
        x: points[0].x,
        y: points[0].y,
        nx,
        ny,
        t,
        approach,
        who: rod ? 'rod' : item.id,
        other: set.fixtures.get(fixture)?.id,
        kind: type === 'table' ? 'wall' : type,
      };
      if (rod) s.rodHit = true;
      if (type === 'ball') {
        s.pairHits++;
        s.pairTime = t;
      }
      if (type === 'line') {
        s.lineHits++;
        if (fixture.getBody().getUserData().kind === 'rod') {
          s.lastContact.kind = 'arm';
          if (fixture.getBody().getUserData().pivot != null) s.hingeUsed = true;
        }
      }
      if (type === 'spring') s.springUsed = true;
      if (type === 'planet' && item === focus && approach > 0.025)
        s.hits.push({ x: points[0].x, y: points[0].y, t });
      if (type !== 'ground' || s.done || velocity.y >= -0.0001) return;
      if (item !== focus && !level.measureBoth) return;
      // Interpolate the center back from the CCD contact skin to the floor tangent.
      const offset = velocity.y < 0 ? Math.max(-stepSize, Math.min(stepSize, -p.y / velocity.y)) : 0;
      const hit = { x: p.x + velocity.x * offset, t: t + offset };
      // Keep both bodies live after the first impact. A new map per landing
      // keeps already recorded frames valid when the player scrubs backward.
      if (level.measureBoth && !s.landings?.[item.id]) {
        s.landings = { ...s.landings, [item.id]: hit };
        if (item === focus) s.value = Math.abs(hit.x);
      }
      if (item !== focus) return;
      s.hits.push(hit);
      if (!free && !level.measureBoth && !level.duration && !level.pivot && s.hits.length === n) {
        Object.assign(item.p, { x: hit.x, y: 0, vx: velocity.x, vy: velocity.y });
        s.t = hit.t;
        s.done = true;
        s.onTable = false;
        s.value = kind === 'time' ? hit.t : Math.abs(hit.x);
      }
    });

    let swinging = [];
    const powered = [];
    function readRotors(geometryOnly = false) {
      if (set.gears.size && !geometryOnly) set.readGears();
      if (!geometryOnly && (powered.length || Object.keys(s.motors).length)) {
        const readings = {};
        for (const [drive, joint] of powered) {
          const value = (readings[drive.id] = Motors.read(joint, stepSize));
          if (Math.abs(value.torque) > 0.0001) s.motorUsed = true;
        }
        s.motors = readings;
      }
      if (!swinging.length) {
        if (!origin.id) s.angularSpeed = s.gears?.[l.gears?.[0]?.id]?.speed ?? 0;
        if (Object.keys(s.rotors).length) s.rotors = {};
        return;
      }
      const poses = {};
      for (const { base, angle } of swinging) {
        const { x, y } = base.getPosition();
        coverFloor(x);
        poses[base.getUserData().id] = {
          x,
          y,
          vx: base.getLinearVelocity().x,
          vy: base.getLinearVelocity().y,
          turn: base.getAngle() - angle,
          speed: base.getAngularVelocity(),
        };
      }
      s.rotors = poses;
      if (!origin.id) {
        const pose = poses[firstRod?.id] ?? Object.values(poses)[0];
        if (pose) {
          s.x = pose.x;
          s.y = pose.y;
          s.angularSpeed = pose.speed;
        }
      }
    }

    // Integrate the normal pressure on a moving rod. Opposite sides
    // of the hinge have different relative velocities and lever arms.
    function pushBoard({ base, half, midpoint, tilt = 0, joint }, fan, screens) {
      const c = midpoint ? base.getWorldPoint(midpoint) : base.getPosition(),
        a = base.getAngle() + tilt;
      const u = Math.cos(a),
        v = Math.sin(a);
      const count = clamp(Math.ceil((2 * half) / 0.24), 8, 36),
        ds = (2 * half) / count;
      const owner = midpoint ? joint : base.getUserData();
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) * ds - half;
        const x = c.x + u * t,
          y = c.y + v * t;
        const jet = Air.sample(fan, x, y, screens, owner, flow);
        if (!jet) continue;
        const point = new Vec2(x, y);
        const vel = base.getLinearVelocityFromWorldPoint(point);
        const normal = (jet.vy - vel.y) * u - (jet.vx - vel.x) * v;
        const force =
          0.5 *
          1.2 *
          1.17 *
          (midpoint ? (joint.width ?? 0.12) : 2 * rubberRadius) *
          ds *
          jet.fill *
          normal *
          Math.abs(normal);
        base.applyForce(new Vec2(-v * force, u * force), point, true);
        if (Math.abs(force) > 0.002) s.windUsed = true;
      }
    }

    const applied = {};
    // A plan-view bar loads the sheet along its length. Independent
    // Coulomb constraints allow an off-centre patch to produce torque, and
    // hold a resting bar without reversing its velocity at low speed.
    function dragBar(bar) {
      if (!world.patches?.length && !bar.shoes) return;
      const { base, half, mass } = bar;
      if (!bar.shoes) {
        const count = 2 * clamp(Math.ceil(half / 0.25), 2, 16);
        bar.shoes = Array.from({ length: count }, (_, i) => {
          const local = new Vec2(half * ((2 * i + 1) / count - 1), 0);
          const joint = engine.createJoint(new planck.FrictionJoint(
            { collideConnected: true }, terrain, base, base.getWorldPoint(local),
          ));
          return { local, joint };
        });
      }
      const load = mass * (l.normalG ?? 10) / bar.shoes.length;
      for (const { local, joint } of bar.shoes) {
        const p = base.getWorldPoint(local);
        const mu = coverage(world.patches ?? [], p.x, p.y);
        if (mu && load) s.roughUsed = true;
        joint.setMaxForce(mu * load);
      }
    }
    const points = set.subjects.map((o) => o.p);
    let nozzles = [];
    function forces() {
      let screens;
      if (nozzles.length) {
        if (swinging.length) readRotors(true);
        screens = Occlusion.screens(l, world, s, points);
        for (const f of nozzles) {
          for (const wing of swinging) pushBoard(wing, f, screens);
          for (const rod of set.rods) pushBoard(rod, f, screens);
        }
      }
      for (const item of set.subjects) {
        const { fx, fy, wind, magnet, drag } = fieldAt(world, item.p, applied, screens, nozzles, sand.fixed);
        if (wind) s.windUsed = true;
        item.p.sand = applied.sand;
        if (magnet) s.magnetUsed = true;
        if (drag && (item.p.vx || item.p.vy)) s.sandUsed = true;
        if (fx || fy) item.body.applyForce(new Vec2(fx, fy), item.center(), true);
        const mu = l.plan && world.patches?.length ? coverage(world.patches, item.p.x, item.p.y) : 0;
        if (mu && l.normalG !== 0) s.roughUsed = true;
        set.drive(item, mu);
      }
      if (l.plan) for (const bar of swinging) dragBar(bar);
      set.brake();
      for (const device of devices.springs.values()) {
        const { plate, joint, normal, base } = device;
        const force = -base.getUserData().k * joint.getJointTranslation();
        if (force) plate.applyForceToCenter(new Vec2(force * normal.x, force * normal.y), true);
      }
    }

    function advanceAir(seconds) {
      if (!world.fans?.length) return;
      const distance = {};
      for (const f of world.fans) distance[f.id] = (s.flowDistance[f.id] || 0) + seconds * f.power;
      s.flowDistance = distance;
    }

    function step(kick, nextEditTick) {
      if (s.done) return;
      s.impacts.length = 0;
      sync('lines', segment);
      joinBars();
      sync('springs', spring);
      cords?.sync();
      for (const { p } of set.subjects) p.sandFx = p.sandFy = 0;
      sand.sync();
      nozzles = world.fans?.filter((f) => f.power).map(Air.nozzle) ?? [];
      swinging = [];
      for (const dev of devices.lines.values()) if (dev.kind === 'rod') swinging.push(dev);
      const motors = world.motors ?? [];
      powered.length = 0;
      for (const [id, { joint }] of set.gears) {
        const drive = motors.find((m) => m.target === id);
        Motors.configure(joint, drive);
        if (drive) powered.push([drive, joint]);
      }
      for (const frame of set.frames) {
        const drive = motors.find((m) => frame.links.some((j) => j.id === m.target));
        Motors.configure(frame.hinge, drive);
        if (drive) powered.push([drive, frame.hinge]);
      }
      for (const dev of swinging) {
        if (!dev.joint) continue;
        const drive = motors.find((m) => m.target === dev.base.getUserData().id);
        Motors.configure(dev.joint, drive);
        if (drive) powered.push([drive, dev.joint]);
      }
      // Planck's dynamic-vs-dynamic time-of-impact pass omits joint impulses.
      // A rotating plate needs its pin solved together with the contact. Use
      // small relative motion steps for this pair; static surfaces retain CCD.
      const jointMotion = swinging.length || l.links.length || set.gears.size;
      for (const item of set.subjects) item.body.setBullet(!jointMotion);
      if (kick?.tick === tick && !s.kickUsed) {
        const item = set.byId.get(kick.target ?? s.id);
        item.body.applyLinearImpulse(new Vec2(kick.jx, kick.jy), item.center(), true);
        s.kickTarget = item.id;
        s.kickTime = s.t;
        for (const item of set.subjects) item.read();
        s.kickUsed = true;
      }
      orbit?.enter(tick);
      if (s.sky) s.sky.hasField = !!(nozzles.length || world.magnets?.some((o) => o.force));
      s.compression.length = devices.springs.size;
      const before = s.t;
      if (s.sky && Coast.step(orbit, s, l, world, set, devices, nozzles)) {
        advanceAir(s.t - before);
        if (satellite) {
          const m = Orbit.moon(planet, s.t);
          satellite.setPosition(new Vec2(m.x, m.y));
          satellite.setLinearVelocity(new Vec2(m.vx, m.vy));
        }
        orbit.measure(++tick);
        measureFlight();
        return;
      }
      advanceAir(dt);
      // Pinned contacts and spring end stops need fine joint steps.
      // Distant orbital motion must not force thousands of joint solves
      // for a mechanism on the other side of Earth.
      const maxSpeed = set.subjects.reduce((v, o) => Math.max(v, o.velocity().length()), 0);
      let speed = 0;
      for (const { joint } of devices.springs.values())
        speed = Math.max(speed, Math.abs(joint.getJointSpeed()));
      for (const wing of swinging)
        speed = Math.max(
          speed,
          wing.base.getLinearVelocity().length() + Math.abs(wing.base.getAngularVelocity()) * wing.half,
        );
      if (devices.springs.size || jointMotion || set.b)
        for (const item of set.subjects) {
          const v = item.velocity().length();
          if (item === orbit?.traveller) {
            const { x, y } = item.p;
            const d = radius + (v + Math.max(maxSpeed, speed)) * dt + 0.01;
            let nearby = false;
            engine.queryAABB(new planck.AABB(new Vec2(x - d, y - d), new Vec2(x + d, y + d)), (fixture) => {
              const body = fixture.getBody();
              if (body !== item.body && body.isDynamic()) nearby = true;
              return !nearby;
            });
            if (!nearby) {
              item.body.setBullet(true);
              continue;
            }
          }
          speed = Math.max(speed, v);
        }
      const slices = sand.count ? sand.subdivisions(dt) : 1;
      // Keep every displacement inside Planck's 2 m translation limit.
      const field = set.subjects.reduce((n, o) =>
        Math.max(n, fieldSteps(o, nozzles, sand.fixed, world.magnets)), 1);
      const substeps = Math.max(6, slices, field, Math.ceil((set.excitation?.rate ?? 0) * dt / 0.04), Math.ceil(maxSpeed * dt / 1.5),
        Math.ceil((speed * dt) / (jointMotion ? 0.0018 : 0.005)));
      stepSize = dt / substeps;
      const start = s.t;
      // Resolve fast grain and ball motion on subdivisions of the same
      // input clock. Gravity-driven piles need finer steps to limit compression.
      const stride = Math.floor(substeps / slices);
      for (let i = 0; i < substeps; i++) {
        if (sand.count && i % stride === 0) {
          if (swinging.length) readRotors(true);
          sand.advance(Math.min(stride, substeps - i) * stepSize, nozzles);
        }
        set.excitation?.apply(s.t, stepSize);
        forces();
        top = false;
        if (satellite) {
          const m = Orbit.moon(planet, s.t + stepSize);
          const here = satellite.getPosition();
          satellite.setLinearVelocity(new Vec2((m.x - here.x) / stepSize, (m.y - here.y) / stepSize));
        }
        orbit?.gravity(s.t, stepSize, true, swinging);
        engine.step(stepSize, 12, 6);
        cords?.collect();
        orbit?.gravity(s.t + stepSize, stepSize, false, swinging);
        world.springs?.forEach((rig, j) => {
          const device = devices.springs.get(rig.id ?? rig);
          const travel = Math.min(device.travel, Math.max(0, -device.joint.getJointTranslation()));
          s.compression[j] = travel;
          s.springPeak = Math.max(s.springPeak, travel);
        });
        for (const item of set.subjects) {
          if (!s.done || item !== focus) item.read();
          coverFloor(item.p.x);
        }
        if (!s.done) {
          // At a fixed-clock boundary use the same tick * dt timestamp as
          // scheduled inputs, independent of this step's subdivision count.
          s.t = s.sky ? start + (i + 1) * stepSize : (tick + (i + 1) / substeps) * dt;
          if (s.sky) orbit.measure(tick + 1);
          s.onTable = top && Math.abs(s.vy) < 0.001;
          if (set.rods.length || level.duration) set.measure(stepSize);
          if (level.measureBoth && s.landings?.A && s.landings.B) s.done = true;
        }
        if (s.done) {
          if (sand.count) sand.snapshot();
          measureFlight();
          readRotors();
          return;
        }
        // Rest on the table is only terminal if nothing is on its way
        // to disturb it. A scheduled input acts at the start of its tick.
        if (!free && !set.b && s.onTable && Math.abs(s.vx) < 0.0001 && speed < 0.0001 && !sand.moving) {
          idle += stepSize;
          if (idle >= 0.7) {
            if (!(kick?.tick > tick || nextEditTick > tick)) return stop('table');
            s.waitingSince ??= tick;
          }
        } else if (idle) {
          idle = 0;
          delete s.waitingSince;
        }
      }
      if (sand.count) sand.snapshot();
      cords?.read(dt);
      readRotors();
      tick++;
      measureFlight();
      if (!s.sky && tick * dt >= checkAt) {
        if (free && approaching()) checkAt = s.t + 5;
        else stop('timeout');
      }
    }
    return s;
  }

  function grade(value, mine, ideal) {
    if (value === null) return { winner: 'npc', error: null, npcError: null };
    const cents = (x) => Math.round(x * 100 + 1e-8);
    const actual = cents(value);
    const error = Math.abs(actual - cents(mine)) / 100;
    const npcError = Math.abs(actual - cents(ideal)) / 100;
    let winner = 'tie';
    if (error === 0 && npcError === 0) winner = 'both';
    else if (error < npcError) winner = 'me';
    else if (error > npcError) winner = 'npc';
    return { winner, error, npcError };
  }

  return {
    create,
    axis,
    ideal: Mechanics.ideal,
    grade,
    fieldAt,
    airArea,
    sandFraction,
    magnetScale: Magnet.factor,
    overlaps,
    overlapsBody,
    apparatusOverlap,
    rail,
    pose,
    remapRotor,
    clearance,
    startPoint,
    canStart,
    layoutError,
    dt,
    radius,
    rubberRadius,
    cap,
    halfWidth,
    shaft,
  };
})();
