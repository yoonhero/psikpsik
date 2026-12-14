// The drawing has its own little Earth. All lengths and speeds stay in the
// same metres and seconds as the devices on the worksheet.
const Orbit = (() => {
  const collapseTime = 9;
  const earth = 160,
    lunar = 34,
    distance = 540;
  const moonMu = 1.62 * lunar * lunar;
  const TAU = 2 * Math.PI;
  const moonPhase = 1.07;
  function moon(s, t) {
    const a = moonPhase + t * Math.sqrt(s.mu / distance ** 3);
    return { x: s.cx + distance * Math.cos(a), y: s.cy + distance * Math.sin(a) };
  }
  // Osculating Earth-only conic. The dashed prediction changes as the moving
  // Moon, air jets, impacts or the player's impulse perturb the real path.
  function conic(s, p) {
    const x = p.x - s.cx,
      y = p.y - s.cy,
      r = Math.hypot(x, y);
    const h = x * p.vy - y * p.vx;
    const u = p.vx * p.vx + p.vy * p.vy;
    const energy = 0.5 * u - s.mu / r;
    const ex = (p.vy * h) / s.mu - x / r,
      ey = (-p.vx * h) / s.mu - y / r;
    const e = Math.hypot(ex, ey),
      d = (h * h) / s.mu;
    return {
      r,
      h,
      energy,
      e,
      axis: Math.atan2(ey, ex),
      peri: d / (1 + e),
      apo: energy < 0 ? (-s.mu * (1 + e)) / (2 * energy) : Infinity,
      escape: Math.sqrt((2 * s.mu) / r),
    };
  }
  function create(level, set, state, radius, dt) {
    const solo = set.subjects.filter(
      (item) => !item.body.isStatic() && !Assembly.attached(level, item.id).length,
    );
    solo.sort((a, b) => Number(b.id === level.observe) - Number(a.id === level.observe));
    const histories = solo.map(() => []),
      mu = level.g * earth ** 2;
    let traveller;
    // An impossible burst of speed swallows the printed page. This is a
    // comic ending, deliberately separate from the gravitational model.
    function enter(tick) {
      if (state.sky?.ink) return;
      for (const [i, item] of solo.entries()) {
        const p = item.p,
          source = Assembly.node(level, item.id);
        const speed = Math.hypot(p.vx, p.vy),
          history = histories[i];
        if (speed >= 180 || speed - (history[0] ?? source.v) >= 85) {
          traveller = item;
          state.sky = { id: p.id, entered: state.t, ink: true, speed, x: p.x, y: p.y };
          return;
        }
        if (tick % 8 === 0) {
          history.push(speed);
          if (history.length > 18) history.shift();
        }
        if (state.sky || level.plan || level.moon || mu <= 0) continue;
        const high = p.y >= 22 && p.vy > 0 && p.y - source.y >= 12;
        const fast = Math.abs(p.x - source.x) >= 18 && p.y > 0.18 && speed >= 0.84 * Math.sqrt(mu / earth);
        if (!high && !fast) continue;
        traveller = item;
        item.body.setGravityScale(0);
        const cx = source.x,
          cy = -earth - radius;
        const angle = Math.atan2(p.y - cy, p.x - cx);
        state.sky = {
          id: p.id,
          entered: state.t,
          mu,
          cx,
          cy,
          angle,
          sweep: angle - Math.PI / 2,
          closest: Infinity,
          fromX: p.x,
          fromY: p.y,
        };
        state.inFlight = true;
      }
    }
    function gravity() {
      const s = state.sky;
      if (!s) return;
      const { body, m, p } = traveller;
      const dx = p.x - s.cx,
        dy = p.y - s.cy;
      const satellite = moon(s, state.t);
      const mx = p.x - satellite.x,
        my = p.y - satellite.y;
      const k = -mu / (dx * dx + dy * dy) ** 1.5,
        q = -moonMu / (mx * mx + my * my) ** 1.5;
      body.applyForceToCenter(new planck.Vec2(m * (dx * k + mx * q), m * (dy * k + my * q)), true);
    }
    function finish(result) {
      state.sky.result = result;
      state.done = true;
    }
    function absorb(tick) {
      state.t = tick * dt;
      if (state.t - state.sky.entered >= collapseTime - 1e-9) finish('ink');
    }
    function measure() {
      const s = state.sky;
      const { p } = traveller;
      const x = p.x - s.cx,
        y = p.y - s.cy,
        a = Math.atan2(y, x);
      const da = a - s.angle;
      s.sweep += da > Math.PI ? da - TAU : da < -Math.PI ? da + TAU : da;
      s.angle = a;
      const satellite = moon(s, state.t);
      const near = delta(satellite, p),
        r = Math.hypot(x, y);
      s.closest = Math.min(s.closest, near);
      if (s.landed) return finish('return');
      function touch(cx, cy, gap, limit, result) {
        p.x = cx + ((p.x - cx) * limit) / gap;
        p.y = cy + ((p.y - cy) * limit) / gap;
        finish(result);
      }
      if (near <= lunar + radius) return touch(satellite.x, satellite.y, near, lunar + radius, 'moon');
      if (r <= earth + radius) return touch(s.cx, s.cy, r, earth + radius, 'return');
      if (Math.abs(s.sweep) >= TAU && conic(s, p).energy < 0) return finish('orbit');
      if (r > distance * 1.95 && x * p.vx + y * p.vy > 0 && conic(s, p).energy > 0) return finish('escape');
      if (state.t - s.entered > 125) finish('distant');
    }
    return {
      enter,
      gravity,
      measure,
      absorb,
      get traveller() {
        return traveller;
      },
    };
  }
  return { earth, lunar, distance, moon, conic, create, collapseTime };
})();
