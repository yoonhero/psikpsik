// The same index works as a selection aid on a crowded drawing and a
// measurement sheet at any point on the film.
const Parts = (() => {
  const sheet = $('#partsSheet'), index = $('#partsIndex');
  const search = $('#partsSearch'), filter = $('#partsFilter');
  const table = $('#valueTable'), list = $('#partsList'), file = $('#measureFile');
  let previous, cursor, rows, extraRows;
  function filterList() {
    const compact = (s) => s.replace(/\s/g, '').toUpperCase();
    const term = compact(filter.value);
    let count = 0;
    for (const item of index.querySelectorAll('button')) {
      item.hidden = !!term && !compact(item.textContent).includes(term);
      if (!item.hidden) count++;
    }
    $('#partsCount').textContent = count ? count + '개' : '결과 없음';
  }
  filter.oninput = filterList;
  const A = Assembly, C = Connections;
  const tension = (c) => c.slack > 0.0001 && !c.tension ? '느슨함 · 0 N' : '장력 ' + decimal(c.tension) + ' N';
  const axialForce = (f) => !Number.isFinite(f) ? '측정 전' :
    Math.abs(f) < 0.0005 ? '0 N' : (f > 0 ? '당김 ' : '밀림 ') + decimal(Math.abs(f)) + ' N';
  const angle = (p) => decimal(p.angle * 180 / Math.PI) + '°';
  const speed = (p) => decimal(p.speed) + ' rad/s';
  function coord(p, km = false) {
    const y = Measures.height(level, p);
    const value = (n) => km ? TraceChart.number(n / 1000, Math.abs(n) < 1000 ? 5 : 3) : decimal(n);
    return '(' + value(p.x) + ', ' + value(y) + (km ? ') km' : ') m');
  }
  function name(id) {
    if (id.startsWith('r')) return '막대 ' + id.slice(1);
    if (id.startsWith('m')) return '모터 ' + id.slice(1);
    if (id.startsWith('s')) return '모래 ' + id.slice(1);
    if (id.startsWith('w')) return '도르래 P' + id.slice(1);
    if (id.startsWith('p')) return '고정점 O' + id.slice(1);
    if (A.node(level, id)) return '공 ' + id;
    return C.name(id);
  }
  function gauge(id, s) {
    if (id.startsWith('s')) {
      const p = Measures.sand(s, +id.slice(1));
      return p ? [p.count + '개', '질량중심 ' + coord(p)] : ['—', '알갱이 없음'];
    }
    if (id.startsWith('m')) {
      const motor = s.motors[+id.slice(1)];
      return motor ? [decimal(motor.torque) + ' N·m', speed(motor)] : ['—', '측정 전'];
    }
    const j = id.startsWith('r') ? +id.slice(1) : A.get(level, id);
    if (Couplings.has(j)) {
      const v = Measures.axial(run, s, j);
      return v ? [axialForce(v.force), '길이 ' + decimal(v.length) + ' m'] : ['—', '연결 분리됨'];
    }
    if (j?.kind === 'gear') {
      const v = s.gears[id];
      return [speed(v), j.rack ? '변위 ' + decimal(v.travel) + ' m' : '회전각 ' + angle({ angle: v.turn })];
    }
    if (j?.kind === 'wheel') {
      const p = Measures.wheel(run, s, j);
      if (!p) return ['—', '도르래 분리됨'];
      const link = A.attached(level, id).find((q) => q.kind === 'rope');
      const c = s.cords?.[link?.id];
      const pos = (level.plan ? '축 세로 ' : '축 높이 ') + decimal(Measures.height(level, p)) + ' m';
      return link ? [c ? tension(c) : '—', C.name(link.id) + ' · ' + pos] : [pos, '반지름 ' + decimal(p.r) + ' m'];
    }
    if (j?.kind === 'rope') {
      const c = s.cords?.[id];
      return c ? [tension(c), c.slack > 0.0001 ? '여유 ' + decimal(c.slack) + ' m' : '길이 ' + decimal(c.length) + ' m']
        : ['—', s.t ? '실 분리됨' : '장력 측정 전'];
    }
    const p = Measures.spin(run, s, j);
    return p ? [speed(p), '각도 ' + angle(p)] : ['—', '막대 분리됨'];
  }
  function row(name, details, id, point, probe) {
    const button = document.createElement('button');
    button.type = 'button';
    const title = document.createElement('b');
    title.textContent = name;
    const label = document.createElement('small');
    for (const text of details) {
      const span = document.createElement('span');
      span.textContent = text;
      label.append(span);
    }
    button.append(title, label);
    if (id == null) {
      button.className = 'measurement';
      button.dataset.plot = probe;
      button.title = name + ' 그래프 보기';
      button.setAttribute('aria-current', HistoryPlot.selected === probe);
      if (HistoryPlot.compared === probe) button.dataset.compared = 'true';
      button.onclick = () => HistoryPlot.select(probe);
    } else {
      button.dataset.pick = id;
      button.onclick = () => {
        sheet.close();
        if (typeof id === 'number') Editor.select([id]);
        else Lab.choose(id);
        if (point && !Plate.visible(point)) PaperView.go(point);
      };
    }
    index.append(button);
    return button;
  }
  function note(text) {
    const p = document.createElement('p');
    p.textContent = text;
    index.append(p);
  }
  function editList() {
    note('목록에서 부품을 고르면 도판에서 위치와 연결을 바꿀 수 있습니다.');
    for (const b of level.balls)
      row('공 ' + b.id, [b.m + ' kg · ' + coord(b) + (b.mount ? ' · ' + C.label(b.mount) : b.fixed ? ' · 고정' :
        b.guide != null ? ' · 가이드 ' + b.guide + '°' : '')], b.id, b);
    for (const g of level.gears)
      row(C.name(g.id), [g.teeth + '개 · ' + g.mass + ' kg · ' + coord(g)], g.id, g);
    for (const o of run.world.lines) {
      const ends = Objects.ends(o);
      const mount = o.parent != null ? C.label({ rod: o.parent, t: o.seat }) + '에 연결'
        : o.kind !== 'rod' ? '고정' : o.pivot == null ? '자유' : '축 ' + round(o.pivot * 100) + '%';
      row(C.name(o.id), [decimal(delta(...ends)) + ' m · ' + mount], o.id, A.between(...ends, 0.5));
    }
    for (const p of level.pins) row(C.label(p), [coord(p)], p.id, p);
    for (const w of Rigging.wheels(level, run.world)) {
      const owner = !w.hub ? '고정' : w.hub.rod ? C.label(w.hub) : '공 ' + w.hub;
      row(C.label(w), [owner + ' · r ' + decimal(w.r) + ' m · ' + coord(w)], w.id, w);
    }
    for (const j of level.links) {
      const p = Rigging.point(level, run.world, j.a);
      if (j.kind === 'rope' || Couplings.has(j)) row(C.name(j.id), [C.caption(j)], j.id, p);
      else if (j.kind === 'rod')
        row(C.name(j.id), [decimal(delta(...A.ends(level, j))) + ' m' + (j.axis != null ? ' · 축 ' + round(j.axis * 100) + '%' : '')], j.id, p);
      else row('고정 도르래', [j.a + '–' + j.b + ' · 수직 가이드'], j.id, A.wheel(level, j));
    }
    for (const m of run.world.motors)
      row('모터 ' + m.id, [C.name(m.target) + ' · ' + (m.enabled ? m.spin + '°/s' : '꺼짐')], m.id, Motors.bearing(level, run.world, m.target));
    for (const { item, key } of Objects.list(run.world)) {
      if (key === 'lines' || Objects.stripKey(key)) continue;
      const p = Objects.bounds([{ item, key }]);
      row(config(key).name + ' ' + item.id, [coord(p)], item.id, p);
    }
    if (!index.querySelector('button')) note('아래 조립 도구로 공과 막대를 먼저 놓아 보세요.');
  }
  function measures(s) {
    const rebuild = !rows || cursor !== s.cursor;
    if (rebuild) {
      cursor = s.cursor;
      rows = new Map();
      extraRows = HistoryPlot.details();
      index.replaceChildren();
    }
    previous = s;
    textValue($('#tableTime'), 't = ' + s.t.toFixed(4) + ' s');
    // Preserve focus and scroll while the clock moves. Rows only change
    // identity at an edit in the experiment's recorded device history.
    const single = extraRows.length > 0;
    function measure(probe, name, details) {
      const values = HistoryPlot.tableValues(probe, s);
      if (values) details = values.length === 1 && details.length === 2 && !single ? [details[0], ...values] : values;
      if (rebuild) {
        const button = row(name, details, null, null, probe);
        rows.set(probe, button.querySelector('small'));
      } else {
        const cells = rows.get(probe).children;
        details.forEach((value, i) => textValue(cells[i], value));
      }
    }
    for (const j of level.links) {
      if (Couplings.has(j)) {
        const v = Measures.axial(run, s, j);
        measure(j.id, C.name(j.id), [C.caption(j), v ? axialForce(v.force) + ' · ' + decimal(v.length) + ' m' : '분리됨']);
        continue;
      }
      if (j.kind !== 'rope') continue;
      const c = s.cords?.[j.id];
      const details = [C.caption(j)];
      if (c) details.push(tension(c) + ' · 여유 ' + decimal(c.slack) + ' m');
      else details.push(s.t ? '분리됨' : '측정 전');
      measure(j.id, C.name(j.id), details);
    }
    for (const w of level.wheels) measure(w.id, name(w.id), gauge(w.id, s).reverse());
    for (const g of level.gears) measure(g.id, C.name(g.id), ['각속도 ' + gauge(g.id, s).join(' · ')]);
    const bar = (id, name) => {
      const p = Measures.spin(run, s, id);
      if (p) measure(typeof id === 'number' ? 'r' + id : id.id, name, ['각도 ' + angle(p) + ' · 각속도 ' + speed(p)]);
    };
    for (const o of run.world.lines) if (o.kind === 'rod') bar(o.id, C.name(o.id));
    for (const j of level.links) if (j.kind === 'rod') bar(j, C.name(j.id));
    for (const p of run.points(s))
      measure(p.id, '공 ' + p.id, ['위치 ' + coord(p, run.poses[run.end].sky?.id === p.id), '속력 ' + Flight.speed(Math.hypot(p.vx, p.vy))]);
    for (const stroke of run.world.sand) if (!stroke.fixed) {
      const id = 's' + stroke.id;
      const p = Measures.sand(s, stroke.id);
      measure(id, name(id), p ? [p.count + '개 · ' + TraceChart.number(p.mass) + ' kg', '질량중심 ' + coord(p)]
        : ['알갱이 없음', '—']);
    }
    for (const m of run.world.motors) {
      const p = s.motors[m.id];
      measure('m' + m.id, '모터 ' + m.id, [p ? '토크 ' + decimal(p.torque) + ' N·m · ' + speed(p) : '측정 전']);
    }
    if (rebuild) {
      // Put the two traces side by side in the list, even on a machine
      // with dozens of devices. Keep the order fixed while playing.
      for (const key of [HistoryPlot.compared, HistoryPlot.selected]) {
        const row = rows.get(key)?.parentElement;
        if (row) index.prepend(row);
      }
      for (const item of extraRows) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.quantity = item.key;
        button.textContent = item.title;
        button.title = item.title + ' 그래프 보기';
        item.value = document.createElement('span');
        button.append(item.value);
        button.onclick = () => HistoryPlot.selectQuantity(item.key);
        index.append(button);
      }
      if (HistoryPlot.selected?.startsWith('s'))
        note('점은 모래의 질량중심입니다. 가로 폭은 가장 왼쪽과 오른쪽 알갱이의 바깥쪽 끝 사이 거리입니다.');
      else if (HistoryPlot.selected?.startsWith('j') && A.get(level, HistoryPlot.selected)?.kind === 'rope')
        note('실이 느슨하면 장력은 0입니다. 다시 팽팽해지는 순간의 장력은 한 계산 간격의 평균입니다.');
      else if (single && run.at(HistoryPlot.selected, s))
        note('속도는 오른쪽과 위쪽이 양수입니다. 속력은 방향과 관계없이 0 이상입니다.');
    }
    for (const item of extraRows) textValue(item.value, item.read(s));
    if (!search.hidden) filterList();
  }
  function showTable(show) {
    if (show === !table.hidden) return;
    table.hidden = !show;
    $('#measureList').setAttribute('aria-pressed', show);
    $('#measureGraph').setAttribute('aria-pressed', !show);
    if (show) {
      if (!paused) pauseAtCurrent();
      table.append(list);
      filter.value = '';
      search.hidden = true;
      rows = null;
      measures(run.sim);
      search.hidden = rows.size <= 12;
      if (!search.hidden) filterList();
      list.scrollTop = 0;
    } else {
      $('#partsBody').append(list);
      rows = previous = extraRows = null;
    }
  }
  function updateTable(s) {
    if (!table.hidden && s !== previous) measures(s);
  }
  function open() {
    filter.value = '';
    index.replaceChildren();
    editList();
    search.hidden = index.querySelectorAll('button').length <= 12;
    if (!search.hidden) filterList();
    sheet.showModal();
    $('#partsBody').scrollTop = $('#partsList').scrollTop = 0;
  }
  function heading() {
    const analyzing = HistoryPlot.active;
    const button = $('#partsBook');
    icon(button.querySelector('i'), analyzing ? 'close' : run.sim ? 'graph' : 'list');
    button.querySelector('span').textContent = analyzing ? '분석 닫기' : run.sim ? '운동 분석' : '조립 목록';
    button.setAttribute('aria-controls', run.sim ? 'historyPlot' : 'partsSheet');
    button.setAttribute('aria-expanded', analyzing);
    button.setAttribute('aria-haspopup', run.sim ? 'false' : 'dialog');
    $('#analysisViews').hidden = !analyzing;
  }
  function analyze() {
    if (HistoryPlot.active) return HistoryPlot.close();
    if (!run.sim) return open();
    if (!HistoryPlot.open()) Editor.notice('이 장면에는 측정할 물체가 없습니다.');
  }
  $('#partsBook').onclick = $('#liveHead').onclick = analyze;
  $('#measureList').onclick = () => showTable(true);
  $('#measureGraph').onclick = () => {
    if (table.hidden) return;
    showTable(false);
    HistoryPlot.redraw();
  };
  $('#partsConnect').onclick = () => {
    sheet.close();
    Connections.open(null, Lab.start, Lab.route);
  };
  file.onclick = () => {
    if (!paused) pauseAtCurrent();
    const file = new Blob([Measures.csv(run, HistoryPlot.reference)], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = 'psikpsik-' + run.tick + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  return { gauge, tension, axialForce, name, heading, analyze, showTable, updateTable };
})();
