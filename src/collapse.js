// Spherical GR experiments. All masses are in kg, lengths in m, times in s.
// A compactness comparison alone never creates a horizon on the Newtonian
// worksheet. The two solutions below specify an entire future spacetime.
const Collapse = (() => {
  const G = 6.67430e-11, c = 299_792_458;
  const solarMass = 1.3271244e20 / G; // nominal solar GM (IAU 2015 B3)
  const perKg = 2 * G / c ** 2;
  function positive(x) {
    if (!Number.isFinite(x) || x <= 0) throw new RangeError('Expected a positive finite quantity');
    return x;
  }
  function scale(mass, radius) {
    const rs = positive(positive(mass) * perKg);
    const criticalMass = positive(positive(radius) / perKg);
    positive(radius / rs); // also used to rescale close-up views
    return { mass, radius, rs, criticalMass, compactness: positive(rs / radius) };
  }

  // Static interior Schwarzschild solution. The density of energy ε is
  // uniform, x = r/R. At R <= 9rs/8 no finite, nonnegative pressure
  // profile exists in this family. That is NOT proof of a black hole.
  function equilibrium(mass, radius) {
    const source = scale(mass, radius);
    const gap = radius - (9 / 8) * source.rs;
    if (gap <= 0) return { ...source, pressureRatio: null };
    const k = source.compactness, a = Math.sqrt(1 - k);
    function pressureRatio(x) {
      if (!(x >= 0 && x <= 1) || !Number.isFinite(x)) throw new RangeError('Outside the star');
      const b = Math.sqrt(1 - k * x ** 2);
      // p/ε = (b-a)/(3a-b), rationalised at low compactness and at the limit.
      return (k * (1 - x) * (1 + x) / (b + a)) * ((3 * a + b) / (8 * gap / radius + k * x ** 2));
    }
    return { ...source, pressureRatio };
  }

  // Invariant mass of two free particles from their four-momenta. A shared
  // boost contributes no internal energy. Use a difference of velocities
  // to keep the tiny kinetic term resolvable even at lab speeds.
  function pair(a, b) {
    const proper = (p) => {
      const beta = Math.hypot(p.vx, p.vy) / c;
      return Math.sqrt(positive((1 - beta) * (1 + beta)));
    };
    const u = proper(a), v = proper(b);
    const dv2 = ((a.vx - b.vx) / c) ** 2 + ((a.vy - b.vy) / c) ** 2;
    const rest = positive(a.m) + positive(b.m);
    const excess2 = a.m * b.m * (dv2 + (u - v) ** 2) / (u * v);
    const mass = positive(Math.sqrt(rest ** 2 + excess2));
    return { mass, kinetic: excess2 / (mass + rest) * c ** 2 };
  }

  // Use the proper time of comoving dust, or ingoing Kerr-Schild time for
  // a null shell. In both conventions t = 0 when the outside reaches rs.
  // Stop at half rs, well before the singularity. The event horizon is a
  // different surface from the outermost marginally trapped sphere (MOTS).
  function history(source, start, birth, end, seed, sample) {
    if (!(Number.isFinite(start) && start < 0)) throw new RangeError('Initial radius must exceed rs');
    positive(end);
    function at(t) {
      if (!Number.isFinite(t) || t < start || t > end) throw new RangeError('Time outside the model');
      const { radius, horizon } = sample(t);
      const marginal = t < 0 ? seed : source.rs;
      const phase = t > 0 ? 'inside' : t === 0 ? 'crossing' : seed ? 'growth'
        : t === birth ? 'birth' : birth !== null && t < birth ? 'before' : 'interior';
      return { t, radius, horizon, marginal, phase, compactness: source.rs / radius };
    }
    return { ...source, start, birth, end, seed, at };
  }

  // 1 - sin(x)/x loses all significant digits at weak initial compactness.
  function lagRatio(x) {
    if (Math.abs(x) > 0.1) return 1 - Math.sin(x) / x;
    const z = x * x;
    return z * (1 / 6 - z * (1 / 120 - z * (1 / 5040 - z * (1 / 362880 - z / 39916800))));
  }
  // Difference of two cycloid times, including nearly coincident endpoints.
  function interval(a, b, k) {
    const h = (a - b) / 2, mid = (a + b) / 2;
    return (k * h) * (4 * Math.sin(mid / 2) ** 2 + 2 * Math.cos(mid) * lagRatio(h));
  }
  function root(lo, hi, f) {
    for (let i = 0; i < 96; i++) {
      // First bracket the solution within a factor of four, even when
      // the initial radius and rs differ by many orders of magnitude.
      const x = lo > 0 && hi > 4 * lo ? Math.sqrt(lo) * Math.sqrt(hi) : (lo + hi) / 2;
      if (x === lo || x === hi) break;
      const y = f(x);
      if (y === 0) return x;
      if (y < 0) lo = x;
      else hi = x;
    }
    return (lo + hi) / 2;
  }

  // Oppenheimer-Snyder collapse from rest, uniform pressureless dust in
  // vacuum. u = π - η, R = R0 sin²(u/2), sin²χ = rs/R0 at the surface.
  // The last escaping radial null ray obeys dχ/dη = 1 inside the star:
  // it leaves the centre at u = 3χ and meets the surface at u = 2χ.
  function dust(mass, initial) {
    const source = scale(mass, initial);
    const { rs } = source;
    if (initial <= rs) throw new RangeError('Dust must start at rest outside rs');
    const chi = Math.atan2(Math.sqrt(rs), Math.sqrt(initial - rs));
    const k = initial / (2 * c * Math.sin(chi));
    const when = (u) => interval(2 * chi, u, k);
    const last = 2 * Math.asin(Math.sqrt(rs / (2 * initial)));
    const start = when(Math.PI), end = when(last);
    // A very compact cloud can already contain an event horizon on the
    // initial slice. Its pre-release history is not part of this solution.
    const onset = Math.abs(3 * chi - Math.PI) <= 4 * Number.EPSILON ? Math.PI : 3 * chi;
    const birth = onset > Math.PI ? null : when(onset);
    return history(source, start, birth, end, 0, (t) => {
      if (t === 0) return { radius: rs, horizon: rs };
      const u = t === start ? Math.PI : t === end ? last : t === birth ? onset :
        root(last, Math.PI, (x) => t - when(x));
      const radius = t === start ? initial : t === end ? rs / 2 : initial * Math.sin(u / 2) ** 2;
      const horizon = t > 0 ? rs : radius * Math.sin(Math.max(0, onset - u)) / Math.sin(chi);
      return { radius, horizon };
    });
  }

  // A single incoming spherical shell of light. Its energy measured at
  // infinity is E = addedMass c². Inside is flat space or a seed black hole,
  // outside is Schwarzschild with the full mass. With advanced time v, use
  // T = v - r/c, shifted to put the crossing at zero. This is NOT the
  // proper time of a photon. Trace the outgoing null generator backwards
  // from the final horizon through the inner vacuum.
  function shell(addedMass, initial, seedMass = 0) {
    positive(addedMass);
    if (seedMass !== 0) positive(seedMass);
    const source = scale(seedMass + addedMass, initial);
    const { rs } = source, seed = seedMass * perKg;
    if (!(rs > seed) || (seedMass && !seed)) throw new RangeError('Unresolvable mass');
    const start = (rs - initial) / c, end = rs / (2 * c);
    const birth = seed || initial < 2 * rs ? null : -rs / c;
    return history(source, start, birth, end, seed, (t) => {
      const radius = t === start ? initial : t === end ? rs / 2 : rs - c * t;
      if (t >= 0) return { radius, horizon: rs };
      if (!seed) return { radius, horizon: Math.max(0, c * (t + rs / c)) };
      // For z = (rH - seed)/(rs - seed):
      // (rs - seed)(z - 1) + 2 seed ln(z) = c t.
      // Search in log z so a small pre-existing hole remains small
      // however early the initial slice is placed before shell arrival.
      const gap = rs - seed;
      const y = root(Math.log(Number.MIN_VALUE), 0, (x) => x < -1
        ? ((-c * t - gap) + 2 * seed * x) + gap * Math.exp(x)
        : gap * Math.expm1(x) + 2 * seed * x - c * t);
      return { radius, horizon: seed + gap * Math.exp(y) };
    });
  }

  return { G, c, solarMass, scale, equilibrium, pair, dust, shell };
})();
