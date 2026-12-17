// The laboratory uses metres and seconds. A spherical experiment has one
// centre and one force law for the whole run, including the launch pad.
const Orbit = (() => {
  // Mean radii and mean centre separation (m), geocentric and selenocentric
  // gravitational parameters (m³/s²). The drawing scale never enters these.
  const earth = 6_371_000, lunar = 1_737_400, distance = 384_400_000;
  const earthMu = 3.986004418e14, moonMu = 4.902800118e12;
  const earthG = earthMu / earth ** 2, lunarG = moonMu / lunar ** 2;
  const maxSpeed = 20_000, maxCoordinate = 1_000_000_000;
  const observation = 30 * 86400;
  const TAU = 2 * Math.PI;
  const moonPhase = 0.75; // Initial angle in the plane of the lunar transfer example.

  // atan2 wraps at the negative x axis. A launch can cross that seam
  // before the camera pulls back as well as during the recorded orbit.
  function angularStep(from, to) {
    const d = to - from;
    return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d;
  }

  function system(l, radius) {
    if (!l.free || !l.balls || l.flat !== false || l.plan || l.moon || !(l.g > 0)) return null;
    // The first launch point defines the tangent to the ground. Watching
    // another ball must not move Earth or change the other trajectories.
    return {
      cx: l.earthX ?? l.balls[0]?.x ?? 0,
      cy: -earth - radius,
      mu: earthMu,
      satelliteMu: l.withMoon ? moonMu : 0,
    };
  }

  // The local y axis is measured from a ball resting at the north pole.
  // On the upper hemisphere the support height depends on x.
  function surface(s, x, clearance = 0) {
    const r = earth + clearance, dx = x - s.cx;
    if (Math.abs(dx) > r) return -Infinity;
    // Rationalise the sagitta so a few metres do not lose precision
    // against a radius of thousands of kilometres.
    return s.cy + r - dx * dx / (r + Math.sqrt(Math.max(0, r * r - dx * dx)));
  }

  // Keep a dragged object outside the disk on its own side of the equator.
  // Beyond the limb both vertical directions are unrestricted.
  function outsideY(s, x, y, clearance = 0, snap = 0) {
    const top = surface(s, x, clearance);
    if (y >= s.cy) return y < top + snap ? top : y;
    const bottom = 2 * s.cy - top;
    return y > bottom - snap ? bottom : y;
  }

  function moon(s, t) {
    if (!s.satelliteMu) return null;
    const omega = Math.sqrt((s.mu + s.satelliteMu) / distance ** 3);
    const a = moonPhase + t * omega;
    const x = distance * Math.cos(a), y = distance * Math.sin(a);
    return { x: s.cx + x, y: s.cy + y, vx: -omega * y, vy: omega * x };
  }

  // Restricted three-body problem in a translating, non-rotating Earth frame.
  // Subtract the acceleration of Earth toward the Moon (the indirect term).
  // Inside solid surfaces clamp the inverse square before resolving contact.
  function acceleration(s, satellite, p, out = {}, exterior = false) {
    const x = p.x - s.cx, y = p.y - s.cy;
    const k = -s.mu / Math.max(exterior ? 1 : earth ** 2, x * x + y * y) ** 1.5;
    out.x = k * x;
    out.y = k * y;
    if (satellite) {
      const dx = p.x - satellite.x, dy = p.y - satellite.y;
      const q = -s.satelliteMu / Math.max(exterior ? 1 : lunar ** 2, dx * dx + dy * dy) ** 1.5;
      const indirect = s.satelliteMu / distance ** 3;
      out.x += q * dx - indirect * (satellite.x - s.cx);
      out.y += q * dy - indirect * (satellite.y - s.cy);
    }
    return out;
  }

  function speeds(mu, r) {
    return { circular: Math.sqrt(mu / r), escape: Math.sqrt(2 * mu / r) };
  }

  // An instantaneous two-body prediction, not an invariant with a moving Moon.
  function conic(s, p) {
    const x = p.x - s.cx, y = p.y - s.cy, r = Math.hypot(x, y);
    const h = x * p.vy - y * p.vx;
    const speed2 = p.vx ** 2 + p.vy ** 2;
    const energy = 0.5 * speed2 - s.mu / r;
    const ex = (p.vy * h) / s.mu - x / r;
    const ey = (-p.vx * h) / s.mu - y / r;
    const e = Math.hypot(ex, ey);
    return {
      r, h, energy, e,
      axis: Math.atan2(ey, ex),
      peri: h * h / (s.mu * (1 + e)),
      apo: energy < 0 ? (-s.mu * (1 + e)) / (2 * energy) : Infinity,
      ...speeds(s.mu, r),
    };
  }

  // Two-body escape includes the parabolic limit. For a Moon or device
  // forces, bound all future inward acceleration in the barycentric frame
  // by putting each source at its closest possible distance.
  function escaping(s, p, satellite, fields, mass) {
    const x = p.x - s.cx, y = p.y - s.cy;
    if (!s.satelliteMu && !fields) {
      const { energy, r } = conic(s, p);
      return x * p.vx + y * p.vy > 0 && energy >= -1e-10 * s.mu / r;
    }
    if (s.satelliteMu && !satellite) return false;
    const f = s.satelliteMu / (s.mu + s.satelliteMu);
    const ref = satellite ?? { x: s.cx, y: s.cy, vx: 0, vy: 0 };
    const rx = x - f * (ref.x - s.cx), ry = y - f * (ref.y - s.cy);
    const vx = p.vx - f * ref.vx, vy = p.vy - f * ref.vy;
    const r = Math.hypot(rx, ry);
    if (f && r <= distance) return false;
    const radial = (rx * vx + ry * vy) / r;
    if (!(radial > 0)) return false;
    let bound = s.mu / (r - f * distance);
    if (f) bound += s.satelliteMu / (r - (1 - f) * distance);
    if (fields) {
      // If W = integral |a| dr, radial speed stays >= sqrt(u²-2W).
      // While W < u²/2, total impulse per mass is <= integral dW/sqrt(u²-2W)
      // <= u. This also bounds future speed relative to an Earth-fixed jet.
      const speed = Math.hypot(vx, vy) + radial + f * Math.hypot(ref.vx, ref.vy);
      const gap = (o) => r - f * distance - Math.hypot(o.x - s.cx, o.y - s.cy);
      for (const fan of fields.fans ?? []) {
        if (!fan.power) continue;
        const d = gap(fan);
        if (d <= 0) return false;
        bound += Physics.airArea * Air.tail(fan) * (speed + Math.abs(fan.power)) ** 2 / (mass * d);
      }
      for (const magnet of fields.magnets ?? []) {
        if (!magnet.force) continue;
        const d = gap(magnet);
        if (d <= 0) return false;
        bound += Magnet.tail(magnet) / (3 * mass * d ** 3);
      }
    }
    return 0.5 * radial ** 2 > bound;
  }

  // On the surface a tangential launch needs no normal impulse at or
  // above circular speed. Test the full-step velocity, before the half kick.
  function clearsSurface(s, p) {
    const x = p.x - s.cx, y = p.y - s.cy, r = Math.hypot(x, y);
    const h = x * p.vy - y * p.vx;
    return x * p.vx + y * p.vy >= -1e-6 * r && h * h >= s.mu * r * (1 - 1e-10);
  }

  function create(l, set, state, radius, world) {
    const field = state.planet;
    const free = set.subjects.filter((o) => {
      const b = Assembly.node(l, o.id);
      return !o.body.isStatic() && !b.mount && b.guide == null && !b.driveForce?.force && !(b.charge && l.induction)
        && !Assembly.attached(l, o.id).length && !l.wheels?.some((w) => w.hub === o.id);
    });
    const constrained = set.subjects.filter((o) => !o.body.isStatic() && !free.includes(o));
    const a = {};
    // Gauss quadrature over the uniform rectangular mass distribution.
    // Even an unpinned bar feels a torque in a gravity gradient.
    const nodes = [[-Math.sqrt(0.6), 5 / 18], [0, 4 / 9], [Math.sqrt(0.6), 5 / 18]];
    const depth = Physics.rubberRadius / Math.sqrt(3);
    let traveller;
    // Only the camera and the end-of-flight observations start here. Neither
    // gravity nor velocity changes when the flight leaves the local drawing.
    function enter(tick) {
      if (traveller) return;
      for (const item of free) {
        const p = item.p, source = Assembly.node(l, p.id);
        const x = p.x - field.cx, y = p.y - field.cy;
        const altitude = Math.hypot(x, y) - earth - radius;
        if (l.h && p.x >= -8 && p.x <= 0 && Math.abs(p.y - l.h) < 1e-5) continue;
        // Keep ordinary throws on the metre grid. Long flights can switch
        // to the chart after leaving the immediate launch apparatus.
        if (altitude < 100_000 && (Math.hypot(p.vx, p.vy) < 1000 ||
          delta(p, source) < 40 || (altitude < 0.1 && !clearsSurface(field, p)))) continue;
        traveller = item;
        const angle = Math.atan2(y, x);
        const initial = Math.atan2(source.y - field.cy, source.x - field.cx);
        state.sky = {
          ...field, id: p.id, entered: state.t, firstTick: tick, angle,
          sweep: angularStep(initial, angle), closest: Infinity,
        };
        state.inFlight = true;
        break;
      }
    }

    // Kick-drift-kick for free bodies. Rigid assemblies instead need their
    // distributed loads in the constraint solver, before each drift.
    function gravity(time, step, before, rods) {
      const m = moon(field, time);
      for (const item of free) {
        const p = item.center();
        acceleration(field, m, p, a);
        const k = item.m * step * 0.5;
        item.body.applyLinearImpulse(new planck.Vec2(a.x * k, a.y * k), p, true);
      }
      if (!before) return;
      for (const item of constrained) {
        const p = item.center();
        acceleration(field, m, p, a);
        item.body.applyForce(new planck.Vec2(a.x * item.m, a.y * item.m), p, true);
      }
      for (const { base, half, mass } of rods) {
        for (const [u, w] of nodes) {
          for (const y of [-depth, depth]) {
            const p = base.getWorldPoint(new planck.Vec2(u * half, y));
            acceleration(field, m, p, a);
            const k = 0.5 * mass * w;
            base.applyForce(new planck.Vec2(a.x * k, a.y * k), p, true);
          }
        }
      }
    }

    // This same event test brackets the end of a long free-flight step.
    function event(p, t) {
      const s = state.sky;
      const x = p.x - s.cx, y = p.y - s.cy, r = Math.hypot(x, y);
      const satellite = moon(s, t);
      if (satellite && delta(satellite, p) <= lunar + radius) return 'moon';
      if (r <= earth + radius && (r < earth + radius - 0.0001 || x * p.vx + y * p.vy < -1e-6 * r))
        return 'return';
      if (Math.abs(s.sweep + angularStep(s.angle, Math.atan2(y, x))) >= TAU &&
        conic(s, p).energy < 0) return 'orbit';
      return null;
    }

    function measure(tick) {
      const s = state.sky, p = traveller.p;
      const result = event(p, state.t);
      const x = p.x - s.cx, y = p.y - s.cy;
      const angle = Math.atan2(y, x);
      s.sweep += angularStep(s.angle, angle);
      s.angle = angle;
      const satellite = moon(s, state.t);
      const near = satellite ? delta(satellite, p) : Infinity;
      const r = Math.hypot(x, y);
      s.closest = Math.min(s.closest, near);
      s.outbound = false;
      function finish(result) {
        s.result = result;
        state.done = true;
      }
      if (s.landed) return finish('return');
      function touch(center, gap, limit, result) {
        p.x = center.x + (p.x - center.x) * limit / gap;
        p.y = center.y + (p.y - center.y) * limit / gap;
        finish(result);
      }
      if (result === 'moon') return touch(satellite, near, lunar + radius, 'moon');
      if (result === 'return') return touch({ x: s.cx, y: s.cy }, r, earth + radius, 'return');
      if (result) return finish(result);
      // Limit both physical time and recorded frames. A mechanism that
      // needs continuous contact solving cannot skip ahead by hours.
      const timeout = state.t - s.entered >= observation || tick - s.firstTick >= 60_000;
      const edge = satellite ? distance * 1.2 : earth * 6;
      if (r > earth * 5) {
        s.outbound = escaping(s, p, satellite, s.hasField ? world : null, traveller.m) &&
          Coast.clear(s, r, l, world, set);
        if (r > edge && s.outbound) return finish('escape');
      }
      if (timeout) finish('distant');
    }
    return { enter, gravity, event, measure, free, constrained, get traveller() { return traveller; } };
  }
  return {
    earth, lunar, distance, earthMu, moonMu, earthG, lunarG, maxSpeed, maxCoordinate, observation,
    system, surface, outsideY, moon, acceleration, speeds, conic, escaping, clearsSurface, create,
  };
})();
