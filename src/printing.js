// Lighting lives in the paper's frame, not the rigid body's frame.  The
// upper-left light illuminates both the engraving and the receiving surfaces.
const Printing = (() => {
  const light = [-0.48, 0.78, 0.64];
  const [lx, ly, lz] = light.map((v) => v / Math.hypot(...light));
  const H = Math.hypot(lx, ly, 1 + lz);
  const n = (x) => +x.toFixed(2);
  function ink(u, v) {
    // v increases down the drawing. The visible hemisphere has z >= 0.
    const z = Math.sqrt(Math.max(0, 1 - u * u - v * v));
    const diffuse = Math.max(0, -v * ly + u * lx + z * lz);
    const gloss = Math.max(0, (u * lx - v * ly + z * (1 + lz)) / H) ** 56;
    const bounce = 0.18 * Math.max(0, v) * (1 - z) ** 2;
    return clamp(0.88 - 0.84 * diffuse - 0.55 * gloss - bounce, 0, 0.92);
  }
  // Indexed strokes on a warped line screen. Each band has two monotone
  // edges, so a sharp highlight can never invert its winding at the pole.
  const cache = new Map();
  function sphere(radius, rows) {
    const key = radius + '/' + rows;
    if (cache.has(key)) return cache.get(key);
    const edge = Math.min(1.55, radius * 0.105),
      r = radius - edge / 2;
    const bands = 2 * rows + 1,
      pitch = 2 / bands;
    let d = '';
    for (let i = 0; i < bands; i++) {
      const v = -1 + (i + 0.5) * pitch;
      const half = Math.sqrt(1 - v * v);
      const a = [],
        b = [];
      for (let j = 0; j <= 32; j++) {
        const u = half * (j / 16 - 1);
        const arch = 0.21 * (1 - v * v - u * u);
        const y = v + arch;
        const x1 = u * 0.8 + y * 0.6,
          y1 = y * 0.8 - u * 0.6;
        const width = 0.5 * pitch * ink(x1, y1) * (1 - 0.42 * v);
        for (const side of [-1, 1]) {
          const Y = y + width * side;
          const z = r / Math.max(1, Math.hypot(u, Y));
          // Bake the angle into the points. A rotated path reports the
          // bounding box of its rotated square on some SVG engines.
          const px = (0.8 * u + 0.6 * Y) * z,
            py = (0.8 * Y - 0.6 * u) * z;
          (side > 0 ? a : b).push(n(px) + ',' + n(py));
        }
      }
      d += 'M' + a.join(' ') + ' ' + b.reverse().join(' ') + 'Z';
    }
    const body = `<circle r="${radius}" fill="#151515" stroke="none"/><circle r="${radius - edge}" fill="white" stroke="none"/><path d="${d}" fill="#161616" stroke="none" pointer-events="none"/>`;
    cache.set(key, body);
    return body;
  }

  // Keep the engraving inside the exact same silhouette. Inline fills
  // travel with the cloned diagram when a player saves a result.
  const colors = [
    ['#ffbb55', '#fa4626', '#9a1227', '#ff8950'],
    ['#8be8ff', '#2f80ed', '#152977', '#61beff'],
    ['#a4ffca', '#18ac8b', '#164c56', '#72ebc4'],
    ['#ffeaa6', '#fbaa18', '#b95411', '#ffd459'],
    ['#f3b6ff', '#9862e7', '#4d247f', '#df9aff'],
  ];
  const glass = colors.map(([light, base, dark, rim], i) =>
    `<radialGradient id="glass${i}" cx=".37" cy=".28" r=".75">
      <stop stop-color="white"/><stop offset=".085" stop-color="#fffce4"/>
      <stop offset=".145" stop-color="${light}"/><stop offset=".38" stop-color="${base}"/>
      <stop offset=".77" stop-color="${dark}"/><stop offset="1" stop-color="${rim}"/>
    </radialGradient>`).join('');
  const trail = i => colors[i % colors.length][2];
  function tint(group, i) {
    const surface = group.querySelector('circle:nth-of-type(2)');
    surface.setAttribute('fill', 'url(#glass' + (i % colors.length) + ')');
    group.querySelector('path').setAttribute('fill-opacity', '.25');
  }

  // Trace a strip of parallel light rays across the ball's silhouette.
  // The first illuminated receiver may be sloped, curved, or moving.
  // A discontinuity at the edge of a table splits the strip in two.
  function shadows(l, world, points, state, X, Y, scale) {
    const R = Physics.radius;
    if (!points.length) return '';
    if (l.plan || (l.pivot && l.g === 0)) {
      return points
        .map(
          (p) =>
            `<ellipse cx="${X(p.x) - lx * 0.5 * R * scale}" cy="${Y(p.y) + ly * 0.5 * R * scale}" rx="${R * scale}" ry="${0.93 * R * scale}" fill="url(#falloff)" opacity=".29"/>`,
        )
        .join('');
    }
    const screens = Occlusion.screens(Assembly.design(l), world, state, points);
    const length = Math.hypot(lx, ly),
      u = -lx / length,
      v = -ly / length;
    let art = '';
    const pt = (x, y) => n(X(x)) + ',' + n(Y(y));
    for (const p of points) {
      if (state?.sky && state.sky.id === p.id && !state.sky.ink) continue;
      let prev = null;
      const edges = [[], []];
      function close() {
        if (edges[0].length > 1) {
          art += `<path d="M${edges[0].join(' ')} ${edges[1].reverse().join(' ')}Z" fill="#111" opacity=".42"/>`;
        }
        edges[0].length = edges[1].length = 0;
      }
      for (let i = -12; i <= 12; i++) {
        const side = R * Math.sin((i * Math.PI) / 24);
        const ray = { x: p.x - v * side, y: p.y + u * side, u, v };
        const hit = {};
        const t = Occlusion.stop(screens, ray, 4.5, p.id, hit);
        const gap = t - Math.sqrt(Math.max(0, R * R - side * side));
        if ((!hit.nx && !hit.ny) || gap < -0.025 || gap > 3.8) {
          close();
          prev = null;
          continue;
        }
        const x = ray.x + u * t,
          y = ray.y + v * t;
        if (prev && Math.hypot(prev.x - x, prev.y - y) > 0.23) close();
        const thickness =
          (0.095 * (1 - Math.abs(side / R) ** 2) ** 0.55 * (1 - gap / 3.8) ** 2) /
          (1 + Math.max(0, gap) * 1.65);
        edges[0].push(pt(x + hit.nx * thickness * 0.44, y + hit.ny * thickness * 0.44));
        edges[1].push(pt(x - hit.nx * thickness * 0.83, y - hit.ny * thickness * 0.83));
        prev = { x, y };
      }
      close();
    }
    return art;
  }
  return { sphere, shadows, ink, glass, tint, trail };
})();
