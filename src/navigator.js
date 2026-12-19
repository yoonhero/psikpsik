// Paper coordinates are independent of zoom. A selected position stays fixed
// even if a moving body leaves it during playback.
const PaperView = (() => {
  const cam = Plate.camera,
    form = $('#locationForm'),
    dlg = $('#location'),
    drop = $('#dropType'),
    note = $('#coordinateNote');
  const { x, y, x2, y2 } = form.elements;
  const span = () => level.free && !run.sim &&
    (drop.value === 'rod' || drop.value === 'rope' || Object.hasOwn(Couplings.names, drop.value));
  const precise = (v) => +v.toFixed(7);
  let useEnd, endSet;
  function selectPoint(second) {
    useEnd = second;
    for (const button of form.querySelectorAll('.endMark'))
      button.setAttribute('aria-pressed', !!button.closest('#spanEnd') === second);
  }
  function endpoints() {
    if (!span()) return;
    if (!endSet) {
      x2.value = precise(+x.value + 2.4);
      y2.value = y.value;
    }
    const length = Math.hypot(x2.value - x.value, y2.value - y.value);
    $('#spanNote').textContent = '두 점 사이 ' + precise(length) + ' m · 아래 이름을 누르면 선택한 점이 맞춰집니다.';
  }
  for (const el of [x, y, x2, y2]) {
    const second = el === x2 || el === y2;
    el.onfocus = () => selectPoint(second);
    el.oninput = () => {
      if (second) endSet = true;
      endpoints();
    };
  }
  for (const button of form.querySelectorAll('.endMark'))
    button.onclick = () => selectPoint(!!button.closest('#spanEnd'));
  function center() {
    return Plate.worldPoint({ x: (460 - cam.x) / cam.zoom, y: (192 - cam.y) / cam.zoom });
  }
  function readout() {
    const on = $('#grid').getAttribute('aria-pressed') === 'true';
    // A pinch or pan locks playback too, but does not request a crosshair.
    note.hidden = !on && !(cam.locked && cam.showTarget);
    if (note.hidden) return;
    const p = center();
    const y = p.y + (level.plan ? 0 : Physics.radius);
    note.textContent = `x ${decimal(p.x)}　y ${decimal(y)} m`;
    note.classList.toggle('pinned', !!cam.locked);
  }
  function refresh() {
    if (phase !== 'workbench' && phase !== 'film') return;
    Editor.refresh();
    if (run.sim) drawFrame(false);
  }
  function go(p, lock = true) {
    if (Sky.visible && lock) Sky.detail();
    const pos = Plate.paperPoint(p);
    cam.locked = cam.showTarget = lock;
    cam.travel(pos.x, pos.y, cam.zoom, refresh);
  }
  function follow() {
    const p = run.at(Lab.watched);
    if (!p) return;
    go(p, false);
  }
  function home() {
    if (run.sim?.sky) {
      Sky.overview();
      return;
    }
    if (!level.free) {
      Workspace.fit();
      return;
    }
    const home = Plate.homePose();
    const frame = run.sim && !Assembly.frameAll(level);
    const p = frame ? Plate.paperPoint(run.at(Lab.watched) ?? run.sim) : home;
    cam.locked = false;
    cam.travel(p.x, p.y, home.z, () => {
      if (frame) {
        cam.auto = false;
        refresh();
      } else Workspace.fit();
    });
  }
  function open() {
    Workspace.close();
    if (run.sim && !paused) pauseAtCurrent();
    const p = Sky.visible ? run.at(Lab.watched) : center(),
      offset = level.plan ? 0 : Physics.radius;
    form.elements.x.value = round(p.x);
    const globe = Orbit.system(level, Physics.radius);
    const allowBelow = level.plan || run.sim?.sky || globe;
    const limit = globe ? Orbit.maxCoordinate : 1e6;
    form.elements.x.min = -limit;
    form.elements.x.max = form.elements.y.max = limit;
    form.elements.y.value = round(allowBelow ? p.y + offset : Math.max(0, p.y + offset));
    form.elements.y.min = allowBelow ? -limit : 0;
    $('#coordName').textContent = level.plan || run.sim?.sky ? '세로' : '높이';
    for (const opt of drop.options)
      if (['ball', 'pulley', 'rope', 'gear', ...Object.keys(Couplings.names)].includes(opt.value))
        opt.hidden = opt.disabled = !(level.free && !run.sim);
    drop.value = Lab.tool === 'motor' ? 'motors' : Lab.tool ?? Editor.placementTool ?? '';
    if (drop.selectedIndex < 0 || drop.selectedOptions[0].disabled) drop.value = '';
    endSet = false;
    if (span() && Lab.start) {
      x.value = precise(Lab.start.x);
      y.value = precise(Lab.start.y + offset);
    }
    x2.min = x.min;
    y2.min = y.min;
    x2.max = y2.max = limit;
    drop.onchange();
    const places = $('#places');
    places.replaceChildren();
    const add = (name, p, ball = false) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = name;
      button.onclick = () => {
        const second = span() && useEnd;
        (second ? x2 : x).value = precise(p.x);
        (second ? y2 : y).value = precise(p.y + offset);
        if (span()) {
          if (second) endSet = true;
          endpoints();
          selectPoint(true);
        }
        if (drop.value) return;
        if (ball && level.free && run.sim) {
          dlg.close();
          Lab.watch(p.id, true);
        } else form.requestSubmit();
      };
      places.append(button);
    };
    add('원점', { x: 0, y: -offset });
    if (globe?.satelliteMu) {
      const m = Orbit.moon(globe, run.sim?.t ?? 0);
      add('달 위 2 m', { x: m.x, y: m.y + Orbit.lunar + 2 });
    }
    for (const p of run.points()) add('공 ' + p.id, p, true);
    for (const p of level.pins ?? []) add('고정점 O' + p.id.slice(1), p);
    for (const g of level.gears ?? [])
      add(Connections.name(g.id), Gears.point(level, { gear: g.id, t: 0, angle: 0 }, run.sim));
    for (const w of Rigging.wheels(level, run.world, run.sim, run.points())) add('도르래 P' + w.id.slice(1), w);
    for (const j of level.links ?? []) {
      const ends = j.a + '–' + j.b;
      if (j.axis != null) add('회전축 ' + ends, Assembly.between(...Assembly.ends(level, j), j.axis));
      if (j.kind === 'pulley') add('도르래 ' + ends, Assembly.wheel(level, j));
    }
    for (const m of run.world.motors) {
      const p = Motors.bearing(Assembly.design(level), run.world, m.target, run.sim);
      if (p) add('모터 ' + m.id, p);
    }
    for (const { item, key } of Objects.list(run.world)) {
      if (Objects.keys.includes(key)) {
        const o = key === 'lines' ? Physics.pose(item, run.sim) : item;
        const name = controlsFor(key, item).name + ' ' + item.id;
        add(name, Objects.bounds([{ item: o, key }]));
        if (level.free && !run.sim && key === 'lines' && !o.bend) {
          const [a, b] = Objects.ends(o);
          add(name + ' 시작', a);
          if (o.pivot != null) add(name + ' 축', Hinges.at(o, o.pivot));
          add(name + ' 끝', b);
        }
      }
    }
    dlg.showModal();
    (span() && Lab.start ? x2 : x).select();
  }
  drop.onchange = () => {
    dlg.querySelector('h2').textContent = span() ?
      (Couplings.names[drop.value] || (drop.value === 'rod' ? '막대' : '실')) + '의 양 끝' : '좌표로 이동';
    $('#spanStart .endMark').hidden = $('#spanNote').hidden = $('#spanEnd').hidden = x2.disabled = y2.disabled = !span();
    $('#secondY').textContent = level.plan ? '세로' : '높이';
    selectPoint(span() && !!Lab.start && drop.value === Lab.tool);
    endpoints();
    form.querySelector('.solid').textContent = drop.value ? '여기에 놓기' : '이동';
    $('#coordName').textContent =
      level.plan || run.sim?.sky ? '세로' : drop.value === 'ball' ? '중심 높이' : '높이';
    $('#placeError').textContent = '';
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const x = +form.elements.x.value,
      y = +form.elements.y.value;
    const p = { x, y: y - (level.plan ? 0 : Physics.radius) };
    const k = drop.value;
    if (k) {
      const ok = span() ? Lab.placeSpan(k, p, { x: +x2.value, y: y2.value - (level.plan ? 0 : Physics.radius) })
        : level.free && !run.sim && ['ball', 'pin', 'pulley', 'gear'].includes(k)
          ? Lab.place(k, p, null, true) : Editor.placeAt(k, p);
      if (!ok) {
        $('#placeError').textContent = $('#notice').textContent;
        $('#notice').hidden = true;
        return;
      }
    } else Editor.select([]);
    dlg.close();
    go(p);
  };
  $('#locate').onclick = note.onclick = open;
  return { go, home, open, readout, follow };
})();
