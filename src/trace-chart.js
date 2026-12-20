// Ink for the motion plot. All positions use elapsed seconds (a tick can
// span much longer than dt in orbit). Keep the playhead out of the paths
// so scrubbing recorded motion only moves a line and the sample marks.
const TraceChart = (() => {
  const svg = $('#measurePlot');
  function number(value, digits = 3) {
    if (Math.abs(value) < 1e-9) return '0';
    if (Math.abs(value) >= 1e6 || Math.abs(value) < 0.001) return value.toExponential(2);
    return String(+value.toFixed(digits));
  }
  function tick(value, gap) {
    // A large offset and a small excursion still need distinct tick labels.
    const size = Math.abs(value);
    if (size < gap * 1e-7) return '0';
    if (size >= 1e6 || size < 0.001)
      return value.toExponential(clamp(Math.ceil(Math.log10(size / gap)), 1, 12));
    return String(+value.toFixed(clamp(1 - Math.floor(Math.log10(gap)), 0, 12)));
  }
  function step(span, count) {
    const raw = span / count, unit = 10 ** Math.floor(Math.log10(raw));
    return unit * [1, 2, 2.5, 5, 10].find((v) => v * unit >= raw);
  }
  function scale(low, high, rows) {
    if (!Number.isFinite(low + high) || Math.max(Math.abs(low), Math.abs(high)) < 1e-8)
      return { min: -1, max: 1, gap: 1 };
    const spread = high - low;
    // Constant traces need context. A small variation about a large
    // offset (e.g. position in orbit) needs a locally readable scale.
    if (spread > 1e-6 && spread < Math.max(Math.abs(high), Math.abs(low)) / 3) {
      low -= spread * 0.05;
      high += spread * 0.05;
    } else {
      low = Math.min(0, low);
      high = Math.max(0, high);
    }
    const gap = step(high - low, rows);
    return { min: Math.floor(low / gap) * gap, max: Math.ceil(high / gap) * gap, gap };
  }
  function draw(poses, series, start, end) {
    const W = Math.max(200, svg.clientWidth), H = Math.max(76, svg.clientHeight);
    const top = 10, bottom = H - 22, height = bottom - top;
    const begin = poses[start].t, duration = poses[end].t - begin || 1;
    const traces = series.map((c) => Measures.trace(poses, end, c.sample, W, start));
    let low = Infinity, high = -Infinity, min, max;
    for (const [i, samples] of traces.entries()) for (const p of samples) {
      if (!p) continue;
      low = Math.min(low, p.v);
      high = Math.max(high, p.v);
      if (i) continue;
      if (!min || p.v < min.v) min = p;
      if (!max || p.v > max.v) max = p;
    }
    const bounds = scale(low, high, clamp(Math.floor(height / 34), 2, 6));
    const y = (v) => top + height * (bounds.max - v) / (bounds.max - bounds.min);
    const ticks = [];
    for (let i = 0; i <= 10; i++) {
      const value = bounds.min + i * bounds.gap;
      if (value > bounds.max + bounds.gap * 1e-5) break;
      ticks.push({ value, label: tick(value, bounds.gap) });
    }
    const left = Math.max(28, ...ticks.map((t) => 10 + 7 * t.label.length));
    const right = W - 9, width = right - left;
    const x = (t) => left + width * (t - begin) / duration;
    const time = (px) => begin + duration * clamp((px - left) / width, 0, 1);
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    let art = '';
    for (const { value, label } of ticks) {
      art += '<text x="' + (left - 8) + '" y="' + (y(value) + 4) + '" text-anchor="end">' + label + '</text>' +
        '<path d="M' + left + ' ' + y(value) + 'H' + right + '" stroke="' +
        (Math.abs(value) < 1e-9 ? '#888' : '#dadada') + '"/>';
    }
    const seconds = step(duration, Math.max(2, width / 70));
    // Reserve the actual number of digits at each end. A four-digit
    // flight time with decimals used to collide with the last grid label.
    const format = (t) => String(+t.toFixed(duration >= 10000 ? 1 : duration >= 100 ? 2 : 4));
    const stamp = (t, align, label) => '<text x="' + x(t) + '" y="' + (H - 3) + '" text-anchor="' + align + '">' +
      label + '</text>';
    const first = format(begin), last = format(begin + duration) + ' s';
    art += '<path d="M' + left + ' ' + top + 'V' + bottom + 'H' + right + '" fill="none" stroke="#888"/>' +
      stamp(begin, 'start', first) + stamp(begin + duration, 'end', last);
    const cutoff = right - 7 * last.length - 8;
    let previous = left + 7 * first.length;
    for (let i = 0; i < 20; i++) {
      const t = (Math.floor(begin / seconds) + 1 + i) * seconds;
      const px = x(t), label = format(t), half = 3.5 * label.length;
      if (px + half > cutoff) break;
      if (px - half < previous + 12) continue;
      previous = px + half;
      art += stamp(t, 'middle', label) + '<path d="M' + px + ' ' + top + 'V' + bottom +
        '" stroke="#ddd" stroke-dasharray="2 4"/>';
    }
    for (const [i, samples] of traces.entries()) {
      let d = '', pen = 'M';
      for (const p of samples) {
        if (!p) { pen = 'M'; continue; }
        d += pen + x(p.t).toFixed(2) + ' ' + y(p.v).toFixed(2);
        if (pen === 'M') d += 'h0';
        pen = 'L';
      }
      art += '<path class="curve line' + i + '" d="' + d + '"/>';
    }
    svg.innerHTML = art + '<line id="plotCursor" y1="' + (top - 4) + '" y2="' + (bottom + 3) +
      '" stroke="#252525" stroke-width="1"/>' + series.map((_, i) =>
      (i ? '<rect x="-4.5" y="-4.5" width="9" height="9"' : '<circle r="4.5"') +
      ' class="dot line' + i + '" stroke="white" stroke-width="1.6"/>').join('');
    const rule = $('#plotCursor'), markers = [...svg.querySelectorAll('.dot')];
    function cursor(t, values) {
      const px = x(clamp(t, begin, begin + duration));
      rule.setAttribute('x1', px);
      rule.setAttribute('x2', px);
      for (const [i, mark] of markers.entries()) {
        const v = values[i];
        const valid = Number.isFinite(v) && v >= bounds.min && v <= bounds.max;
        mark.setAttribute('visibility', valid ? 'visible' : 'hidden');
        if (valid) mark.setAttribute('transform', 'translate(' + px + ' ' + y(v) + ')');
      }
    }
    return { min, max, time, cursor };
  }
  return { draw, number };
})();
