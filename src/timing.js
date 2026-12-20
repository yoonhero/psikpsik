// The drawing and the numeric controls both write the same one impulse.
// Separate direction buttons work with number pads that lack a minus key.
const KickEntry = (() => {
  const dialog = $('#kickEntry'), form = $('#kickForm'), who = $('#kickBall');
  const when = $('#kickWhen'), x = $('#kickX'), y = $('#kickY'), hint = $('#kickHint');
  const dx = $('#kickDirX'), dy = $('#kickDirY');
  // The last editable pose is just before measurement. Do not rewind
  // the actual playhead until the player commits an impulse.
  const tickHere = () => run.sim?.done ? Math.max(0, run.tick - 1) : run.tick;
  function direction(button, negative) {
    const horizontal = button === dx;
    const sign = horizontal ? (negative ? '← 왼쪽' : '오른쪽 →') : (negative ? '↓ 아래' : '위 ↑');
    button.dataset.sign = negative ? '-1' : '1';
    button.textContent = sign;
    button.setAttribute('aria-label', sign + ' · 방향 바꾸기');
  }
  for (const button of [dx, dy]) button.onclick = () => direction(button, button.dataset.sign === '1');
  function describe() {
    hint.textContent = '방향은 화살표를 눌러 바꿔요.' + (when.readOnly ? '' : ' 실험이 먼저 끝나면 튕기지 않아요.');
    hint.classList.remove('warn');
  }
  function open(target) {
    if (dialog.open || run.inkSource || (run.kick && !run.editableKick) || !run.points().length) return;
    if (run.sim) {
      cancelSeek();
      pauseAtCurrent();
    }
    const kick = run.editableKick;
    who.replaceChildren(...run.points().map(({ id }) => new Option(id, id)));
    who.value = kick?.target ?? target ?? (level.free && run.at(Lab.watched) ? Lab.watched : who.value);
    when.readOnly = !!run.sim || !!level.free;
    when.value = +(kick ? run.kickSeconds : run.poses[tickHere()]?.t ?? 0).toFixed(4);
    x.value = round(Math.abs(kick?.jx ?? 0));
    y.value = round(Math.abs(kick?.jy ?? 0));
    direction(dx, kick?.jx < 0);
    direction(dy, kick?.jy < 0);
    describe();
    dialog.showModal();
    x.select();
  }
  form.oninput = describe;
  form.onsubmit = (e) => {
    e.preventDefault();
    // A copied diagram may contain an exact trigonometric component.
    // Opening and accepting its rounded display must not perturb it.
    const value = (previous, input) => previous != null && round(previous) === input ? previous : input;
    const jx = value(run.editableKick?.jx, +dx.dataset.sign * x.valueAsNumber);
    const jy = value(run.editableKick?.jy, +dy.dataset.sign * y.valueAsNumber);
    const tick = when.readOnly ? run.editableKick?.tick ?? tickHere() : Math.round(when.valueAsNumber / Physics.dt);
    const limit = Assembly.node(Assembly.design(level), who.value).m * Assembly.flatSpeedLimit;
    const max = level.duration ?? Math.max(10, run.kickSeconds + Physics.dt);
    const magnitude = Math.hypot(jx, jy);
    const error = !magnitude ? '가로나 세로에 충격량을 써 주세요.' :
      magnitude > limit + 1e-8 ? '두 성분을 합친 충격량은 ' + round(limit) + ' N·s까지예요.' :
      !when.readOnly && tick * Physics.dt >= max ? max + '초 전에 튕겨 주세요.' : '';
    if (error) {
      hint.textContent = error;
      hint.classList.add('warn');
      return;
    }
    if (run.sim?.done) seek(tick);
    const changed = run.setKick(jx, jy, who.value, tick);
    dialog.close();
    Editor.clearSelection();
    Editor.refresh();
    if (run.sim) {
      updateTransport();
      prepareBranch();
    }
    if (changed) pencil();
  };
  return { open };
})();

// A marker is one edit even if the pointer crosses the same instant repeatedly.
const KickTiming = (() => {
  const marker = $('#kickMark'),
    rail = $('#kickTimes');
  let drag, job;
  function finish(cancel = false) {
    if (!drag) return;
    clearTimeout(job);
    const { before, moved, experiment } = drag;
    drag = null;
    marker.classList.remove('moving');
    $('#transport').removeAttribute('aria-busy');
    if (run !== experiment || phase !== 'film') return;
    if (!moved) {
      if (!cancel) seek(run.kick.tick);
      return;
    }
    if (cancel) run.recall(before);
    else run.commitKick(before);
    Editor.refresh();
    drawFrame(true);
    prepareBranch();
  }
  function preview() {
    clearTimeout(job);
    const start = run.cursor;
    const complete = run.previewKick(drag.tick, performance.now() + 7);
    if (start !== run.cursor) Editor.refresh();
    drawFrame(true);
    if (!complete) {
      $('#transport').setAttribute('aria-busy', 'true');
      job = setTimeout(preview, 0);
    } else {
      $('#transport').removeAttribute('aria-busy');
      if (drag.released) finish();
    }
  }
  function start(e) {
    cancelSeek();
    pauseAtCurrent();
    const old = run.kick.tick;
    const width = rail.getBoundingClientRect().width;
    const span = +$('#seek').max;
    drag = { experiment: run, id: e.pointerId, x: e.clientX, tick: old, old, width, span };
  }
  function change(tick, release) {
    if (!drag.moved) {
      drag.moved = true;
      drag.before = run.snapshot();
      Editor.select([]);
      marker.classList.add('moving');
    }
    drag.tick = clamp(Math.round(tick), 0, drag.span);
    drag.released = release;
    preview();
  }
  function shift(e) {
    if (!drag || e.pointerId !== drag.id || drag.released) return;
    const dx = e.clientX - drag.x,
      release = e.type === 'pointerup';
    if (!drag.moved && Math.abs(dx) < (e.pointerType === 'touch' ? 7 : 3)) {
      if (release) finish();
      return;
    }
    change(drag.old + (dx / drag.width) * drag.span, release);
  }
  marker.onpointerdown = (e) => {
    if (!run.kick || e.button !== 0 || Editor.dragging || drag) return;
    e.preventDefault();
    marker.focus({ preventScroll: true });
    marker.setPointerCapture(e.pointerId);
    start(e);
  };
  marker.onpointermove = marker.onpointerup = shift;
  marker.onpointercancel = marker.onlostpointercapture = (e) => {
    if (drag?.id === e.pointerId && !drag.released) finish(true);
  };
  marker.onclick = (e) => {
    if (!e.detail && run.kick && !drag) seek(run.kick.tick);
  };
  marker.onkeydown = (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.stopPropagation();
      return;
    }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    e.stopPropagation();
    if (drag || !run.kick) return;
    start(e);
    change(drag.old + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 48 : 8), true);
  };
  document.addEventListener(
    'keydown',
    (e) => {
      if (!drag) return;
      if (e.key === 'Escape') finish(true);
      e.stopPropagation();
      e.preventDefault();
    },
    true,
  );
  document.addEventListener(
    'pointerdown',
    () => {
      if (drag) finish(true);
    },
    true,
  );
  window.addEventListener('blur', () => finish(true));
  return {
    get span() {
      return drag?.span;
    },
  };
})();
