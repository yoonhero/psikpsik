// The terrain and scale marks are drawn only for the visible stretch of paper.
// Background ink moves with the camera, independent of the physical objects.
const Flight = (() => {
  const status = $('#tracking'),
    readout = $('#altitude');
  const moonKey = 'paper-moon-surface';
  let unlocked = false, placeMoon;
  try {
    unlocked = localStorage.getItem(moonKey) === 'landed';
  } catch {}
  const n = (number) => Math.round(number * 10) / 10;
  const speed = (v) => v >= 1000 ? (v / 1000).toFixed(3) + ' km/s' : decimal(v) + ' m/s';
  const length = (m) => Math.abs(m) >= 1000
    ? (m / 1000).toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + ' km' : decimal(m) + ' m';
  function clock(t) {
    if (t < 100) return decimal(t) + ' s';
    const total = Math.round(t);
    const pair = (v) => String(v).padStart(2, '0');
    const days = Math.floor(total / 86400);
    return (days ? days + '일 ' : '') + pair(Math.floor(total / 3600) % 24) + ':' +
      pair(Math.floor(total / 60) % 60) + ':' + pair(total % 60);
  }
  const stack = (k, fn) => Array.from({ length: k }, (_, i) => fn(i)).join('');
  const cloud = `<g id="cloud" fill="white" stroke="currentColor" stroke-width="1.3" stroke-linecap="round">
   <path d="M-82 12h14q4-16 22-12 1-18 19-14 4-19 25-18 18 1 23 16 16-4 21 12 21-4 26 14h18"/>
   <path d="M-60 15h101m-88 4h31m10 1h62m-95 4h16m55-11h36m-122-4h28m30 0h18m-37-8q-3-6-10-5m11-6q0-12 15-17M33 3q0-5 6-6" fill="none" stroke-width=".9"/></g>`;
  const stars = stack(86, (i) => {
    const x = ((i * 461 + 23) % 950) - 11,
      y = ((i * i * 7 + i * 163 + 15) % 450) - 30;
    if (i % 11 === 0) return `<path d="M${x} ${y - 5}q0 5 5 5-5 0-5 5 0-5-5-5 5 0 5-5Z"/>`;
    return `<circle cx="${x}" cy="${y}" r="${i % 4 === 0 ? 1.45 : 0.75}"/>`;
  });
  const moon = `<g id="lunarPrint" stroke="#181818" stroke-linejoin="round">
   <circle r="68" fill="white" stroke-width="1.5"/>
   <path d="M-40 -55C-68-16-39 68 29 61A68 68 0 0 1-40-55" fill="url(#moonShade)" stroke-width="1"/>
   <path d="M-24-30q7-16 23-7 6-10 17-6l-3 10q14-8 23 1t-4 21q-23-2-19 14l-10 9-14-1-6-9-10-5 8-6-5-10Z M-6 24q6-9 14-2t8 13l12 7-17 4-8-5-12-3Z" fill="url(#moonDots)" stroke="none"/>
   ${[
     [23, -23, 11],
     [44, 16, 9],
     [-28, 8, 13],
     [-8, 18, 5],
     [0, -49, 5],
     [27, 45, 4],
     [-17, -34, 8],
     [46, -27, 6],
     [8, 1, 8],
     [-23, 40, 8],
     [1, 31, 7],
   ]
     .map(
       ([x, y, r]) =>
         `<g transform="translate(${x} ${y}) rotate(${x})"><ellipse rx="${r * 0.83}" ry="${r}" fill="#fff" stroke-width="1"/><path d="M0 ${-r}a${r * 0.85} ${r} 0 0 0 0 ${2 * r}q${-0.78 * r} ${-r} 0 ${-2 * r}" fill="#222" stroke="none"/><path d="M0 ${r + 3}q${r} -1 ${r + 2} ${-r}" fill="none" stroke-width=".8"/></g>`,
     )
     .join('')}
   ${stack(78, (i) => {
     const r = 7 + Math.sqrt(i / 78) * 56,
       a = i * 2.399;
     return `<circle cx="${n(r * Math.cos(a))}" cy="${n(r * Math.sin(a))}" r="${(i % 4) * 0.34 + 0.43}" stroke-width=".49" fill="white"/>`;
   })}
   </g>`;
  const earth = `<g stroke="#111" stroke-linejoin="round">
  <circle r="46" fill="url(#moonShade)" stroke-width="1.45"/>
  <path d="M-39-24Q-24-48-4-45L2-40L-1-34L3-26L-13-22L-13-16L-18-13L-17-8L-10-1L-16-1L-22-6L-28-7L-34-16L-38-16Z M-15-1L-4 0L9 10L0 18L-10 27L-13 39L-19 26L-16 16L-23 9L-21 2Z M22-36L34-29L41-16L26-14L28-8L39-3L35 8L30 18L21 13L21 3L14-1L14-13L23-21L19-27Z" fill="white"/>
  <path d="M-43 12Q-15 4 0-6T40-21M-41 17L-10 7M-22 33Q22 24 39 3M-34-26L7-36" stroke="white" stroke-width="3" fill="none"/>
  <path d="M13-44Q-7-48-30-35A46 46 0 0 0 20 41C-32 43-42-35 13-44Z" fill="#111" stroke="none"/></g>`;
  function reset(svg, cam, level, edge, ground, scale) {
    status.hidden = true;
    const apparatus = Assembly.hasMachine(level);
    const rigged = apparatus || (level.free && level.links.some((j) => j.kind === 'rope'));
    const X = (x) => edge + x * scale;
    const ruler = svg.querySelector('#ruler');
    const terrain = svg.querySelector('#terrain');
    const globe = Orbit.system(level, Physics.radius);
    const backdrop = svg.querySelector('#backdrop');
    const grid = svg.querySelector('#gridPaper');
    const point = svg.querySelector('#dots circle');
    // Project only the visible horizon. A full Earth disk at metre scale
    // exceeds the precision of SVG transforms by several metres.
    function horizon(id, pattern) {
      const group = terrain.cloneNode(false);
      group.id = id;
      svg.querySelector('#board').before(group);
      group.innerHTML = '<path fill="none" stroke="url(#' + pattern + ')" stroke-width="9" transform="translate(0 5)"/>' +
        '<path fill="none" stroke="#111" stroke-width="1.7"/>';
      return (x, y, radius) => {
        const z = cam.zoom;
        const dx = 460 - cam.x - X(x) * z;
        const dy = 192 - cam.y - (ground - (y + Physics.radius) * scale) * z;
        const distance = Math.hypot(dx, dy);
        const r = radius * scale * z, gap = r - distance;
        const reach = Math.max(1200, Math.hypot(cam.bounds.right - cam.bounds.left, cam.bounds.bottom - cam.bounds.top) * z);
        if (Math.abs(gap) > reach) {
          group.style.display = 'none';
          return;
        }
        group.style.display = '';
        const tx = 460 + gap * dx / distance, ty = 192 + gap * dy / distance;
        group.setAttribute('transform', 'translate(' + tx + ' ' + ty + ') rotate(' + Math.atan2(dx, -dy) * 180 / Math.PI + ')');
        const sag = reach ** 2 / (2 * r);
        const path = 'M' + (-reach) + ' ' + sag + 'Q0 ' + (-sag) + ' ' + reach + ' ' + sag;
        for (const line of group.children) line.setAttribute('d', path);
      };
    }
    const chartEarth = globe && horizon('localEarth', 'hatch');
    placeMoon = null;
    let moonTime = 0;
    if (globe?.satelliteMu) {
      const chartMoon = horizon('localMoon', 'grit');
      placeMoon = (time) => {
        moonTime = time;
        const m = Orbit.moon(globe, time);
        chartMoon(m.x, m.y, Orbit.lunar);
      };
    }
    const graduation = svg.querySelector('#ruler').cloneNode(false);
    graduation.id = 'gridScale';
    svg.append(graduation);
    const interval = (desired) => {
      const q = 10 ** Math.floor(Math.log10(desired));
      return [1, 2, 5, 10].find((i) => i * q >= desired) * q;
    };
    // The edge labels are screen-sized even when coordinates run to six digits.
    function gridScale(t, z) {
      const unit = svg.getScreenCTM().a;
      const size = (unit > 0.65 ? 13 : 11) / unit;
      const left = (t.left - edge) / scale,
        right = (t.right - edge) / scale;
      const roof = ground - (level.plan ? Physics.radius * scale : 0);
      const upper = (roof - t.top) / scale,
        lower = (roof - t.bottom) / scale;
      const dx = interval(
        Math.max(64, String(Math.round(Math.max(Math.abs(left), Math.abs(right)))).length * 10 + 29) /
          (unit * scale * z),
      );
      const dy = interval(54 / (unit * scale * z));
      const y = cam.y + t.top * z,
        x = cam.x + t.right * z;
      const print = (a, b, v, anchor = 'middle') =>
        `<text x="${a}" y="${b}" style="font-size:${size}px;text-anchor:${anchor}" class="halo">${v}</text>`;
      let art = '',
        ticks = '';
      if (level.plan || ground + 48 > t.bottom || ground < t.top) {
        for (let i = Math.ceil(left / dx); i * dx < right; i++) {
          const a = n(cam.x + X(i * dx) * z);
          if (a < cam.x + t.left * z + size * 3 || a > x - size * 5) continue;
          ticks += `M${a} ${y}v${size * 0.44}`;
          art += print(a, y + size * 1.58, round(i * dx));
        }
      }
      for (let i = Math.ceil(lower / dy); i * dy < upper; i++) {
        const b = n(cam.y + (roof - i * dy * scale) * z);
        if (b < y + size * 2 || b > cam.y + t.bottom * z - size || (!level.plan && !globe && i < 0))
          continue;
        ticks += `M${x} ${b}h${-size * 0.5}`;
        art += print(x - size * 0.91, b + size * 0.33, round(i * dy), 'end');
      }
      graduation.innerHTML = `<path d="${ticks}" stroke="#333" stroke-width="1" vector-effect="non-scaling-stroke"/>${art}`;
    }
    backdrop.innerHTML = `<defs><pattern id="moonShade" patternUnits="userSpaceOnUse" width="3" height="3" patternTransform="rotate(28)"><rect width="1.6" height="3" fill="#151515"/></pattern><pattern id="moonDots" patternUnits="userSpaceOnUse" width="4" height="4"><circle cx="1.5" cy="1.5" r=".95"/></pattern>${cloud}${moon}</defs>
    <g id="cloudBank" color="#555"></g><g id="night" fill="#242424">${stars}</g>
    ${level.moon ? `<g transform="translate(646 90) rotate(-12)">${earth}</g>` : ''}`;
    const clouds = backdrop.querySelector('#cloudBank'),
      night = backdrop.querySelector('#night');
    let tile = '',
      scaleTile = '',
      previous = '';
    function landscape() {
      if (globe) chartEarth(globe.cx, globe.cy, Orbit.earth);
      placeMoon?.(moonTime);
      const z = cam.zoom,
        t = cam.bounds;
      // Printed captions leave as a unit when the viewport crosses a word.
      if (level.free) {
        for (const el of svg.querySelectorAll('#plane > text, #launchArrow > text')) {
          const b = el.getBBox();
          if (el.parentNode.id === 'launchArrow') {
            b.x += cam.ox;
            b.y += cam.oy;
          }
          const visible =
            b.x >= t.left + 1 &&
            b.x + b.width <= t.right - 1 &&
            b.y >= t.top + 1 &&
            b.y + b.height <= t.bottom - 1;
          const next = visible ? '' : 'hidden';
          if (el.style.visibility !== next) el.style.visibility = next;
        }
      }
      const left = (t.left - edge) / scale,
        right = (t.right - edge) / scale;
      const a = Math.floor(left / 10) * 10 - 5,
        b = Math.ceil(right / 10) * 10 + 5;
      const fine = z < 0.66 ? 5 : level.span > 16 ? 3 : 2;
      const big = Math.max(Math.abs(a), Math.abs(b));
      const major = big < 100 ? fine : Math.max(fine, interval((String(big).length * 12 + 33) / scale));
      const next = [a, b, major, cam.ox, cam.oy].join('/');
      if (next !== tile) {
        tile = next;
        let art = '';
        if (globe && !apparatus) {
          for (let i = Math.ceil(a); i <= b; i++) {
            const y = ground - scale * (Orbit.surface(globe, i) + Physics.radius) - cam.oy;
            if (!Number.isFinite(y) || (level.h && i >= -8 && i <= 0)) continue;
            const x = n(X(i) - cam.ox), big = i % major === 0;
            art += `<path d="M${x} ${n(y + 10)}v${big ? 9 : 5}" stroke="#151515"/>`;
            if (big) art += `<text class="ticks" x="${x}" y="${n(y + 42)}">${i}</text>`;
          }
        }
        const baseline = ground - cam.oy;
        for (const [start, end] of globe || level.plan || level.pivot || level.wheel
          ? []
          : !level.h
            ? [[a, b]]
            : [
                [a, Math.min(-8, b)],
                [Math.max(0, a), b],
              ]) {
          if (start >= end) continue;
          const sx = X(start) - cam.ox,
            ex = X(end) - cam.ox;
          art += `<path d="M${sx} ${baseline + 0.85}H${ex}" fill="none" stroke="#111" stroke-width="1.7"/><rect x="${sx}" y="${baseline + 1}" width="${ex - sx}" height="9" fill="url(#${level.moon ? 'grit' : 'hatch'})"/>`;
          if (level.slope || apparatus) continue;
          const halfTicks = level.kind === 'transfer' && start >= 0;
          for (let i = start; i <= end; i += halfTicks ? 0.5 : 1) {
            if (level.h && (i === 0 || i === -8)) continue;
            const x = n(X(i) - cam.ox),
              big = i % (halfTicks ? 2.5 : major) === 0;
            art += `<path d="M${x} ${baseline + 10}v${big ? 9 : 5}" stroke="#151515" stroke-width="1"/>`;
            if (big && !(level.h && x > 882 && x < 937))
              art += `<text class="ticks" x="${x}" y="${baseline + 42}">${i}</text>`;
          }
        }
        if (level.moon) {
          art += `<g transform="translate(${X(-7.68) - cam.ox} ${n(baseline - level.h * scale - 40)})"><path d="M0 40v-116" stroke="#111" stroke-width="1.5"/><path d="M0-74h39v22H0Z" fill="white" stroke="#111"/><path d="M12-63l5 5 10-11" stroke="#b32c21" fill="none" stroke-width="2.7"/></g>`;
          for (let i = a; i <= b; i += 2) {
            const x = n(X(i) - cam.ox),
              y = baseline + 61 + ((Math.abs(i) * 37) % 66),
              r = 12 + (Math.abs(i * 33) % 35);
            art += `<g transform="translate(${x} ${y})" opacity=".56"><ellipse rx="${r}" ry="${r * 0.21}" stroke="#222" stroke-width=".9" fill="url(#grit)"/><path d="M${-r * 1.1} 0q${r} ${r * 0.65} ${2 * r} 1M${-r} -1q${r} ${-0.32 * r} ${2 * r} 1" fill="none" stroke="#171717" stroke-width=".85"/></g>`;
          }
        }
        terrain.innerHTML = art;
        if (!level.free) Plate.spaceAnswer();
      }
      const yTop = (ground - t.top) / scale,
        yBase = (ground - t.bottom) / scale;
      const top = Math.ceil(yTop / 10) * 10 + 10,
        base = Math.floor(yBase / 10) * 10 - 10;
      const xTile = [next, top, base].join('/');
      if (xTile !== previous) {
        previous = xTile;
        grid.setAttribute('x', X(a) - cam.ox);
        grid.setAttribute('width', (b - a) * scale);
        grid.setAttribute('y', ground - top * scale - cam.oy);
        grid.setAttribute('height', (top - base) * scale);
      }
      const altitude =
        level.plan || level.pivot || level.wheel ? 0 : (cam.y + ground * z - 322) / (scale * z);
      const offset = (cam.x + edge * z - edge) / scale;
      const gridOn = grid.getAttribute('display') === 'inline';
      night.setAttribute(
        'opacity',
        level.moon ? 0.81 : !run.sim || gridOn || cam.locked ? 0 : clamp((altitude - 27) / 24, 0, 0.88),
      );
      night.setAttribute(
        'transform',
        `translate(${n(22 * Math.sin(offset * 0.013))} ${n(21 * Math.sin(altitude * 0.016))})`,
      );
      const opacity = level.moon ? 0 : clamp(Math.min((altitude - 1) / 7, (56 - altitude) / 20), 0, 0.64);
      const showClouds =
        !!run.sim?.inFlight &&
        !cam.locked &&
        !gridOn &&
        !level.plan &&
        !level.moon &&
        (altitude > 1 || Math.abs(offset) > 16) &&
        altitude < 56;
      if (showClouds) {
        if (!clouds.firstChild) clouds.innerHTML = stack(6, () => '<use href="#cloud"/>');
        clouds.setAttribute(
          'opacity',
          Math.max(
            opacity,
            0.46 * clamp((Math.abs(offset) - 16) / 5, 0, 1) * clamp((6 - altitude) / 4, 0, 1),
          ),
        );
        for (let i = 0; i < 6; i++) {
          const mod = (x, y) => ((x % y) + y) % y;
          const k = 0.45 + (i % 3) * 0.28;
          const x = mod(180 + ((i * 259) % 1150) + offset * 6 * k, 1200) - 140;
          const y = mod(183 + i * 167 + altitude * k * 13, 565) - 95;
          clouds.children[i].setAttribute('opacity', clamp((ground * z + cam.y - y - 35) / 68, 0, 1));
          clouds.children[i].setAttribute('transform', `translate(${n(x)} ${n(y)}) scale(${k})`);
        }
      } else clouds.setAttribute('opacity', 0);
      if (gridOn) {
        point.setAttribute('r', clamp(1.28 / z, 0.34, 1.7));
        gridScale(t, z);
      } else if (graduation.childElementCount) graduation.replaceChildren();
      if (altitude < 4 || gridOn || (globe && altitude > 100000) || (rigged && !run.sim?.inFlight)) {
        ruler.setAttribute('display', 'none');
        return;
      }
      ruler.setAttribute('display', 'inline');
      const step = z < 0.68 ? 5 : 2;
      const band = [top, base, step, n(z), cam.oy].join('/');
      if (scaleTile !== band) {
        scaleTile = band;
        let ticks = '';
        for (let i = Math.max(base, 1); i < top; i++) {
          const y = ground - scale * i - cam.oy,
            long = i % step === 0;
          ticks += `<path d="M902 ${y}h${long ? -16 : -7}" stroke="#555" vector-effect="non-scaling-stroke"/>`;
          if (long)
            ticks += `<text x="847" y="${y}" class="ticks halo" dy=".3em" transform="translate(0 ${y}) scale(1 ${1 / z}) translate(0 ${-y})">${i} m</text>`;
        }
        ruler.innerHTML = ticks;
      }
      ruler.setAttribute('transform', `translate(0 ${cam.y + cam.oy * z}) scale(1 ${z})`);
    }
    cam.onMove = landscape;
  }
  function track(level, s, p) {
    placeMoon?.(s.t);
    const away = s.inFlight && !s.sky;
    status.hidden = !away;
    if (away) {
      const report =
        (s.others.length ? p.id + '　' : '') +
        'x = ' +
        n(p.x) +
        ' m　h = ' +
        n(s.planet ? Math.hypot(p.x - s.planet.cx, p.y - s.planet.cy) - Orbit.earth : Math.max(0, p.y + Physics.radius)) +
        ' m';
      if (report !== readout.textContent) readout.textContent = report;
    }
  }
  function unlock() {
    if (!unlocked) {
      unlocked = true;
      try {
        localStorage.setItem(moonKey, 'landed');
      } catch {}
      tone(880, 0.18, 0, 0.035);
      tone(1320, 0.26, 0.14, 0.035);
    }
  }
  return {
    speed, length, clock,
    reset,
    track,
    unlock,
    get unlocked() {
      return unlocked;
    },
  };
})();
