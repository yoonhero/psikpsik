// Geometry shared by sunlight, the air-pressure model and the ink streamlines.
const Occlusion = (() => {
  // Straight faces are capsules. Use the same curved rail tessellation as
  // contacts, caching the fixed vertices between samples of the moving bodies.
  const rails = new WeakMap();
  function screens(l, w, s, points) {
    const edges = [],
      balls = [];
    const edge = (x, y, X, Y, r = 0, owner, plate = false) => {
      const d = Math.hypot(X - x, Y - y);
      if (d) edges.push({ x, y, X, Y, u: (X - x) / d, v: (Y - y) / d, d, r, owner, plate });
    };
    const R = Physics.radius;
    if (!l.plan) {
      if (l.h) {
        edge(-8, l.h - R, 0, l.h - R);
        edge(0, l.h - R, 0, -R);
        edge(-8, l.h - R, -8, -R);
      }
      if (l.slope) {
        const a = Mechanics.slope(l, R);
        edge(a.x, a.y, a.end, -R);
        edge(a.x, a.y, a.x, -R);
      }
    }
    for (const o of w.lines ?? []) {
      if (o.bend) {
        let vs = rails.get(o);
        if (!vs) rails.set(o, (vs = Physics.rail(o)));
        for (let i = 1; i < vs.length; i++)
          edge(vs[i - 1].x, vs[i - 1].y, vs[i].x, vs[i].y, Physics.rubberRadius, o);
      } else {
        const p = Physics.pose(o, s);
        edge(p.x1, p.y1, p.x2, p.y2, Physics.rubberRadius, o);
      }
    }
    for (let i = 0; i < (w.springs?.length || 0); i++) {
      const o = w.springs[i],
        a = (o.angle * Math.PI) / 180;
      const u = Math.cos(a),
        v = Math.sin(a),
        d = o.length - (s?.compression?.[i] || 0);
      const W = Physics.halfWidth,
        c = Physics.cap,
        h = Physics.shaft;
      // Follow the outside of the two flat end plates and telescoping sleeve.
      function face(x, y, X, Y) {
        const plate = Math.min(x, X) >= d - c;
        edge(o.x + u * x - v * y, o.y + v * x + u * y, o.x + u * X - v * Y, o.y + v * X + u * Y, 0, o, plate);
      }
      face(0, -W, 0, W);
      face(d, -W, d, W);
      for (const sign of [-1, 1]) {
        const y = sign * W,
          z = sign * h;
        face(0, y, c, y);
        face(c, y, c, z);
        face(c, z, d - c, z);
        face(d - c, z, d - c, y);
        face(d - c, y, d, y);
      }
    }
    const pos = (id) => points.find((p) => p.id === id) ?? Assembly.node(l, id);
    for (const wheel of Rigging.wheels(l, w, s, points)) balls.push({ ...wheel, owner: wheel.hub });
    for (const j of l.links) {
      if (j.kind === 'rod') {
        const a = pos(j.a),
          b = pos(j.b);
        edge(a.x, a.y, b.x, b.y, (j.width ?? 0.12) * 0.5, j);
      } else if (j.kind === 'pulley') balls.push(Assembly.wheel(l, j));
    }
    for (const p of points) balls.push({ x: p.x, y: p.y, r: R, owner: p.id });
    const planet = s?.planet ?? Orbit.system(l, R);
    if (planet) {
      const { cx, cy } = planet;
      balls.push({ x: cx, y: cy, r: Orbit.earth });
      const m = Orbit.moon(planet, s?.t ?? 0);
      if (m) balls.push({ ...m, r: Orbit.lunar });
    }
    return { edges, balls, floor: !l.plan && !planet };
  }

  // Return the first obstacle on a streamline, in axial metres. The surface
  // normal is also used by the drawing to turn the last wisps along a wall.
  function stop(screens, r, limit, ignore, hit) {
    let end = limit;
    if (!screens) return end;
    const { x, y, u, v } = r,
      norm = u * u + v * v;
    function block(t, nx, ny) {
      if (t < 0 || t >= end) return;
      end = t;
      if (hit) {
        hit.nx = nx;
        hit.ny = ny;
      }
    }
    function cap(cx, cy, R) {
      const dx = cx - x,
        dy = cy - y;
      const c = dx * v - dy * u;
      const part = norm * R * R - c * c;
      if (part <= 0) return;
      const t = (dx * u + dy * v - Math.sqrt(part)) / norm;
      if (t >= 0 && t < end) block(t, (u * t - dx) / R, (v * t - dy) / R);
    }
    if (screens.floor && v < 0) block((-Physics.radius - y) / v, 0, 1);
    for (const b of screens.balls) if (!ignore || ignore !== b.owner) cap(b.x, b.y, b.r);
    for (const e of screens.edges) {
      if (ignore && ignore === e.owner) continue;
      const cross = e.u * v - e.v * u,
        dx = x - e.x,
        dy = y - e.y;
      if (Math.abs(cross) > 1e-9) {
        const sign = cross < 0 ? 1 : -1;
        const t = (sign * e.r - e.u * dy + e.v * dx) / cross;
        if (t >= 0 && t < end) {
          const s = (dx + t * u) * e.u + (dy + t * v) * e.v;
          if (s >= -1e-9 && s <= e.d + 1e-9) block(t, -sign * e.v, sign * e.u);
        }
      }
      if (e.r) {
        cap(e.x, e.y, e.r);
        cap(e.X, e.Y, e.r);
      }
    }
    return end;
  }
  return { screens, stop };
})();

// A round free jet in the drawing plane. b is the half-velocity width.
// The fan and its ink use identical streamlines, aperture and obstruction tests.
const Air = (() => {
  const spread = 0.115, fillSpeed = 2.5;
  const aperture = (fan) => (fan.width ?? 1.4) * 0.5;
  const width = (fan, s) => aperture(fan) + spread * s;
  function nozzle(fan) {
    const a = (fan.angle * Math.PI) / 180;
    return { x: fan.x, y: fan.y, u: Math.cos(a), v: Math.sin(a), b: aperture(fan), speed: fan.power };
  }
  function ray(f, lane) {
    const m = lane * spread;
    return { x: f.x - lane * f.b * f.v, y: f.y + lane * f.b * f.u, u: f.u - m * f.v, v: f.v + m * f.u };
  }
  function speed(f, lane, s) {
    return ((f.speed * f.b) / (f.b + spread * s)) * Math.exp(-Math.LN2 * lane * lane);
  }
  // Drag from the relative air velocity. Air density outside the *jet*
  // is zero in an ideal exam: the entrained fraction tends smoothly to zero.
  function sample(f, x, y, screens, ignore, out = {}) {
    const dx = x - f.x,
      dy = y - f.y,
      s = dx * f.u + dy * f.v;
    if (s < -1e-8 || !f.speed) return null;
    const lane = (dy * f.u - dx * f.v) / (f.b + spread * s);
    const speedHere = speed(f, lane, s);
    if (!speedHere) return null;
    const r = ray(f, lane);
    if (Occlusion.stop(screens, r, s, ignore) < s - 1e-6) return null;
    const k = speedHere / Math.hypot(r.u, r.v);
    out.vx = r.u * k;
    out.vy = r.v * k;
    out.fill = -Math.expm1((-speedHere * speedHere) / (fillSpeed * fillSpeed));
    return out;
  }
  // Upper bound throughout a disk around the current position. Ignore
  // occlusion here because a fast particle can cross the edge of a shadow.
  function maxFill(f, p, reach) {
    const x = p.x - f.x, y = p.y - f.y;
    const along = x * f.u + y * f.v;
    if (along < -reach) return 0;
    const across = Math.max(0, Math.abs(y * f.u - x * f.v) - reach);
    const lane = across / (f.b + spread * (along + reach));
    const peak = speed(f, lane, Math.max(0, along - reach));
    return -Math.expm1(-peak * peak / (fillSpeed * fillSpeed));
  }
  // At distance d, U² d² <= (U0 b0 / spread)² since the Gaussian
  // dominates 1 + spread² lane². Also 1 - exp(-x) <= x.
  // Hence fill <= tail(fan) / d², even if the shadow disappears.
  const tail = (fan) => ((fan.power * aperture(fan)) / (spread * fillSpeed)) ** 2;
  return { nozzle, width, speed, ray, sample, maxFill, tail };
})();

// In-plane section of fixed, parallel or antiparallel out-of-page dipoles.
// The finite core removes the point singularity, with F(1 m) as the dial.
const Magnet = (() => {
  const core2 = 1.35 ** 2;
  const factor = (d2) => ((1 + core2) / (d2 + core2)) ** 2.5;
  // |F| <= tail(magnet) / d⁴ outside the finite core.
  const tail = (magnet) => Math.abs(magnet.force) * (1 + core2) ** 2.5;
  // Integrate the same softened force between two positions. This gives
  // the work for a quiz without reading the simulated final velocity.
  function work(magnet, from, to) {
    const potential = (p) => {
      const d2 = (p.x - magnet.x) ** 2 + (p.y - magnet.y) ** 2;
      return -magnet.force * (1 + core2) ** 2.5 / (3 * (d2 + core2) ** 1.5);
    };
    return potential(from) - potential(to);
  }
  const grip = (force) => 0.7 + Math.abs(force) / 38;
  const strength = (distance, sign) => Math.sign(sign) * clamp(Math.round((distance - 0.7) * 38), 1, 90);
  return { factor, grip, strength, core2, tail, work };
})();
