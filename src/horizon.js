// Ray transfer for a non-rotating black hole. Units are Schwarzschild
// radii. The apparent shadow in the comic is not the horizon radius in
// the spherical collapse models. This renderer never decides formation.
const Horizon = (() => {
  // Keep the numerical kernel self-contained. It runs once off the UI
  // thread and transfers its compact tables to the local canvas renderer.
  function bake(radius) {
    const pi = Math.PI,
      critical = Math.sqrt(27) / 2,
      elevation = 0.087;
    const az = 512,
      step = pi / az,
      bins = 320,
      span = az * 2 + 1;
    const grid = new Float32Array(Math.ceil(bins * 6.9) * span);
    // u=1/r, (du/dφ)² = u³ - u² + b⁻² in first integral form.
    // Leapfrog until the ray reaches the horizon or escapes to infinity.
    for (let i = 1; i < grid.length / span; i++) {
      const b = (critical * i) / bins;
      let u = 0,
        v = 1 / b;
      for (let k = 1; k < span; k++) {
        u += v * step;
        if (u <= 0) break;
        if (u >= 1) {
          grid.fill(1, i * span + k, (i + 1) * span);
          break;
        }
        grid[i * span + k] = u;
        v += step * u * (1.5 * u - 1);
      }
    }
    const W = radius * 12,
      H = radius * 5;
    const buffer = new Uint32Array(W * H);
    const cells = new Uint32Array(W * H);
    const energy = new Uint16Array(W * H);
    const angles = new Uint16Array(W * H);
    const radial = new Uint16Array(W * H);
    const R = 768,
      T = 1024,
      zoom = Math.log(10.5);
    const cos = Math.cos(elevation),
      tan = Math.tan(elevation);
    const smooth = (a, b, x) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    let count = 0,
      reflected = 0;
    for (let j = 0; j < H; j++) {
      const y = (j + 0.5 - H / 2) / radius;
      for (let i = 0; i < W; i++) {
        const x = (i + 0.5 - W / 2) / radius,
          d = Math.sqrt(x * x + y * y);
        const pos = i + j * W;
        // Occlude background stars only inside the apparent shadow.
        if (d < 1) buffer[pos] = 0xff000000;
        const b = d * bins,
          ib = Math.floor(b),
          weight = b - ib;
        // A ray and the centre define a plane. Intersect that plane with
        // the tilted disk, then test the far image another half-turn away.
        const phi = Math.atan2(tan * d, y);
        const k = (phi * az) / pi,
          ik = Math.floor(k),
          mix = k - ik;
        for (let pass = 0; pass < 2; pass++) {
          const slot = ib * span + ik + pass * az;
          const a = grid[slot] * (1 - mix) + grid[slot + 1] * mix;
          const c = grid[slot + span] * (1 - mix) + grid[slot + span + 1] * mix;
          const u = a + (c - a) * weight;
          if (u < 1 / 31 || u > 1 / 3) continue;
          const r = 1 / u;
          const g = Math.sqrt(1 - 1.5 * u) / (1 + critical * x * cos * Math.sqrt(0.5 * u * u * u));
          const temp = ((3 * u) ** 1.83 * (1 - Math.sqrt(3 * u))) / 0.092;
          const fade =
            (1 - smooth(14, 31, r)) *
            (1 - smooth(3.4, 6, Math.abs(x))) *
            (1 - smooth(1.79, 2.5, Math.abs(y)));
          const value = fade * temp ** 1.12 * g ** 1.7 * (pass ? 0.72 : 1);
          if (value < 0.5 / 182) continue;
          const theta = Math.atan2(Math.cos(phi) / cos, (Math.sin(phi) * x) / d) + pi * pass;
          const ring = Math.floor((Math.log(r / 3) * (R - 1)) / zoom);
          cells[count] = pos;
          energy[count] = Math.round(value * 182);
          angles[count] = Math.round((theta * T) / (2 * pi)) & (T - 1);
          radial[count] = ring;
          if (pass) reflected++;
          count++;
          break;
        }
      }
    }
    // Correlated, periodic turbulence. Fine radial fibres and large clumps
    // move at different speeds. Grain is attached to the gas, not to pixels.
    const gas = new Uint8Array(T * R),
      speed = new Float32Array(R);
    let seed = 9777;
    const noise = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) | 0;
      return (seed >>> 0) / 4294967296;
    };
    const lattice = Float32Array.from({ length: 256 * 256 }, () => noise() - 0.5);
    function turbulence(x, y, size) {
      const u = Math.floor(x),
        v = Math.floor(y);
      const c = smooth(0, 1, x - u),
        f = smooth(0, 1, y - v);
      const lo = u & (size - 1),
        hi = (u + 1) & (size - 1);
      const a = (v & 255) << 8,
        b = ((v + 1) & 255) << 8;
      return (
        (1 - f) * (lattice[a + lo] * (1 - c) + lattice[a + hi] * c) +
        f * (lattice[b + lo] * (1 - c) + lattice[b + hi] * c)
      );
    }
    for (let i = 0; i < R; i++) {
      const r = Math.exp((zoom * i) / (R - 1));
      speed[i] = (T * 0.392) / r ** 1.5;
      const fibre = noise() * 0.34;
      for (let j = 0; j < T; j++) {
        const a = j / T + i * 0.0018,
          y = i + 14 * turbulence(a * 4, i * 0.024, 4);
        const t =
          0.82 +
          fibre +
          0.97 * turbulence(a * 8, y * 0.04, 8) +
          0.81 * turbulence(a * 16, y * 0.132, 16) +
          0.67 * turbulence(a * 32, y * 0.48, 32) +
          0.5 * turbulence(a * 128, y * 0.99, 128) +
          noise() * 0.28;
        gas[i * T + j] = Math.min(255, Math.max(6, t * t * 75));
      }
    }
    return {
      W,
      H,
      radius,
      reflected,
      buffer,
      gas,
      speed,
      cells: cells.slice(0, count),
      energy: energy.slice(0, count),
      angles: angles.slice(0, count),
      radial: radial.slice(0, count),
    };
  }
  let pending,
    map = null,
    surface,
    ctx,
    pixels,
    glow;
  const palette = new Uint32Array(4096);
  // Expose for only a narrow strip on the approaching side. The rest
  // stays silvery, as if this were a negative on the same sheet.
  for (let i = 0; i < palette.length; i++) {
    const f = i / 200,
      l = 255 * (1 - Math.exp(-f * 0.98));
    const value = Math.min(255, Math.round(l));
    palette[i] = (value << 24) | 0xffffff;
  }
  function prepare() {
    if (pending) return pending;
    let ready;
    pending = new Promise((done) => {
      ready = done;
    });
    const size = Math.min(innerWidth, innerHeight) < 600 ? 118 : 156;
    const job =
      'const bake=' +
      bake.toString() +
      ';const map=bake(' +
      size +
      ');postMessage(map,Object.values(map).filter(x=>ArrayBuffer.isView(x)).map(x=>x.buffer))';
    const url = URL.createObjectURL(new Blob([job], { type: 'text/javascript' }));
    const worker = new Worker(url);
    worker.onmessage = (e) => {
      map = e.data;
      worker.terminate();
      URL.revokeObjectURL(url);
      surface = document.createElement('canvas');
      surface.width = map.W;
      surface.height = map.H;
      ctx = surface.getContext('2d');
      pixels = new ImageData(new Uint8ClampedArray(map.buffer.buffer), map.W, map.H);
      // Downsample progressively so tiny bright ridges become a soft,
      // continuous halo rather than isolated points of light.
      glow = expose(0);
      while (glow.width > 92) {
        const mip = document.createElement('canvas');
        mip.width = Math.ceil(glow.width / 2);
        mip.height = Math.ceil(glow.height / 2);
        mip.getContext('2d').drawImage(glow, 0, 0, mip.width, mip.height);
        glow = mip;
      }
      ready();
    };
    return pending;
  }
  const offsets = new Uint16Array(768);
  function expose(t) {
    const { cells, buffer, energy, radial, angles, gas, speed } = map;
    for (let r = 0; r < speed.length; r++) offsets[r] = Math.round(speed[r] * t);
    for (let i = 0; i < cells.length; i++) {
      const r = radial[i],
        pixel = cells[i];
      const material = gas[(r << 10) + ((angles[i] + offsets[r]) & 1023)];
      const intensity = (energy[i] * material) >> 6;
      buffer[pixel] = palette[Math.min(intensity, 4095)];
    }
    ctx.putImageData(pixels, 0, 0);
    return surface;
  }
  return {
    prepare,
    expose,
    bake,
    get glow() {
      return glow;
    },
    get ready() {
      return map != null;
    },
  };
})();
