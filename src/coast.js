// Long free flights use physical seconds, with the same force law as the
// contact solver. Never advance a constrained mechanism with an orbital step.
const Coast = (() => {
  // Explicit Runge-Kutta integration in the translating Earth frame.
  // Sample the moving Moon at the physical time of each stage.
  function advance(s, p, t, h, load, carry) {
    function slope(q, time) {
      const a = Orbit.acceleration(s, Orbit.moon(s, time), q, {}, true);
      if (load) load.apply(q, time, a, !!carry);
      return { x: q.vx, y: q.vy, vx: a.x, vy: a.y };
    }
    const move = (f, step) => ({
      x: p.x + f.x * step, y: p.y + f.y * step,
      vx: p.vx + f.vx * step, vy: p.vy + f.vy * step,
    });
    const a = slope(p, t);
    const b = slope(move(a, h / 2), t + h / 2);
    const c = slope(move(b, h / 2), t + h / 2);
    const d = slope(move(c, h), t + h);
    // Sum millimetre displacements at planetary coordinates without
    // accumulating a rounding error on every visit to a narrow jet.
    function value(k) {
      const change = (a[k] + 2 * b[k] + 2 * c[k] + d[k]) * h / 6;
      if (!carry) return p[k] + change;
      const addition = change - carry[k], next = p[k] + addition;
      carry[k] = (next - p[k]) - addition;
      return next;
    }
    return { x: value('x'), y: value('y'), vx: value('vx'), vy: value('vy') };
  }

  // Bound both the free-fall time fraction and the distance travelled as
  // seen from each attracting body. Refine again near the lunar surface.
  function interval(mu, r, v) {
    return 0.0012 * r / Math.max(v, Math.sqrt(mu / r));
  }

  // A conservative approach time protects contacts with other bodies, even
  // for a projectile crossing many kilometres in a single recorded frame.
  // 26 m/s² exceeds the sum of the accelerations of two exterior particles.
  function approach(gap, speed, acceleration = 26) {
    return gap <= 0 ? 0 : gap / (speed + Math.sqrt(speed * speed + acceleration * gap));
  }

  // A stationary nozzle or magnet still acts during a long flight. Resolve
  // the spatial profile and bound the change in velocity from drag. Both
  // devices have a finite width even at the centre.
  function fields(item, state, level, world, set, nozzles) {
    const { p, m } = item, v = Math.hypot(p.vx, p.vy);
    let reach = Infinity;
    for (const f of nozzles) reach = Math.min(reach, 0.005 * Math.max(f.b, delta(f, p)));
    for (const o of world.magnets ?? []) if (o.force)
      reach = Math.min(reach, 0.025 * Math.max(Math.sqrt(Magnet.core2), delta(o, p)));
    // The gravitational step cap allows less than 13 m/s of free fall.
    // Leave room for that and for up to 2% of the speed scale from fields.
    let force = 0;
    for (const f of nozzles)
      force += Physics.airArea * Air.maxFill(f, p, reach) * (2 * v + 32 + Math.abs(f.speed)) ** 2;
    for (const o of world.magnets ?? []) {
      if (!o.force) continue;
      const d = delta(o, p);
      force += Math.abs(o.force) * (d + reach) * Magnet.factor(Math.max(0, d - reach) ** 2);
    }
    const acceleration = force / m;
    const seconds = Math.min(approach(2 * reach, v, 13 + acceleration), 0.02 * (v + 32) / acceleration);
    const fixed = nozzles.length ? set.subjects.filter((o) => o !== item).map((o) => o.p) : [];
    const output = {};
    function apply(q, t, a, record) {
      const scene = nozzles.length ? Occlusion.screens(level, world, { planet: state.planet, t }, fixed) : null;
      // Fixed sand is separately protected by the geometric step limit.
      const f = Physics.fieldAt(world, q, output, scene, nozzles, []);
      a.x += f.fx / m;
      a.y += f.fy / m;
      if (record && f.wind) state.windUsed = true;
      if (record && f.magnet) state.magnetUsed = true;
    }
    return { apply, seconds, acceleration };
  }

  // Use the same outer bounds for step control and for confirming escape.
  // A board placed outside the usual observation radius may still catch a ball.
  function obstacles(level, world, box) {
    if (level.h) box(-8, 0, -Physics.radius, level.h - Physics.radius);
    for (const w of Rigging.wheels(level, world)) box(w.x, w.x, w.y, w.y, w.r);
    if (level.slope) {
      const ramp = Mechanics.slope(level, Physics.radius);
      box(ramp.x, ramp.end, -Physics.radius, ramp.y);
    }
    for (const o of world.lines ?? []) {
      if (o.kind === 'rod' && o.pivot != null) {
        const dx = o.x2 - o.x1, dy = o.y2 - o.y1;
        const x = o.x1 + o.pivot * dx, y = o.y1 + o.pivot * dy;
        const sweep = Math.max(o.pivot, 1 - o.pivot) * Math.hypot(dx, dy);
        box(x, x, y, y, sweep + Physics.rubberRadius);
        continue;
      }
      const padding = Physics.rubberRadius + (o.bend ? Math.hypot(o.x1 - o.x2, o.y1 - o.y2) / 2 : 0);
      box(Math.min(o.x1, o.x2), Math.max(o.x1, o.x2), Math.min(o.y1, o.y2), Math.max(o.y1, o.y2), padding);
    }
    for (const o of world.springs ?? [])
      box(o.x, o.x, o.y, o.y, o.length + Physics.halfWidth);
    for (const o of world.sand ?? []) {
      if (!o.fixed || !o.strength) continue;
      for (const [i, [x, y]] of o.points.entries()) {
        const [u, v] = o.points[i + 1] ?? [x, y];
        box(Math.min(x, u), Math.max(x, u), Math.min(y, v), Math.max(y, v), (o.size ?? 0.96) / 2);
      }
    }
  }

  // A positive two-body energy does not rule out another collision. For an
  // outward Kepler arc the radial energy u²/2 - μ/r can only increase
  // (its time derivative is u h²/r³). At a first possible approach within
  // one diameter D, the inner ball can gain at most μD/[r(r-D)] in specific
  // kinetic energy from the difference in radii. This bound decreases as
  // the outer ball recedes. Compare with the inner ball's *total* energy.
  function staysAhead(mu, outer, innerRadius, innerEnergy) {
    const d = 2 * Physics.radius, r = outer.r;
    return r > innerRadius + d &&
      0.5 * outer.radial ** 2 - mu / r > innerEnergy + mu * d / (r * (r - d));
  }

  // Two escaping balls can be at the same radius on disjoint arcs. For an
  // unbound orbit the remaining angular sweep is at most 2 atan(|vθ|/u),
  // with equality on a parabola. Allow for their finite radii.
  function separate(mu, a, b) {
    const gap = Math.abs(Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y));
    const contact = 2 * Math.asin(Physics.radius / Math.min(a.r, b.r));
    return gap > a.turn + b.turn + contact ||
      staysAhead(mu, a, b.r, b.energy) || staysAhead(mu, b, a.r, a.energy);
  }

  function clear(s, r, level, world, set) {
    // Freely moving boards and grains can leave their drawn footprints.
    if (world.lines?.some((o) => o.kind === 'rod' && (o.pivot == null || o.parent != null)) ||
        level.wheels?.some((w) => w.hub) ||
        world.sand?.some((o) => !o.fixed && o.strength)) return false;
    let outer = Orbit.earth;
    obstacles(level, world, (x0, x1, y0, y1, padding = 0) => {
      const x = Math.max(Math.abs(x0 - s.cx), Math.abs(x1 - s.cx));
      const y = Math.max(Math.abs(y0 - s.cy), Math.abs(y1 - s.cy));
      outer = Math.max(outer, Math.hypot(x, y) + padding);
    });
    const moving = [];
    for (const item of set.subjects) {
      if (item.body.isStatic())
        outer = Math.max(outer, Math.hypot(item.p.x - s.cx, item.p.y - s.cy) + Physics.radius);
      else moving.push(item);
    }
    outer += Physics.radius;
    // With a Moon the certified increasing radius is barycentric. Allow
    // for Earth's full displacement between now and a future encounter.
    const wobble = Orbit.distance * s.satelliteMu / (s.mu + s.satelliteMu);
    if (r <= outer + 2 * wobble) return false;
    if (moving.length === 1) return true;
    // A coupled mechanism, external work or a moving Moon invalidates the
    // energy bound below. Keep observing when separation cannot be proved.
    if (s.satelliteMu || s.hasField || level.links.length || world.springs?.length ||
        world.lines?.some((o) => o.kind === 'rod'))
      return false;
    const escaping = [];
    let available = 0, lightest = Infinity, farthest = 0;
    const floor = s.mu / Orbit.earth;
    for (const { id, p, m } of moving) {
      const x = p.x - s.cx, y = p.y - s.cy;
      const { energy, r, h } = Orbit.conic(s, p);
      const radial = (x * p.vx + y * p.vy) / r;
      if (id === s.id || (r > outer && energy >= 0 && radial > 0)) {
        const arc = { x, y, r, radial, energy, turn: 2 * Math.atan2(Math.abs(h), r * radial) };
        if (!escaping.every((other) => separate(s.mu, arc, other))) return false;
        escaping.push(arc);
      } else {
        // Even if all the other balls transfer their available energy to
        // the lightest, can it catch an escaping one? Static supports and
        // dissipative contacts cannot add mechanical energy.
        available += m * Math.max(0, energy + floor);
        lightest = Math.min(lightest, m);
        farthest = Math.max(farthest, r);
      }
    }
    return !farthest || escaping.every((arc) =>
      staysAhead(s.mu, arc, farthest, available / lightest - floor));
  }

  function stepSize(state, level, world, set, moving, load) {
    const s = state.sky, m = Orbit.moon(s, state.t);
    const age = state.t - s.entered;
    let h = Math.min(Orbit.observation - age, Physics.dt + age * 0.025);
    const limit = (gap, speed) => approach(gap, speed, 26 + (load?.acceleration ?? 0));
    for (const item of moving) {
      const p = item.p;
      const v = Math.hypot(p.vx, p.vy), r = Math.hypot(p.x - s.cx, p.y - s.cy);
      h = Math.min(h, interval(s.mu, r, v));
      if (item.id !== s.id)
        h = Math.min(h, limit(r - Orbit.earth - Physics.radius, v));
      if (m) {
        const d = delta(p, m), u = Math.hypot(p.vx - m.vx, p.vy - m.vy);
        h = Math.min(h, interval(s.satelliteMu, d, u));
        if (item.id !== s.id)
          h = Math.min(h, limit(d - Orbit.lunar - Physics.radius, u));
      }
      for (const other of set.subjects) {
        if (other === item) continue;
        const q = other.p;
        h = Math.min(h, limit(delta(p, q) - 2 * Physics.radius, Math.hypot(p.vx - q.vx, p.vy - q.vy)));
      }
      function box(x0, x1, y0, y1, padding = 0) {
        const gap = Math.hypot(Math.max(x0 - p.x, p.x - x1, 0), Math.max(y0 - p.y, p.y - y1, 0));
        h = Math.min(h, limit(gap - Physics.radius - padding, v));
      }
      obstacles(level, world, box);
    }
    return h;
  }

  function bisect(h, crossed) {
    let low = 0, high = h;
    for (let i = 0; i < 44; i++) {
      const t = (low + high) / 2;
      if (crossed(t)) high = t;
      else low = t;
    }
    return high;
  }

  function endTime(orbit, state, h, load) {
    const s = state.sky, p = orbit.traveller.p, t = state.t;
    const position = (u) => advance(s, p, t, u, load);
    const crossed = (u) => orbit.event(position(u), t + u);
    if (crossed(h)) return bisect(h, crossed);
    // A glancing trajectory can cross the surface twice within one step.
    // In that case bracket the minimum distance before the incoming root.
    for (const moon of s.satelliteMu ? [false, true] : [false]) {
      const centre = (u) => moon ? Orbit.moon(s, t + u) : { x: s.cx, y: s.cy, vx: 0, vy: 0 };
      const radius = (moon ? Orbit.lunar : Orbit.earth) + Physics.radius;
      const m = centre(0);
      if (delta(p, m) - radius > (15 + (load?.acceleration ?? 0)) * h * h) continue;
      function radial(q, c) {
        return (q.x - c.x) * (q.vx - c.vx) + (q.y - c.y) * (q.vy - c.vy);
      }
      if (radial(p, m) >= -1e-6 * radius || radial(position(h), centre(h)) <= 0) continue;
      const closest = bisect(h, (u) => radial(position(u), centre(u)) >= 0);
      if (crossed(closest)) return bisect(closest, crossed);
    }
    return h;
  }

  function step(orbit, state, level, world, set, devices, nozzles) {
    if (set.excitation || level.links.length || level.gears?.length || level.wheels?.some((w) => w.hub) ||
        level.balls.some((b) => b.guide != null) || world.lines?.some((o) => o.kind === 'rod') ||
        world.sand?.some((o) => !o.fixed && o.strength)) return false;
    for (const { joint } of devices.springs.values())
      if (joint.getJointSpeed() || joint.getJointTranslation()) return false;
    // Another loose ball could start moving in a wind shadow or under
    // magnetic force. Keep their coupled motion on the contact clock.
    const active = state.sky.hasField;
    if (active && orbit.free.length > 1) return false;
    const moving = orbit.free.filter(({ p }) => {
      if (p.id === state.sky.id || state.sky.satelliteMu) return true;
      // The support balances gravity on a resting mass. Ignore only the
      // final half-kick into the surface, never a tangential slide or rebound.
      // The stationary mass still participates in every collision bound.
      const x = p.x - state.sky.cx, y = p.y - state.sky.cy;
      const r = Math.hypot(x, y);
      if (Math.abs(r - Orbit.earth - Physics.radius) < 0.00001) {
        const normal = (x * p.vx + y * p.vy) / r;
        const tangent = (x * p.vy - y * p.vx) / r;
        return Math.abs(tangent) > 1e-10 || normal > 0 || normal < -0.002;
      }
      // On a flat table gravity is normal only at the reference meridian.
      const onDesk = level.h && Math.abs(p.y - level.h) < 0.00001 && p.x >= -8 && p.x <= 0;
      return !onDesk || x !== 0 || p.vx !== 0 || p.vy > 0 || p.vy < -0.002;
    });
    // A thin jet can change the speed substantially in less than one
    // recording tick. Keep the RK stages inside that profile. Recheck the
    // distance to hardware after every substep before advancing again.
    const start = state.t;
    const carry = active ? { x: 0, y: 0, vx: 0, vy: 0 } : null;
    do {
      const load = active ? fields(orbit.traveller, state, level, world, set, nozzles) : null;
      const safe = stepSize(state, level, world, set, moving, load);
      const proposed = load ? Math.min(safe, load.seconds) : safe;
      if (!(safe > Physics.dt && state.t + proposed > state.t)) {
        if (state.t === start) return false;
        break;
      }
      const h = endTime(orbit, state, proposed, load);
      for (const item of moving) {
        const q = advance(state.sky, item.p, state.t, h, load, carry);
        Object.assign(item.p, q);
      }
      state.t += h;
      if (h < proposed) break;
    } while (state.t - start < Physics.dt);
    for (const { body, p } of moving) {
      body.setPosition(new planck.Vec2(p.x, p.y));
      body.setLinearVelocity(new planck.Vec2(p.vx, p.vy));
    }
    state.onTable = false;
    return true;
  }
  return { step, clear };
})();
