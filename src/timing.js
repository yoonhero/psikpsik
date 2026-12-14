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
    if (!drag.moved && Math.abs(dx) < 3) {
      if (release) finish();
      return;
    }
    change(drag.old + (dx / drag.width) * drag.span, release);
  }
  marker.onpointerdown = (e) => {
    if (!run.kick || e.button !== 0 || Editor.dragging || drag) return;
    e.preventDefault();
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
