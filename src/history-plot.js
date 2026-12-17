// A cursor on the graph and the film share one playhead. While the sheet
// stays open, retain its original upper bound so a rewind is reversible.
const HistoryPlot = (() => {
  const box = $('#historyPlot'), svg = $('#measurePlot');
  const quantity = $('#measureQuantity'), compare = $('#measureCompare');
  const clock = $('#plotNow'), keep = $('#keepReading'), info = $('#plotReference');
  const left = 65, width = 343, top = 13, height = 87;
  const color = ['var(--red)', '#212121'];
  let cols, series, end, duration, drawTable;
  let saved, source;
  function clear() {
    saved = source = undefined;
  }
  function reference() {
    return saved && !source.has(run) && !run.inkSource ? saved : undefined;
  }
  function begin() {
    const ref = reference();
    if (!ref) return;
    if (ref.plan !== !!level.plan || !Measures.columns(run).some((c) => Measures.matches(c, ref)))
      return clear();
    return ref.probe;
  }
  function status() {
    textValue(keep, saved ? '기준 지우기' : '기준 남기기');
    keep.title = saved ? '비교 기준 지우기' : '선택한 물리량을 다음 실험과 비교';
    keep.disabled = !saved && !run.tick;
    info.hidden = !saved;
    if (!saved) return;
    const at = decimal(saved.samples.at(-1).t) + ' s';
    const label = saved.name + ' · ' + saved.quantity;
    if (!reference()) {
      info.textContent = label + ' · ' + at + '까지 남겼습니다. 배치로 돌아가 조건을 바꿔 보세요.';
      return;
    }
    const prior = Measures.sample(saved, run.sim);
    if (compare.value === 'base' && prior && saved.ball) {
      const p = run.at(saved.probe);
      const gap = Measures.separation(run, run.sim, saved);
      // The gap is the distance in the plane, even if the graph shows y(t).
      info.textContent = '위치 차이 ' + decimal(gap) + ' m　Δx ' + decimal(p.x - prior.x) +
        ' m　Δy ' + decimal(p.y - prior.y) + ' m';
    } else {
      info.textContent = '기준 ' + at + '까지　' + (compare.value === 'base' && !prior ? '이 시각의 기록 없음' : label);
    }
  }
  const x = (t) => left + width * t / duration;
  function short(v) {
    if (Math.abs(v) >= 10000 || (Math.abs(v) < 0.001 && v)) return v.toExponential(1);
    return +v.toFixed(3);
  }
  function cursor() {
    const s = run.sim;
    const t = s.t.toFixed(4) + ' s';
    clock.value = s.t.toFixed(4);
    clock.style.width = Math.max(7.2, clock.value.length + 1) + 'ch';
    status();
    const line = $('#plotCursor');
    line.setAttribute('x1', x(s.t));
    line.setAttribute('x2', x(s.t));
    const values = series.map((c, i) => {
      const v = c.read(s);
      const value = Number.isFinite(v) ? short(v) + ' ' + c.unit : '—';
      $(i ? '#plotSecond' : '#plotFirst').textContent = value;
      return c.name + ' ' + c.quantity + ' ' + value;
    });
    $('#plotSecond').hidden = series.length < 2;
    svg.setAttribute('aria-valuenow', s.t);
    svg.setAttribute('aria-valuetext', [t, ...values].join(' · '));
  }
  function plot() {
    box.classList.toggle('baseline', compare.value === 'base');
    series = [quantity.value, compare.value].filter(Boolean).map((key) => key === 'base'
      ? { name: '기준', quantity: saved.quantity, unit: saved.unit, read: (s) => Measures.sample(saved, s)?.v }
      : cols.find((c) => c.key === key));
    const traces = series.map((c) => Measures.trace(run.poses, end, c.read, width));
    let lo = Infinity, hi = -Infinity;
    for (const line of traces) for (const p of line) if (p) {
      lo = Math.min(lo, p.v);
      hi = Math.max(hi, p.v);
    }
    const spread = hi - lo;
    if (!Number.isFinite(spread) || Math.max(Math.abs(hi), Math.abs(lo)) < 1e-8) { lo = -1; hi = 1; }
    else if (spread > 0.002 && spread < Math.max(Math.abs(hi), Math.abs(lo)) / 3) {
      lo -= 0.08 * spread;
      hi += 0.08 * spread;
    } else {
      lo = Math.min(0, lo);
      hi = Math.max(0, hi);
    }
    const y = (v) => top + height * (hi - v) / (hi - lo);
    let art = '';
    for (const v of [hi, lo]) {
      const label = String(short(v));
      const fit = label.length > 6 ? ' textLength="55" lengthAdjust="spacingAndGlyphs"' : '';
      art += '<text x="58" y="' + (y(v) + 5) + '" text-anchor="end"' + fit + '>' + label + '</text>' +
        '<path d="M65 ' + y(v) + 'h343" stroke="#bbb" stroke-dasharray="3 4"/>';
    }
    art += '<path d="M65 9V105M65 ' + y(clamp(0, lo, hi)) + 'h343" stroke="#777"/>' +
      '<text x="65" y="123" text-anchor="middle">0</text>' +
      '<text x="408" y="123" text-anchor="end">' + short(duration) + ' s</text>';
    for (const [i, samples] of traces.entries()) {
      let d = '', pen = 'M';
      for (const p of samples) {
        if (!p) { pen = 'M'; continue; }
        d += pen + x(p.t).toFixed(2) + ' ' + y(p.v).toFixed(2);
        if (pen === 'M') d += 'h0';
        pen = 'L';
      }
      const stroke = i && compare.value === 'base' ? '#245582' : color[i];
      art += '<path d="' + d + '" fill="none" stroke="' + stroke +
        '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"' +
        (i ? ' stroke-dasharray="5 4"' : '') + '/>';
    }
    svg.innerHTML = art + '<line id="plotCursor" y1="6" y2="106" stroke="#626262" stroke-width="1.6"/>';
    cursor();
  }
  function choose() {
    const selected = cols.find((c) => c.key === quantity.value);
    for (const row of document.querySelectorAll('#partsIndex [data-plot]'))
      row.setAttribute('aria-current', row.dataset.plot === selected.probe);
    compare.replaceChildren(new Option('비교 안 함', ''));
    if (Measures.matches(selected, reference())) compare.append(new Option('기준 기록', 'base', false, true));
    for (const c of cols) if (c !== selected && c.quantity === selected.quantity)
      compare.append(new Option(c.name, c.key));
    compare.hidden = compare.options.length < 2;
    plot();
  }
  const prefer = (c) => ['장력', '각속도', '축력', '토크', '높이', '세로 위치'].includes(c.quantity);
  function select(probe) {
    const c = cols.find((c) => c.probe === probe && Measures.matches(c, saved)) ??
      cols.find((c) => c.probe === probe && prefer(c)) ?? cols.find((c) => c.probe === probe);
    if (!c) return;
    quantity.value = c.key;
    choose();
    quantity.focus({ preventScroll: true });
  }
  function open(update) {
    end = run.tick;
    duration = run.sim.t;
    if (!end || !duration || run.inkSource) return;
    cols = Measures.columns(run);
    if (!cols.length) return;
    drawTable = update;
    box.hidden = keep.hidden = false;
    clock.max = duration.toFixed(4);
    svg.setAttribute('aria-valuemax', duration);
    quantity.replaceChildren(...cols.map((c) => new Option(c.name + ' · ' + c.quantity + ' (' + c.unit + ')', c.key)));
    const first = cols.find((c) => Measures.matches(c, saved) && (!Lab.observed || Lab.observed === c.probe)) ??
      cols.find((c) => c.probe === Lab.observed && prefer(c)) ??
      cols.find((c) => c.quantity === '장력') ??
      cols.find((c) => c.quantity === '각속도' || c.quantity === '축력') ??
      cols.find((c) => c.probe === Lab.watched && prefer(c)) ?? cols[0];
    quantity.value = first.key;
    choose();
  }
  function show(tick) {
    if (tick === run.tick) return cursor();
    seek(tick);
    cursor();
    drawTable(run.sim);
  }
  function point(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    show(Measures.closest(run.poses, end, duration * clamp((p.x - left) / width, 0, 1)));
  }
  svg.onpointerdown = (e) => {
    if (e.button || !e.isPrimary) return;
    svg.setPointerCapture(e.pointerId);
    point(e);
  };
  svg.onpointermove = (e) => { if (svg.hasPointerCapture(e.pointerId)) point(e); };
  svg.onkeydown = (e) => {
    const step = e.shiftKey ? 8 : 1;
    const key = { Home: 0, End: end, ArrowLeft: run.tick - step, ArrowRight: run.tick + step };
    if (!Object.hasOwn(key, e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    show(clamp(key[e.key], 0, end));
  };
  quantity.onchange = choose;
  compare.onchange = plot;
  $('#partsSheet').addEventListener('close', () => {
    if (!$('#partsSheet').open) cols = series = drawTable = undefined;
  });
  clock.onfocus = () => clock.select();
  clock.onchange = () => {
    const t = clock.valueAsNumber;
    if (Number.isFinite(t)) show(Measures.closest(run.poses, end, t));
    else cursor();
  };
  clock.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      clock.blur();
    }
  };
  keep.onclick = () => {
    if (saved) {
      clear();
      choose();
      drawFrame(false);
    } else {
      saved = Measures.capture(run, series[0]);
      source = new WeakSet([run]);
      status();
    }
    box.scrollIntoView({ block: 'nearest' });
  };
  return { open, select, begin, clear, get reference() { return reference(); }, get selected() { return series?.[0]?.probe; } };
})();
