// Paper coordinates are independent of zoom. A selected position stays fixed
// even if a moving body leaves it during playback.
const PaperView = (() => {
  const cam = Plate.camera,
    form = $('#locationForm'),
    dlg = $('#location'),
    drop = $('#dropType'),
    note = $('#coordinateNote');
  function center() {
    return Plate.worldPoint({ x: (460 - cam.x) / cam.zoom, y: (192 - cam.y) / cam.zoom });
  }
  function readout() {
    const on = $('#grid').getAttribute('aria-pressed') === 'true';
    note.hidden = !on && !cam.locked;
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
    cam.locked = lock;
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
    let p = run.sim ? Plate.paperPoint(run.at(Lab.watched) ?? run.sim) : home;
    cam.locked = false;
    cam.travel(p.x, p.y, home.z, () => {
      if (run.sim) {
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
    drop.querySelector('[value=rod]').hidden = !level.free;
    for (const opt of drop.options)
      if (['ball', 'pin', 'pulley'].includes(opt.value))
        opt.hidden = opt.disabled = !(level.free && !run.sim) || (opt.value === 'pulley' && level.plan);
    drop.value = Lab.tool ?? Editor.armed ?? '';
    if (drop.selectedIndex < 0 || drop.selectedOptions[0].disabled) drop.value = '';
    drop.onchange();
    const places = $('#places');
    places.replaceChildren();
    const add = (name, p, ball = false) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = name;
      button.onclick = () => {
        form.elements.x.value = round(p.x);
        form.elements.y.value = round(p.y + offset);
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
    for (const [i, p] of (level.pins ?? []).entries()) add('회전축 ' + (i + 1), p);
    for (const j of level.links ?? []) {
      const ends = j.a + '–' + j.b;
      if (j.axis != null) add('회전축 ' + ends, Assembly.between(...Assembly.ends(level, j), j.axis));
      if (j.kind === 'pulley') add('도르래 ' + ends, Assembly.wheel(level, j));
    }
    for (const m of run.world.motors) {
      const p = Motors.bearing(Assembly.design(level), run.world, m.target);
      if (p) add('모터 ' + m.id, p);
    }
    for (const { item, key } of Objects.list(run.world)) {
      if (Objects.keys.includes(key)) {
        const o = key === 'lines' ? Physics.pose(item, run.sim) : item;
        add(controlsFor(key, item).name + ' ' + item.id, Objects.bounds([{ item: o, key }]));
      }
    }
    dlg.showModal();
    form.elements.x.select();
  }
  drop.onchange = () => {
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
      const ok = ['ball', 'pin', 'pulley'].includes(k) ? Lab.place(k, p, null, true) : Editor.placeAt(k, p);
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
