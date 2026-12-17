// Coarse 2-D grains. The brush is an initial condition, never a source per frame.
// SI units, like the rigid-body solver. Grain rotation is lumped into sliding friction.
const Granular = (() => {
  const radius = 0.063, diameter = 2 * radius, pitch = 0.134;
  const limit = 1200, massAtFullDensity = 0.016;
  const hash = (x, y) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) & 4095;
  const bound = (x, maximum) => Math.min(maximum, Math.max(-maximum, x));

  // Lay a triangular lattice in the brush's own frame. Rotating a straight
  // stroke rotates its whole particle pattern, including the rounded caps.
  function seed(stroke, add) {
    const { points } = stroke;
    const [x, y] = points[0], [endX, endY] = points.at(-1);
    const d = Math.hypot(endX - x, endY - y);
    const u = d ? (endX - x) / d : 1, v = d ? (endY - y) / d : 0;
    const r = (stroke.size ?? 0.96) / 2;
    if (!(r > 0)) return;
    const dy = pitch * Math.sqrt(3) / 2;
    const seen = new Set();
    let ax = 0, ay = 0;
    for (const [px, py] of points) {
      const bx = (px - x) * u + (py - y) * v, by = (py - y) * u - (px - x) * v;
      const dx = bx - ax, dh = by - ay;
      const length2 = dx * dx + dh * dh;
      // Walk long segments in short spans so even a diagonal has linear cost.
      const spans = Math.max(1, Math.ceil(Math.sqrt(length2) / (2 * r)));
      for (let k = 0; k < spans; k++) {
        const cx = ax + dx * ((k + 0.5) / spans), cy = ay + dh * ((k + 0.5) / spans);
        const w = r + Math.abs(dx) / (2 * spans), h = r + Math.abs(dh) / (2 * spans);
        for (let j = Math.ceil((cy - h) / dy); j <= (cy + h) / dy; j++) {
          const a = (j & 1) * 0.5;
          for (let i = Math.ceil((cx - w) / pitch - a); i <= (cx + w) / pitch - a; i++) {
            const X = (i + a) * pitch, Y = j * dy;
            const t = length2 ? Math.max(0, Math.min(1, ((X - ax) * dx + (Y - ay) * dh) / length2)) : 0;
            if ((X - ax - t * dx) ** 2 + (Y - ay - t * dh) ** 2 > r * r + 1e-12) continue;
            const key = i + '/' + j;
            if (seen.has(key)) continue;
            seen.add(key);
            // Break perfectly balanced columns with reproducible sub-millimetre
            // offsets. Keep them in brush coordinates, independent of orientation.
            const jitter = Math.imul(i + 47, 2654435761) ^ Math.imul(j + 83, 1597334677);
            const aX = X + ((jitter & 1023) - 512) * 0.0000018;
            const aY = Y + (((jitter >>> 10) & 1023) - 512) * 0.0000018;
            if (!stroke.erased?.[key] && !add(x + aX * u - aY * v, y + aX * v + aY * u, key)) return;
          }
        }
      }
      ax = bx;
      ay = by;
    }
  }

  // Sequential impulses with Coulomb friction. Positional correction is
  // split from velocity so a compressed pile cannot launch itself.
  function pair(a, b) {
    const dx = a.x - b.x, dy = a.y - b.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= diameter * diameter - 1e-12) return;
    const d = Math.sqrt(d2);
    const nx = d ? dx / d : 1, ny = d ? dy / d : 0;
    const share = b.mass / (a.mass + b.mass);
    const gap = (diameter - d) * 0.8;
    a.x += nx * gap * share;
    a.y += ny * gap * share;
    b.x -= nx * gap * (1 - share);
    b.y -= ny * gap * (1 - share);
    const vx = a.vx - b.vx, vy = a.vy - b.vy;
    const speed = vx * nx + vy * ny;
    if (speed >= 0) return;
    const normal = -speed * (speed < -0.5 ? 1.08 : 1);
    const tangent = bound(vx * ny - vy * nx, 0.58 * normal);
    const ux = normal * nx - tangent * ny, uy = normal * ny + tangent * nx;
    a.vx += ux * share;
    a.vy += uy * share;
    b.vx -= ux * (1 - share);
    b.vy -= uy * (1 - share);
  }

  function touch(p, dx, dy, r, obstacle, placing) {
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r - 1e-12) return;
    const d = Math.sqrt(d2);
    const nx = d ? dx / d : 0, ny = d ? dy / d : 1;
    p.x += nx * (r - d);
    p.y += ny * (r - d);
    if (placing) return;
    const body = obstacle?.body;
    const point = body && new planck.Vec2(p.x - nx * radius, p.y - ny * radius);
    const v = body && body.getLinearVelocityFromWorldPoint(point);
    const vx = p.vx - (v?.x ?? obstacle?.vx ?? 0);
    const vy = p.vy - (v?.y ?? obstacle?.vy ?? 0);
    const speed = vx * nx + vy * ny;
    if (speed >= 0) return;
    let inverse = 1 / p.mass, spin = 0;
    if (body) {
      inverse += 1 / body.getMass();
      const c = body.getWorldCenter();
      const inertia = body.getInertia();
      if (inertia) spin = ((point.x - c.x) * ny - (point.y - c.y) * nx) ** 2 / inertia;
    }
    const normal = -speed * (speed < -0.5 ? 1.12 : 1) / (inverse + spin);
    // Smooth moving bodies exchange a normal impulse. Rough fixed surfaces
    // can also support a pile through static friction.
    const tangent = body ? 0 : bound((vx * ny - vy * nx) / inverse, 0.55 * normal);
    const jx = normal * nx - tangent * ny, jy = normal * ny + tangent * nx;
    p.vx += jx / p.mass;
    p.vy += jy / p.mass;
    if (body) body.applyLinearImpulse(new planck.Vec2(-jx, -jy), point, true);
    if (obstacle?.item) {
      const ball = obstacle.item.p;
      ball.sandFx -= jx / Physics.dt;
      ball.sandFy -= jy / Physics.dt;
    }
  }

  function surfaces(p, screens, placing = false) {
    if (screens.floor && p.y < radius - Physics.radius) touch(p, 0, p.y + Physics.radius, radius);
    for (const e of screens.edges) {
      const dx = p.x - e.x, dy = p.y - e.y;
      const t = Math.max(0, Math.min(e.d, dx * e.u + dy * e.v));
      touch(p, dx - t * e.u, dy - t * e.v, radius + e.r, e, placing);
    }
    for (const b of screens.balls) touch(p, p.x - b.x, p.y - b.y, radius + b.r, b, placing);
  }

  function create(level, world, state, set, devices) {
    const grains = [], head = new Int32Array(4096), next = new Int32Array(limit);
    const points = set.subjects.map((item) => item.p);
    const slope = level.slope && Mechanics.slope(level, Physics.radius);
    const rods = new Map(set.rods.map((rod) => [rod.joint, rod.base]));
    let previous = [], fixed = [];
    function geometry() {
      const screens = Occlusion.screens(level, world, state, points);
      for (const b of screens.balls) {
        b.item = set.byId.get(b.owner);
        // The wheel is massless. Its carrier receives the normal impulse
        // at the actual contact point, including the lever arm to the hub.
        const id = b.owner?.rod;
        const body = typeof id === 'number' ? devices.lines.get(id)?.base
          : id ? rods.get(Assembly.get(level, id)) : b.item?.body;
        if (body && !body.isStatic()) b.body = body;
      }
      for (const e of screens.edges) {
        const o = e.owner;
        if (!o) continue;
        const body = e.plate
          ? devices.springs.get(o.id ?? o)?.plate
          : rods.get(o) ?? devices.lines.get(o.id ?? o)?.base;
        if (body && !body.isStatic()) e.body = body;
      }
      return screens;
    }
    function snapshot() {
      // A float32 snapshot cannot distinguish neighbours on the far side
      // of Earth. Keep compact local frames, promote distant positions.
      const type = grains.some((p) => Math.abs(p.x) > 4096 || Math.abs(p.y) > 4096)
        ? Float64Array : Float32Array;
      const xy = new type(2 * grains.length);
      for (let i = 0; i < grains.length; i++) {
        xy[2 * i] = grains[i].x;
        xy[2 * i + 1] = grains[i].y;
      }
      state.grains = xy;
    }
    function sync() {
      const strokes = world.sand ?? [];
      if (strokes.length === previous.length && previous.every((s, i) =>
        s.stroke === strokes[i] && s.size === s.stroke.size && s.strength === s.stroke.strength &&
        s.fixed === s.stroke.fixed && s.length === s.stroke.points.length &&
        s.points === s.stroke.points && s.erased === s.stroke.erased)) return;
      const old = new Map(previous.filter((s) => !s.fixed && s.strength > 0).map((s) => [s.id, s]));
      previous = strokes.map((stroke, i) => ({
        stroke, id: stroke.id ?? 'index' + i, length: stroke.points.length, size: stroke.size,
        strength: stroke.strength, fixed: stroke.fixed, points: stroke.points, erased: stroke.erased,
        key: JSON.stringify([stroke.points, stroke.size, stroke.fixed]),
      }));
      fixed = strokes.filter((o) => o.fixed);
      const live = previous.filter((s) => !s.fixed && s.strength > 0 && s.length);
      // Replaying a fan edit may clone every stroke. Keep its particles in flight.
      const keep = new Map(live.filter((s) => old.get(s.id)?.key === s.key).map((s) => [s.id, s]));
      const retained = grains.filter((p) => {
        const s = keep.get(p.id);
        if (!s || s.erased?.[p.key]) return false;
        p.mass = massAtFullDensity * s.strength;
        return true;
      });
      grains.length = 0;
      grains.push(...retained);
      const screens = geometry();
      const planet = state.planet;
      const moon = planet && Orbit.moon(planet, state.t);
      state.sandFull = false;
      for (const s of live.sort((a, b) => b.strength - a.strength)) {
        if (keep.has(s.id)) continue;
        seed(s.stroke, (x, y, key) => {
          if (grains.length >= limit) {
            state.sandFull = true;
            return false;
          }
          if (screens.floor && y < -Physics.radius) return true;
          if (planet && Math.hypot(x - planet.cx, y - planet.cy) < Orbit.earth) return true;
          if (moon && Math.hypot(x - moon.x, y - moon.y) < Orbit.lunar) return true;
          if (y >= -Physics.radius) {
            if (level.h && x > -8 && x < 0 && y < level.h - Physics.radius) return true;
            if (slope && x > slope.x && x < slope.end && slope.above({ x, y }) < 0) return true;
          }
          const p = { id: s.id, key, x, y, vx: 0, vy: 0, mass: massAtFullDensity * s.strength };
          surfaces(p, screens, true);
          if (grains.some((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < diameter ** 2)) return true;
          grains.push(p);
          return true;
        });
      }
      state.grainBrushes = live.map((s) => s.id);
      state.grainIds = grains.map((p) => p.id);
      state.grainKeys = grains.map((p) => p.key);
      state.grainMass = Float32Array.from(grains, (p) => p.mass);
      snapshot();
    }

    const nearby = new Int32Array(limit);
    const pairs = [];
    function contacts(screens) {
      let end = 0;
      head.fill(-1);
      for (let i = 0; i < grains.length; i++) {
        const p = grains[i];
        const x = Math.floor(p.x / diameter), y = Math.floor(p.y / diameter);
        // Contact ordering must not depend on which grid cells a rotated
        // drawing happens to occupy. Sort the few neighbours by particle ID.
        let count = 0;
        for (let j = y - 1; j <= y + 1; j++)
          for (let k = x - 1; k <= x + 1; k++)
            for (let n = head[hash(k, j)]; n >= 0; n = next[n]) {
              const q = grains[n];
              if ((p.x - q.x) ** 2 + (p.y - q.y) ** 2 >= diameter ** 2) continue;
              let at = count;
              while (at && nearby[at - 1] > n) at--;
              if (at && nearby[at - 1] === n) continue;
              for (let m = count; m > at; m--) nearby[m] = nearby[m - 1];
              nearby[at] = n;
              count++;
            }
        for (let j = 0; j < count; j++) {
          pairs[end++] = i;
          pairs[end++] = nearby[j];
        }
        const h = hash(x, y);
        next[i] = head[h];
        head[h] = i;
      }
      // Do not move particles while the broad phase is still using the grid.
      for (let j = 0; j < end; j += 2) pair(grains[pairs[j]], grains[pairs[j + 1]]);
      for (const p of grains) surfaces(p, screens);
    }

    const air = {}, gravity = {};
    function advance(dt, nozzles) {
      const screens = geometry();
      const satellite = state.planet && Orbit.moon(state.planet, state.t);
      for (const p of grains) {
        if (state.planet) {
          Orbit.acceleration(state.planet, satellite, p, gravity);
          p.vx += gravity.x * dt;
          p.vy += gravity.y * dt;
        } else if (!level.plan) p.vy -= level.g * dt;
        for (const fan of nozzles) {
          if (!Air.sample(fan, p.x, p.y, screens, null, air)) continue;
          const dx = air.vx - p.vx, dy = air.vy - p.vy;
          const k = 0.0012 * air.fill * Math.hypot(dx, dy) * dt / p.mass;
          p.vx += dx * k / (1 + k);
          p.vy += dy * k / (1 + k);
          if (k > 1e-6) state.windUsed = true;
        }
        p.x += dt * p.vx;
        p.y += dt * p.vy;
      }
      for (let i = 0; i < 3; i++) contacts(screens);
      for (const item of set.subjects) {
        if (item.p.sandFx || item.p.sandFy) state.sandUsed = true;
        item.read();
      }
    }
    let moving = false;
    function subdivisions(dt) {
      let peak = 0;
      for (const p of grains) peak = Math.max(peak, p.vx ** 2 + p.vy ** 2);
      moving = peak > 0.0001;
      const travel = dt * Math.sqrt(peak);
      for (const p of points) {
        const v2 = p.vx ** 2 + p.vy ** 2;
        if (v2 <= peak) continue;
        // Only a ball that can actually reach a grain in this tick needs
        // to impose its (potentially orbital) speed on the grain solver.
        const reach = Physics.radius + radius + 0.01 + travel + dt * Math.sqrt(v2);
        if (grains.some((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < reach ** 2)) peak = v2;
      }
      return Math.max(level.plan || !level.g ? 1 : 2, Math.ceil(Math.sqrt(peak) * dt / (radius * 0.7)));
    }
    return {
      sync, advance, snapshot, subdivisions,
      get moving() { return !!grains.length && moving; },
      get fixed() { return fixed; },
      get count() { return grains.length; },
    };
  }
  return { create, radius, limit };
})();
