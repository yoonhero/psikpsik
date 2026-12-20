// The drawing, transport and plot share a single experiment and playhead.
// The optional table is just a snapshot and object picker.
const HistoryPlot = (() => {
  const box = $('#historyPlot'), svg = $('#measurePlot');
  const part = $('#measurePart'), quantity = $('#measureQuantity'), compare = $('#measureCompare');
  const clock = $('#plotNow'), keep = $('#keepReading'), info = $('#plotReference');
  const zoom = $('#plotZoom');
  let cols, series, quantityByPart, chart, end = 0, windowRange;
  let saved, source, previousView, flight;
  const choices = new WeakMap();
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
    textValue(keep, saved ? '기준 지우기' : '기준 저장');
    keep.title = saved ? '비교 기준 지우기' : '선택한 물리량을 다음 실험과 비교';
    keep.disabled = !saved && !run.tick;
    info.hidden = !saved;
    if (!saved) return;
    const at = decimal(saved.samples.at(-1).t) + ' s';
    const label = saved.name + ' · ' + saved.quantity;
    if (!reference()) {
      textValue(info, label + ' · ' + at + '까지 다음 실험과 비교');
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
  // Use one scale for both curves, the readout and the corresponding
  // table rows. Keep the stored samples and CSV in metres and seconds.
  function inFlight() {
    const sky = run.poses[run.end].sky;
    return !!sky && !sky.ink && series.some((c) => c.probe === sky.id);
  }
  const kilo = (c) => flight && (c.unit === 'm' || c.unit === 'm/s');
  const unit = (c) => (kilo(c) ? 'k' : '') + c.unit;
  const scaled = (c, v) => kilo(c) ? v / 1000 : v;
  const number = (c, v) => TraceChart.number(v, kilo(c) && (c.unit === 'm/s' || Math.abs(v) < 1) ? 5 : 3);
  function reading(c, v) {
    return Number.isFinite(v) ? number(c, scaled(c, v)) + ' ' + unit(c) : '—';
  }
  // The table must agree with the chart, e.g. when a signed velocity
  // component has been chosen instead of the magnitude of velocity.
  function tableValues(probe, s) {
    const c = quantityByPart?.get(probe);
    if (!c) return;
    const value = (c.label ?? c.quantity) + ' ' + reading(c, c.read(s));
    if (probe === series[0].probe && compare.value === 'base')
      return ['이전 실험 ' + reading(series[1], series[1].read(s)), value];
    return [value];
  }
  // For a single probe, fill the rest of the table with its other
  // quantities. Every value is also a shortcut to that curve.
  function details() {
    if (part.options.length !== 1) return [];
    return cols.filter((c) => c.key !== quantity.value).map((c) => ({
      key: c.key, title: c.label ?? c.quantity, read: (s) => reading(c, c.read(s)),
    }));
  }
  function cursor() {
    const s = run.sim;
    if (document.activeElement !== clock) clock.value = s.t.toFixed(4);
    clock.style.width = Math.max(6.8, clock.value.length + 0.6) + 'ch';
    const values = series.map((c) => c.read(s));
    chart.cursor(s.t, values.map((v, i) => scaled(series[i], v)));
    const labels = series.map((c, i) => {
      const v = values[i];
      const value = reading(c, v);
      textValue($(i ? '#plotSecond' : '#plotFirst'), value);
      return c.name + ' ' + c.quantity + ' ' + value;
    });
    $('#plotSecond').hidden = series.length < 2;
    svg.setAttribute('aria-valuenow', s.t);
    svg.setAttribute('aria-valuetext', [s.t.toFixed(4) + ' s', ...labels].join(' · '));
    status();
  }
  function paint() {
    end = run.end;
    if (windowRange && (run.tick < windowRange[0] || run.tick > windowRange[1]))
      windowRange = Measures.interval(run.poses, end, run.tick);
    const [start, stop] = windowRange ?? [0, end];
    clock.max = run.poses[end].t.toFixed(4);
    svg.setAttribute('aria-valuemin', run.poses[start].t);
    svg.setAttribute('aria-valuemax', run.poses[stop].t);
    chart = TraceChart.draw(run.poses, series, start, stop);
    const empty = $('#plotEmpty');
    empty.hidden = !!end && !!chart.min;
    textValue(empty, !end ? '재생하면 그래프가 그려집니다.' : '이 구간에는 측정값이 없습니다.');
    zoom.disabled = end < 6;
    zoom.setAttribute('aria-pressed', !!windowRange);
    textValue(zoom, windowRange ? '전체 보기' : '구간 확대');
    for (const [id, point] of [['#plotMin', chart.min], ['#plotMax', chart.max]]) {
      const button = $(id);
      button.disabled = !point;
      textValue(button.querySelector('b'), point ? number(series[0], point.v) : '—');
      button.onclick = point ? () => show(point.i) : null;
      button.title = point ? series[0].name + ' ' + (series[0].label ?? series[0].quantity) + ' ' +
        button.textContent + ' ' + unit(series[0]) + ' · ' + point.t.toFixed(4) + ' s로 이동' : '';
    }
    cursor();
  }
  function sync() {
    if (box.hidden || !series || !chart) return;
    if (inFlight() !== flight) plot();
    if (!$('#valueTable').hidden) return Parts.updateTable(run.sim);
    // Reuse the ink during a scrub. When new data arrives, the timestamp,
    // last point of the curve and readout must advance on the same frame.
    const outside = windowRange && (run.tick < windowRange[0] || run.tick > windowRange[1]);
    if (outside || run.end !== end) paint();
    else cursor();
  }
  function plot() {
    series = [quantity.value, compare.value].filter(Boolean).map((key) => key === 'base'
      ? { name: '기준', quantity: saved.quantity, unit: saved.unit, read: (s) => Measures.sample(saved, s)?.v }
      : cols.find((c) => c.key === key));
    flight = inFlight();
    for (const option of quantity.options) {
      const c = cols.find((c) => c.key === option.value);
      textValue(option, (c.label ?? c.quantity) + ' (' + unit(c) + ')');
    }
    // Recorded poses are immutable during analysis. Cache expensive
    // quantities for just the displayed traces, including missing values.
    series = series.map((c) => {
      const values = [];
      return { ...c, sample: (s, i) => values[i] ??= scaled(c, c.read(s) ?? NaN) };
    });
    const [main] = series;
    choices.get(run).byPart.set(main.probe, { key: main.key, second: compare.value });
    quantityByPart = new Map(cols
      .filter((c) => !c.link && c.quantity === main.quantity && c.unit === main.unit)
      .map((c) => [c.probe, c]));
    quantityByPart.set(main.probe, main);
    paint();
  }
  function choose(second) {
    const selected = cols.find((c) => c.key === quantity.value);
    compare.replaceChildren(new Option('＋ 비교', ''));
    if (Measures.matches(selected, reference())) compare.append(new Option('이전 실험', 'base', false, true));
    for (const c of cols) {
      if (c.link || c.key === (selected.link ?? selected.key) ||
          c.quantity !== selected.quantity || c.unit !== selected.unit) continue;
      compare.append(new Option(c.name, c.key));
      // Changing from e.g. velocity to height should keep comparing A and B.
      if (second == null && series?.[1]?.probe === c.probe) second = c.key;
    }
    if (second != null && [...compare.options].some((o) => o.value === second)) compare.value = second;
    $('#compareLabel').hidden = compare.options.length < 2;
    plot();
  }
  function prefer(c) {
    if (c.probe.startsWith('s'))
      return c.quantity === (level.plan || run.design.fans.length ? '중심 가로 위치' : '중심 높이');
    return ['장력', '각속도', '축력', '토크', '속력', '축 높이', '축 세로 위치'].includes(c.quantity);
  }
  function select(probe) {
    const values = cols.filter((c) => c.probe === probe);
    if (!values.length) return;
    Parts.showTable(false);
    if (probe === series?.[0]?.probe) return paint();
    const swap = probe === series?.[1]?.probe;
    const other = swap ? series[0].link ?? series[0].key : undefined;
    part.value = probe;
    quantity.replaceChildren(...values.map((c) => new Option(c.label ?? c.quantity, c.key)));
    const last = choices.get(run).byPart.get(probe);
    const first = quantityByPart?.get(probe) ?? values.find((c) => c.key === last?.key) ??
      values.find((c) => Measures.matches(c, saved)) ??
      values.find(prefer) ?? values[0];
    quantity.value = first.key;
    choose(other ?? (last?.key === first.key ? last.second : undefined));
    Lab.watch(probe, true, false);
  }
  function open() {
    if (run.inkSource) return false;
    // A rewind can precede a motor fitted later in this recording.
    // Leave future samples accessible on the graph. CSV stops at the cursor.
    cols = Measures.columns(run, run.log.length);
    if (!cols.length) return false;
    const active = Lab.observed ?? Lab.watched;
    Workspace.close();
    if ($('#workbench').classList.contains('focused')) Workspace.focus();
    Editor.clearSelection();
    if (!choices.has(run)) choices.set(run, { byPart: new Map() });
    const range = choices.get(run).range;
    if (range && range[0] <= run.tick && run.tick <= range[1] && range[1] <= run.end)
      windowRange = range;
    const names = new Map(cols.map((c) => [c.probe, c.name]));
    part.replaceChildren(...[...names].map(([id, name]) => new Option(name, id)));
    box.hidden = false;
    $('#workbench').classList.add('analyzing');
    Parts.heading();
    // A pinch used for assembly can put a hanging weight underneath the
    // chart. Frame the rig in the smaller drawing and restore that close-up
    // when leaving analysis, even if the user goes straight back to edit.
    if (!run.sim.sky && Rigging.hasApparatus({ level, world: run.world })) {
      const { x, y, zoom, locked, showTarget, atHome, auto } = Plate.camera;
      if (!atHome || locked) previousView = { x, y, zoom, locked, showTarget, atHome, auto };
      Plate.viewport();
      Plate.camera.fit();
      Plate.fitStart();
    }
    select(names.has(active) ? active : cols[0].probe);
    return true;
  }
  function close() {
    if (box.hidden) return;
    Parts.showTable(false);
    box.hidden = true;
    $('#workbench').classList.remove('analyzing');
    Plate.viewport();
    if (previousView && !run.sim.sky) {
      Plate.camera.cancelMove();
      Object.assign(Plate.camera, previousView);
      Plate.camera.paint();
    } else if (Plate.camera.atHome && !Plate.camera.locked && !run.sim.sky) {
      Plate.camera.fit();
      Plate.fitStart();
    }
    previousView = null;
    Parts.heading();
    choices.get(run).range = windowRange;
    windowRange = cols = series = quantityByPart = chart = null;
    Editor.refresh();
    drawFrame(false);
    if (box.contains(document.activeElement)) $('#partsBook').focus({ preventScroll: true });
  }
  function show(tick) {
    if (!paused) pauseAtCurrent();
    if (tick === run.tick) return cursor();
    seek(tick);
  }
  zoom.onclick = () => {
    if (!paused) pauseAtCurrent();
    end = run.end;
    windowRange = windowRange ? null : Measures.interval(run.poses, end, run.tick);
    paint();
  };
  new ResizeObserver(() => {
    if (!box.hidden && series && $('#valueTable').hidden) paint();
  }).observe(svg);
  function point(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    show(Measures.closest(run.poses, end, chart.time(p.x)));
  }
  svg.onpointerdown = (e) => {
    if (e.button || !e.isPrimary) return;
    if (!paused) pauseAtCurrent();
    // A touch drag does not generate the click that usually focuses a
    // slider. Arrow keys should continue from the frame just picked.
    svg.focus({ preventScroll: true });
    svg.setPointerCapture(e.pointerId);
    point(e);
  };
  svg.onpointermove = svg.onpointerup = (e) => {
    if (svg.hasPointerCapture(e.pointerId)) point(e);
  };
  svg.onkeydown = (e) => {
    const step = e.shiftKey ? 8 : 1;
    const [start, stop] = windowRange ?? [0, end];
    const key = { Home: start, End: stop, ArrowLeft: run.tick - step, ArrowRight: run.tick + step };
    if (!Object.hasOwn(key, e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    show(clamp(key[e.key], start, stop));
  };
  part.onchange = () => select(part.value);
  function selectQuantity(key) {
    Parts.showTable(false);
    quantity.value = key;
    choose();
    Editor.refresh();
    drawFrame(false);
  }
  quantity.onchange = () => selectQuantity(quantity.value);
  compare.onchange = () => {
    plot();
    Editor.refresh();
    drawFrame(false);
  };
  clock.onfocus = () => {
    if (!paused) pauseAtCurrent();
    clock.select();
  };
  clock.onchange = () => {
    const t = clock.valueAsNumber;
    if (Number.isFinite(t)) show(Measures.closest(run.poses, end, t));
    clock.value = run.sim.t.toFixed(4);
  };
  clock.onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      // Do not seek to the rounded text of a high-precision frame.
      clock.value = run.sim.t.toFixed(4);
      clock.blur();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      clock.blur();
    }
  };
  keep.onclick = () => {
    if (!paused) pauseAtCurrent();
    if (saved) {
      clear();
      choose();
      drawFrame(false);
    } else {
      saved = Measures.capture(run, series[0]);
      source = new WeakSet([run]);
      status();
    }
  };
  return {
    open, close, select, selectQuantity, begin, clear, sync, tableValues, details, redraw: paint,
    get active() { return !box.hidden; },
    get reference() { return reference(); },
    get selected() { return series?.[0]?.probe; },
    get compared() { return series?.[1]?.probe; },
  };
})();
