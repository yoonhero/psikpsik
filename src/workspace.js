// Commands shared by the worksheet and the free workbench.
const Workspace = (() => {
  const workbench = $('#workbench'),
    panel = $('#menuPanel'),
    menu = $('#menu'),
    tray = $('#tray'),
    toolbox = $('#toolbox'),
    trayMore = $('#trayMore');
  let previousTrace = null;
  // Both toolboxes reuse the same buttons and pointer handlers. The whole
  // tray folds away for assembly. On small exam sheets keep the core tools visible.
  const expanded = (button) => button.getAttribute('aria-expanded') === 'true';
  function tools(assembly) {
    hideTools();
    tray.classList.toggle('drawer', assembly);
    tray.hidden = assembly;
  }
  function hideTools() {
    tray.classList.remove('lifting');
    for (const button of [toolbox, trayMore]) {
      if (!expanded(button)) continue;
      if (tray.contains(document.activeElement)) button.focus({ preventScroll: true });
      if (button === toolbox) tray.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    }
  }
  for (const button of [toolbox, trayMore]) {
    button.onclick = (e) => {
      const open = !expanded(button);
      close();
      if (!open) return;
      tray.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      if (!e.detail) {
        const target = $('#' + button.getAttribute('aria-controls'));
        target.querySelector('button').focus({ preventScroll: true });
      }
    };
  }
  function close() {
    hideTools();
    panel.hidden = true;
    menu.setAttribute('aria-expanded', 'false');
    $('#rates').hidden = true;
    $('#speed').setAttribute('aria-expanded', 'false');
    Inspector.close();
  }
  function reset() {
    close();
    HistoryPlot.clear();
    $('#grid').setAttribute('aria-pressed', 'false');
    workbench.classList.remove('focused');
    $('#focus').setAttribute('aria-pressed', 'false');
    icon($('#focus'), 'expand', '그림 크게 보기 (F)');
    history(null);
  }
  function history(trace) {
    previousTrace = trace;
    $('#labTrace').hidden = $('#previousTrace').hidden = !trace;
    $('#labTrace').setAttribute('aria-pressed', 'false');
    $('#previousTrace').setAttribute('aria-pressed', 'false');
  }
  function showTrace() {
    const b = $('#previousTrace');
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', on);
    $('#labTrace').setAttribute('aria-pressed', on);
    Plate.previousPath(on ? previousTrace : null);
    close();
  }
  function fit() {
    Plate.camera.fit();
    if (level.free && (!run.sim || Assembly.frameAll(level))) Plate.fitStart();
    Plate.clearGuide();
    Editor.refresh();
    if (run.sim) drawFrame();
  }
  function zoom(factor) {
    Plate.camera.setZoom(factor);
    Plate.clearGuide();
    Editor.refresh();
  }
  function svgNarrow() {
    return $('#diagram').clientWidth <= 700 && window.innerHeight > window.innerWidth;
  }
  function focus() {
    const on = workbench.classList.toggle('focused');
    $('#focus').setAttribute('aria-pressed', on);
    icon($('#focus'), on ? 'shrink' : 'expand', on ? '문제로 돌아가기 (F)' : '그림 크게 보기 (F)');
    window.scrollTo(0, 0);
    fit();
    if (on && svgNarrow()) {
      Plate.magnify(Objects.list(run.world, run.tick).filter(({ item }) => Editor.ids.has(item.id)));
      Editor.refresh();
      Editor.notice('빈 곳을 끌어 이동 · 두 손가락으로 확대');
    }
  }
  function grid() {
    if (Sky.visible) Sky.detail();
    const on = $('#grid').getAttribute('aria-pressed') !== 'true';
    $('#grid').setAttribute('aria-pressed', on);
    Plate.grid(on);
    PaperView.readout();
    if (on) Editor.notice('0.5 m 모눈에 맞춥니다');
  }
  function openDialog(id) {
    if (phase === 'film' && !paused) pauseAtCurrent();
    if (id === '#help')
      $('#help h2').textContent = phase !== 'cover' && level.free ? '자유 실험' : '응시 요령';
    close();
    $(id).showModal();
  }
  function collectionKey() {
    return level.free ? 'paper-lab-machines' : 'paper-physics-machines-' + index;
  }
  let entries;
  function save() {
    try {
      localStorage.setItem(collectionKey(), JSON.stringify(entries));
      return true;
    } catch {
      $('#saveMessage').textContent = '이 브라우저에서 저장할 수 없습니다.';
      return false;
    }
  }
  function loadEntry(entry) {
    $('#shelf').close();
    prepareEdit();
    if (level.free && run.sim) revise(run.world);
    const before = run.snapshot();
    const layout = structuredClone(entry.world);
    const conflict = level.free
      ? Physics.layoutError(entry.level, layout)
      : ['lines', 'springs'].some((k) => layout[k].some((o) => run.blocked(k, o))) &&
        '공과 겹칩니다. 다른 시점에서 불러오세요.';
    if (conflict) {
      Editor.notice(conflict, true);
      return;
    }
    if (run.sim) {
      const newIDs = new Map();
      for (const entry of Objects.list(layout)) {
        if (Objects.stripKey(entry.key)) {
          const fresh = run.nextId++;
          for (let j = entry.item.a; j < entry.item.b; j++)
            layout[entry.key][j] = { id: fresh, strength: entry.item.strength };
        } else {
          newIDs.set(entry.item.id, run.nextId);
          entry.item.id = run.nextId++;
        }
      }
      for (const m of layout.motors) {
        m.id = run.nextId++;
        if (typeof m.target === 'number') m.target = newIDs.get(m.target);
      }
    }
    run.remember(before);
    Object.assign(run.world, layout);
    if (!run.sim) run.kick = entry.kick ?? null;
    if (level.free) {
      Editor.clearSelection();
      history(null);
      HistoryPlot.clear();
      Object.assign(level, structuredClone(entry.level));
      Lab.replot();
      Plate.camera.fit();
      Plate.fitStart();
    }
    run.nextId = Math.max(run.nextId, entry.nextId);
    run.change();
    Editor.select([]);
    if (run.sim) pauseAtCurrent();
    Editor.notice(entry.name + ' 불러옴');
  }
  const addMode = $('#addMode');
  function addEntry(entry) {
    if (!Orbit.system(level, Physics.radius) && entry.level.balls.some((b) => b.v > Assembly.flatSpeedLimit)) {
      $('#shelf').close();
      Editor.notice('이 도판에서는 처음 속력을 ' + Assembly.flatSpeedLimit + ' m/s 이하로 맞춰 주세요.', true);
      return;
    }
    const added = Rigging.append(level, run.world, run.nextId, entry);
    if (!added) return;
    const keepsField = level.induction && entry.level.induction;
    $('#shelf').close();
    if (Lab.commit(added.scene, null, true, added.layout)) {
      run.nextId = added.nextId;
      Editor.notice(entry.name + ' 추가' + (keepsField ? ' · 기존 자기장 유지' : ''));
    }
  }
  function setAddition(on) {
    addMode.setAttribute('aria-pressed', on);
    $('#addHint').hidden = !on;
  }
  addMode.onclick = () => setAddition(addMode.getAttribute('aria-pressed') !== 'true');
  function list() {
    const container = $('#drawings');
    container.replaceChildren();
    for (const [i, entry] of entries.entries()) {
      const row = document.createElement('div');
      const use = document.createElement('button'),
        total = document.createElement('small'),
        erase = document.createElement('button');
      use.textContent = entry.name;
      use.title = '불러오기';
      total.textContent = level.free
        ? '공 ' + entry.level.balls.length + ' · 연결 ' + entry.level.links.length +
          (entry.level.wheels?.length ? ' · 도르래 ' + entry.level.wheels.length : '')
        : Objects.list(entry.world).length + (entry.kick ? 1 : 0) + '개';
      use.onclick = () => loadEntry(entry);
      icon(erase, 'trash', '저장한 배치 삭제');
      erase.onclick = () => {
        if (!erase.dataset.confirm) {
          erase.dataset.confirm = 1;
          erase.textContent = '삭제';
          erase.removeAttribute('data-icon');
          return;
        }
        entries.splice(i, 1);
        save();
        list();
      };
      row.append(use, total);
      if (level.free && !run.sim && entry.level?.free && (entry.level.balls.length || Rigging.hasApparatus(entry))) {
        const add = document.createElement('button');
        add.textContent = '추가';
        add.dataset.append = i;
        add.setAttribute('aria-label', entry.name + ' 장치를 옆에 추가');
        add.onclick = () => addEntry(entry);
        row.append(add);
      }
      row.append(erase);
      container.append(row);
    }
    if (!entries.length) $('#saveMessage').textContent = '';
    else if (!$('#saveMessage').textContent) $('#saveMessage').textContent = entries.length + '개 저장됨';
  }
  function sheetTab(active) {
    for (const button of $('#shelfTabs').children) {
      button.setAttribute('aria-pressed', button === active);
      $('#' + button.getAttribute('aria-controls')).hidden = button !== active;
    }
    if (active === $('#labImport')) Lab.templates();
    $('#shelf').scrollTop = 0;
  }
  for (const button of $('#shelfTabs').children) button.onclick = () => sheetTab(button);
  function shelf(tab = $('#savedTab')) {
    setAddition(false);
    $('#shelfTitle').hidden = !!level.free;
    $('#shelfTabs').hidden = !level.free;
    $('#labImport').hidden = !!run.sim;
    $('.newSheet').hidden = !!run.sim;
    sheetTab(level.free ? tab : $('#savedTab'));
    openDialog('#shelf');
    $('#collapseOpen').hidden = !level.free || !!run.inkSource;
    $('#inkDemo').hidden = !level.free || !!run.sim || !level.balls.length;
    $('#moonSample').hidden = !level.free || !Flight.unlocked;
    if (level.free && !$('#examples [data-example]')) {
      const first = ['막대와 추', '현가 진자', '3단 이중진자', '기어와 크랭크', '다섯 도르래', '연결 실험실', '지레와 도르래', '움직도르래', '이중진자'];
      const samples = practiceExamples();
      const rank = (s) => first.includes(s.name) ? first.indexOf(s.name) : first.length;
      for (const sample of samples.sort((a, b) => rank(a) - rank(b))) {
        const option = document.createElement('button');
        option.dataset.example = sample.name;
        option.innerHTML = `<svg viewBox="0 0 120 64" aria-hidden="true" fill="none" stroke="#171717" stroke-width="1.6">${sample.art}</svg><span>${sample.name}</span>`;
        if (Rigging.hasApparatus(sample)) option.dataset.addable = '';
        option.onclick = () => addMode.getAttribute('aria-pressed') === 'true' ? addEntry(sample) : loadEntry(sample);
        $('#examples').insertBefore(option, $('#collapseOpen'));
      }
    }
    try {
      entries = JSON.parse(localStorage.getItem(collectionKey()) || '[]');
      // Saved brushes from before moving grains represented fixed resistance.
      for (const entry of entries) {
        for (const stroke of entry.world.sand ?? []) stroke.fixed ??= true;
        // Old drawings with the flat-ground option off included the Moon.
        if (entry.level?.free) {
          const l = entry.level;
          l.wheels ??= [];
          l.gears ??= [];
          l.induction ??= 0;
          l.fieldBox ??= null;
          l.joined ??= false;
          if (l.flat == null || l.plan || l.moon || !l.g) l.flat = true;
          l.withMoon ??= !l.flat;
          l.earthX ??= l.balls[0]?.x ?? 0;
          if (!l.flat) l.g = Orbit.earthG;
          l.normalG ??= 10;
        }
      }
    } catch {
      entries = [];
    }
    $('#shelfCaption').textContent =
      (index < 0 ? '자유 실험' : level.no + '번 문제') + '에 놓은 장치를 이 브라우저에 보관합니다.';
    $('#saveMessage').textContent = '';
    $('#drawingName').value = '';
    $('#drawingName').placeholder = '배치 ' + (entries.length + 1);
    list();
  }
  $('#saveForm').onsubmit = (e) => {
    e.preventDefault();
    const field = $('#drawingName');
    const world = structuredClone(run.world);

    const reason = Physics.layoutError(Assembly.design(level), world);
    if (reason) {
      $('#saveMessage').textContent = reason;
      return;
    }
    entries.unshift({
      world,
      kick: run.kick,
      level: structuredClone(level),
      name: field.value.trim() || field.placeholder,
      nextId: run.nextId,
    });
    if (save()) {
      field.value = '';
      field.placeholder = '배치 ' + (entries.length + 1);
      $('#saveMessage').textContent = '저장했습니다.';
      list();
    } else entries.shift();
  };
  menu.onclick = () => {
    const open = panel.hidden;
    close();
    $('#startHere').hidden = level.free || !run.sim || !run.log.length;
    panel.hidden = !open;
    menu.setAttribute('aria-expanded', open);
  };
  $('#prevFrame').onclick = () => stepFrame(-1);
  $('#nextFrame').onclick = () => stepFrame(1);
  $('#labTrace').onclick = $('#previousTrace').onclick = showTrace;
  $('#labShelf').onclick = () => shelf($('#sampleTab'));
  $('#showShelf').onclick = () => shelf();
  $('#collapseOpen').onclick = () => CollapseLab.open();
  $('#inkDemo').onclick = () => {
    const demo = run.inkPreview();
    if (!demo) return;
    run = demo;
    $('#shelf').close();
    film();
    tone(105, 0.62, 0, 0.045, 'triangle');
    tone(61, 0.78, 0.23, 0.056, 'triangle');
  };
  $('#moonSample').onclick = () => {
    if (!level.free || !Flight.unlocked) return;
    const moon = Assembly.paper({
      moon: true,
      h: 2,
      g: 1.62,
      groundE: 0.68,
      balls: [Assembly.ball('A', -6, 2, 1, 4, 20)],
    });
    const experiment = new Experiment(moon);
    loadEntry({ level: moon, world: experiment.world, name: '달 표면', nextId: 1 });
    tone(660, 0.18);
    tone(990, 0.22, 0.15);
  };
  $('#vector').onclick = () => {
    const el = $('#vector');
    const on = el.getAttribute('aria-pressed') !== 'true';
    el.setAttribute('aria-pressed', on);
    close();
    if (run.sim) updateTransport();
    if (on) Editor.notice('재생 중 바람 · 자석 · 모래의 합력을 표시합니다.');
  };
  $('#grid').onclick = grid;
  $('#focus').onclick = focus;
  $('#fit').onclick = () => PaperView.home();
  $('#zoomIn').onclick = () => {
    close();
    zoom(1.35);
  };
  $('#zoomOut').onclick = () => {
    close();
    zoom(1 / 1.35);
  };
  $('#clear').onclick = () => {
    close();
    Editor.command('clear');
  };
  // A lab copy belongs to a particular puzzle or received question.
  // Only a direct return should keep that page (and its URL) alive.
  let onAbandon;
  function returnLink(label, back, abandon) {
    const button = $('#returnToPuzzle');
    onAbandon = abandon;
    button.hidden = false;
    button.querySelector('span').textContent = label;
    $('#toMap').hidden = back === Atlas.show;
    $('#labExit').title = $('#labExit').ariaLabel = label;
    button.onclick = () => {
      onAbandon = null;
      leave();
      back();
    };
  }
  function leave() {
    if (phase !== 'workbench' && phase !== 'film') return;
    close();
    HistoryPlot.close();
    if (level.free) Lab.park();
    else Atlas.keepDraft();
    cancelSeek();
    cancelAnimationFrame(frameId);
    $('#returnToPuzzle').hidden = true;
    $('#toMap').hidden = false;
    $('#labExit').title = $('#labExit').ariaLabel = '표지로';
    $('#returnToPuzzle').onclick = null;
    if (location.hash.startsWith('#lab=')) {
      try { window.history.replaceState(window.history.state, '', location.href.split('#')[0]); }
      catch { /* Some local file contexts disallow URL changes. */ }
    }
    onAbandon?.();
    onAbandon = null;
  }
  $('#labExit').onclick = () => {
    const back = $('#returnToPuzzle');
    if (!back.hidden) back.click();
    else $('#home').click();
  };
  $('#home').onclick = () => {
    leave();
    screen('cover');
  };
  $('#readProblem').onclick = () => openDialog('#examText');
  $('#guide').onclick = $('#instructions').onclick = () => openDialog('#help');
  function showAudio() {
    $('#audio span').textContent = unmuted ? '소리 켜짐' : '소리 꺼짐';
    $('#audio').setAttribute('aria-pressed', unmuted);
    icon($('#audio i'), unmuted ? 'speaker' : 'mute');
    $('#sound span').textContent = unmuted ? '소리 끄기' : '소리 켜기';
    icon($('#sound i'), unmuted ? 'speaker' : 'mute');
  }
  const soundKey = 'paper-mechanics-sound';
  try { unmuted = localStorage.getItem(soundKey) !== 'off'; } catch {}
  showAudio();
  $('#sound').onclick = $('#audio').onclick = () => {
    unmuted = !unmuted;
    try { localStorage.setItem(soundKey, unmuted ? 'on' : 'off'); } catch {}
    showAudio();
    tone(490);
    close();
  };
  $('#speed').onclick = () => {
    const open = $('#rates').hidden;
    close();
    $('#rates').hidden = !open;
    $('#speed').setAttribute('aria-expanded', open);
  };
  $('#orbitSpeed').onclick = () => {
    Sky.choose(null);
    close();
  };
  $('#rates').onclick = (e) => {
    if (!e.target.dataset.rate) return;
    if (run.sim?.sky) {
      Sky.choose(+e.target.dataset.rate);
      close();
      return;
    }
    rate = +e.target.dataset.rate;
    $('#speed').textContent = rate + '×';
    for (const b of $('#rates').children) b.setAttribute('aria-pressed', +b.dataset.rate === rate);
    close();
  };
  document.addEventListener(
    'pointerdown',
    (e) => {
      // Keep the object editor underneath a child dialog. On the
      // diagram, hit testing must happen before closing a docked editor
      // changes the size of the drawing.
      if (e.target.closest('dialog') || (e.target.closest('#diagram') && $('.lab .adjustments:not([hidden])'))) return;
      if (!e.target.closest('.paperMenu, #menu, #speed, #detail, #partMore, #toolbox, #trayMore, #materials, #tray.drawer')) close();
    },
    true,
  );
  document.addEventListener('keydown', (e) => {
    if ($('dialog[open]') || e.target.matches('select,input:not([type=range])')) return;
    const k = e.key.toLowerCase(),
      mod = e.metaKey || e.ctrlKey;
    if (phase === 'atlas') {
      if (k === 'escape') screen('cover');
      if (!mod && !e.altKey && /^[0-9]$/.test(k)) Atlas.pick(+k || 10);
      return;
    }
    if (phase === 'cover' || phase === 'reaction') {
      // Handle the key in a single scene. Back changes the phase to
      // atlas, where another Escape would immediately leave the exam.
      if (phase === 'reaction' && !mod && !e.altKey && !e.repeat) {
        if (k === 'escape') return Desk.back();
        if (k === '1' || k === '2') return Desk.reply(+k - 1);
      }
      if ((k === ' ' || k === 'enter') && !e.target.closest('button') && !e.repeat) {
        e.preventDefault();
        if (phase === 'cover') $('#start').click();
        else Desk.advance();
      }
      return;
    }
    if (phase !== 'workbench' && phase !== 'film') return;
    if (Editor.dragging && k === 'escape') {
      e.preventDefault();
      Editor.cancel();
      return;
    }
    if (HistoryPlot.active) {
      if (k === 'escape') {
        e.preventDefault();
        HistoryPlot.close();
        return;
      }
      if (k === ' ' && e.target.closest('#historyPlot button, #analysisViews button, #partsBook')) return;
      if (mod || ![' ', '.', ',', '0', '+', '=', '-'].includes(k)) return;
    }
    if (Singularity.visible && k === 'escape') {
      e.preventDefault();
      revise(run.world);
      return;
    }
    if (Singularity.visible && ![' ', '.', ',', 'arrowleft', 'arrowright'].includes(k)) return;
    if (k === 'escape') {
      e.preventDefault();
      if ($('.paperMenu:not([hidden])') || expanded(toolbox) || expanded(trayMore)) {
        const button = $('#detail[aria-expanded=true], #partMore[aria-expanded=true], #menu[aria-expanded=true]');
        close();
        button?.focus({ preventScroll: true });
        return;
      }
      if (Editor.deselect()) return;
      if (workbench.classList.contains('focused')) focus();
      else if (!level.free) Atlas.show();
      return;
    }
    if (Editor.dragging) return;
    if (mod) {
      if (k === 's') {
        e.preventDefault();
        shelf();
        return;
      }
      if (k === 'z' || k === 'y') {
        e.preventDefault();
        Editor.restore(k === 'z' && !e.shiftKey);
      }
      if (k === 'd' && Editor.command('copy')) e.preventDefault();
      return;
    }
    if (e.altKey) return;
    if (e.target.matches('[type=range]') && k.startsWith('arrow')) return;
    if (k.startsWith('arrow')) {
      const d = e.shiftKey ? 0.5 : 0.05;
      if (
        Editor.nudge(
          k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0,
          k === 'arrowup' ? d : k === 'arrowdown' ? -d : 0,
        )
      )
        e.preventDefault();
      return;
    }
    if (phase === 'film' && (k === ',' || k === '.')) {
      e.preventDefault();
      stepFrame(k === ',' ? -1 : 1);
      return;
    }
    if (e.repeat) return;
    if (k === 'delete' || k === 'backspace') {
      e.preventDefault();
      if (Lab.restorePoint(true)) return;
      Editor.command('remove');
      return;
    }
    if (k === 'g') grid();
    if (k === 'l') PaperView.open();
    if (k === 'f') focus();
    if (k === 'm') Editor.command('flip');
    if (k === '0') PaperView.home();
    if (k === '+' || k === '=') zoom(1.25);
    if (k === '-') zoom(0.8);
    if (k === '?') openDialog('#help');
    if (phase === 'workbench' && /^[1-5]$/.test(k)) pick(+k - 1);
    if (k === ' ') {
      if (e.target.closest('#tray,#toolRow,.paperMenu,#liveHead,#partReading')) return;
      if (phase === 'film') {
        e.preventDefault();
        togglePause();
      } else if (!e.target.closest('button') || e.target.closest('#choices,#submit,#labPlay')) {
        e.preventDefault();
        submit();
      }
    }
    if (k === 'enter' && !e.target.closest('button')) {
      e.preventDefault();
      if (phase === 'workbench') submit();
      else if (run.sim.done) $('#skip').click();
    }
  });
  window.addEventListener('blur', () => {
    if (Editor.dragging) Editor.cancel();
    if (phase === 'film' && !paused) pauseAtCurrent();
  });
  // Orbit and ink are projected into the viewport, even when the playhead
  // is stationary or the width of the paper has reached its CSS maximum.
  window.addEventListener('resize', () => {
    if (phase === 'film' && paused && Sky.visible) drawFrame();
  });
  const lastViewport = new WeakMap();
  new ResizeObserver(() => {
    if (phase !== 'workbench' && phase !== 'film') return;
    const docked = !!workbench.querySelector('#context.switching, .adjustments:not([hidden])');
    // An inspector changes the height of the paper, not the scale chosen
    // for the experiment. A refit here can move the next gear off screen.
    const prior = lastViewport.get(run);
    const editing = level.free && !run.sim && prior && (docked || prior.docked) &&
      prior.width === innerWidth && prior.height === innerHeight;
    lastViewport.set(run, { docked, width: innerWidth, height: innerHeight });
    Plate.viewport();
    // A machine is framed as a whole, including after rotating a phone or
    // switching to the full paper. Keep a manual pan or zoom untouched.
    if (!editing && level.free && (!run.sim || Assembly.frameAll(level) || HistoryPlot.active) &&
        Plate.camera.atHome && !Plate.camera.locked && !Editor.dragging) {
      Plate.camera.fit();
      Plate.fitStart();
      if (run.sim && paused) drawFrame();
    } else Plate.camera.paint();
    if (!Editor.dragging) Editor.refresh();
  }).observe($('#diagram'));
  return {
    tools,
    hideTools,
    reset,
    close,
    loadEntry,
    leave,
    returnLink,
    history,
    fit,
    focus,
    get trace() {
      return $('#previousTrace').getAttribute('aria-pressed') === 'true' ? previousTrace : null;
    },
  };
})();
