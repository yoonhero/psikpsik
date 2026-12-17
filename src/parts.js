// The same index works as a selection aid on a crowded drawing and a
// measurement sheet at any point on the film.
const Parts = (() => {
  const sheet = $('#partsSheet'), index = $('#partsIndex');
  const search = $('#partsSearch'), filter = $('#partsFilter');
  function filterList() {
    const compact = (s) => s.replace(/\s/g, '').toUpperCase();
    const term = compact(filter.value);
    let count = 0;
    for (const item of index.querySelectorAll('button,.measurement')) {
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
  const coord = (p) => '(' + decimal(p.x) + ', ' + decimal(Measures.height(level, p)) + ') m';
  function gauge(id, s) {
    const j = id.startsWith('r') ? +id.slice(1) : A.get(level, id);
    if (Couplings.has(j)) {
      const v = Measures.axial(run, s, j);
      return v ? [axialForce(v.force), '길이 ' + decimal(v.length) + ' m'] : ['—', '연결 분리됨'];
    }
    if (j?.kind === 'gear') {
      const v = s.gears[id];
      return [speed(v), j.rack ? '변위 ' + decimal(v.travel) + ' m' : '회전각 ' + angle({ angle: v.turn })];
    }
    if (j?.kind === 'rope') {
      const c = s.cords?.[id];
      return c ? [decimal(c.tension) + ' N', c.slack > 0.0001 ? '여유 ' + decimal(c.slack) + ' m' : '장력 · ' + decimal(c.length) + ' m']
        : ['—', s.t ? '실 분리됨' : '장력 측정 전'];
    }
    const p = Measures.spin(run, s, j);
    return p ? [speed(p), '각도 ' + angle(p)] : ['—', '막대 분리됨'];
  }
  function row(name, details, id, point, probe) {
    const interactive = !!probe && !$('#historyPlot').hidden;
    const button = document.createElement(id != null || interactive ? 'button' : 'div');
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
      if (interactive) {
        button.type = 'button';
        button.dataset.plot = probe;
        button.title = name + ' 그래프 보기';
        button.setAttribute('aria-current', HistoryPlot.selected === probe);
        button.onclick = () => {
          HistoryPlot.select(probe);
          $('#partsBody').scrollTop = $('#historyPlot').scrollTop = 0;
        };
      }
    } else {
      button.type = 'button';
      button.dataset.pick = id;
      button.onclick = () => {
        sheet.close();
        if (typeof id === 'number') Editor.select([id]);
        else Lab.choose(id);
        if (point && !Plate.visible(point)) PaperView.go(point);
      };
    }
    index.append(button);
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
    index.replaceChildren();
    const time = 't = ' + s.t.toFixed(4) + ' s';
    note($('#historyPlot').hidden ? time : '부품을 눌러 고르세요. 시간을 쓰거나 그래프를 끌면 그 순간으로 돌아갑니다.');
    const measure = (probe, name, details) => row(name, details, null, null, probe);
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
    for (const g of level.gears) measure(g.id, C.name(g.id), [gauge(g.id, s).join(' · ')]);
    const bar = (id, name) => {
      const p = Measures.spin(run, s, id);
      if (p) measure(typeof id === 'number' ? 'r' + id : id.id, name, [angle(p) + ' · ' + speed(p)]);
    };
    for (const o of run.world.lines) if (o.kind === 'rod') bar(o.id, C.name(o.id));
    for (const j of level.links) if (j.kind === 'rod') bar(j, C.name(j.id));
    for (const p of run.points(s))
      measure(p.id, '공 ' + p.id, [coord(p), 'v = (' + decimal(p.vx) + ', ' + decimal(p.vy) + ') m/s']);
    for (const m of run.world.motors) {
      const p = s.motors[m.id];
      measure('m' + m.id, '모터 ' + m.id, [p ? decimal(p.torque) + ' N·m · ' + speed(p) : '측정 전']);
    }
    note('저장 범위는 시작부터 이 시점까지입니다. 각도는 수평 오른쪽에서 반시계 방향으로 잽니다.');
    if (!search.hidden) filterList();
  }
  function open() {
    if (run.sim && !paused) pauseAtCurrent();
    filter.value = '';
    search.hidden = true;
    index.replaceChildren();
    sheet.querySelector('h2').textContent = run.sim ? '측정표' : '조립 목록';
    $('#measureFile').hidden = !run.sim;
    $('#partsConnect').hidden = !!run.sim;
    $('#historyPlot').hidden = true;
    $('#keepReading').hidden = true;
    if (run.sim) {
      HistoryPlot.open(measures);
      measures(run.sim);
    }
    else editList();
    search.hidden = index.querySelectorAll('button,.measurement').length <= 12;
    if (!search.hidden) filterList();
    sheet.showModal();
    $('#partsBody').scrollTop = $('#historyPlot').scrollTop = $('#partsList').scrollTop = 0;
  }
  $('#partsBook').onclick = open;
  $('#partsConnect').onclick = () => {
    sheet.close();
    Connections.open(null, Lab.start, Lab.route);
  };
  $('#measureFile').textContent = '측정값 저장 (.csv)';
  $('#measureFile').onclick = () => {
    const file = new Blob([Measures.csv(run, HistoryPlot.reference)], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = 'psikpsik-' + run.tick + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  return { gauge, tension, axialForce };
})();
