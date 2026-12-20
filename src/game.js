let index, level, mine, phase, run;
let frameId,
  previous,
  carry,
  paused,
  rate = 0.25;
const stopText = { table: '정지', timeout: '측정 종료' };
let audio,
  unmuted = true;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const decimal = (n) => (Math.round(n * 100 + 1e-8) / 100).toFixed(2);
const unit = (n) => n + ' ' + level.unit;
function tone(freq, time = 0.065, delay = 0, gain = 0.06, kind = 'sine') {
  if (!unmuted || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume();
  const osc = audio.createOscillator(),
    vol = audio.createGain(),
    t = audio.currentTime + delay;
  osc.type = kind;
  osc.frequency.value = freq;
  vol.gain.setValueAtTime(0.0001, t);
  vol.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  vol.gain.exponentialRampToValueAtTime(0.0001, t + time);
  osc.connect(vol).connect(audio.destination);
  osc.start(t);
  osc.stop(t + time + 0.02);
}
// Short, quiet cues for completed actions. A preview or a refused
// placement stays silent. The cover's sound switch controls them too.
function fitSound(part) {
  if (part === 'motor') {
    tone(385, 0.042, 0, 0.045, 'triangle');
    tone(790, 0.075, 0.032, 0.03, 'triangle');
  } else if (part === 'pin') {
    tone(690, 0.062, 0, 0.05, 'triangle');
    tone(1680, 0.045, 0.005, 0.018);
  } else if (part === 'rope') {
    tone(340, 0.16, 0, 0.036);
    tone(682, 0.074, 0, 0.015);
  } else tone(235, 0.074, 0, 0.048, 'triangle');
}
function pencil() {
  if (!unmuted || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume();
  const noise = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.14), audio.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const u = i / samples.length;
    samples[i] =
      (Math.random() * 2 - 1) * Math.sin(Math.PI * u) ** 2 * (0.035 + 0.11 * Math.sin(u * 10) ** 4);
  }
  const src = audio.createBufferSource(),
    band = audio.createBiquadFilter();
  src.buffer = noise;
  band.type = 'bandpass';
  band.frequency.value = 3300;
  src.connect(band).connect(audio.destination);
  src.start();
}
function screen(name) {
  phase = name;
  $('#notice').hidden = true;
  document.body.dataset.scene = name;
  for (const panel of document.querySelectorAll('.scene')) panel.hidden = panel.id !== name;
  if (name === 'cover') {
    $('#rulesLab').hidden = true;
    $('#rulesExam').hidden = false;
  }
  window.scrollTo(0, 0);
}
function openQuestion(i, draft) {
  index = i;
  level = questions[i];
  mine = draft?.answer ?? null;
  Contest.question(level);
  $('#choices').innerHTML = level.answers
    .map(
      (n, i) =>
        `<button aria-label="${i + 1}번 ${unit(n)}" aria-pressed="false">
     <span class="bubble"><svg aria-hidden="true" viewBox="0 0 30 30"><path d="M5 10L17 4 4 15 23 5 4 19 26 8 6 23 26 13 8 25 25 18 13 26 22 22"/></svg>${i + 1}</span>${n}</button>`,
    )
    .join('');
  [...$('#choices').children].forEach((b, j) => (b.onclick = () => pick(j)));
  edit(draft?.run ?? new Experiment(level));
  if (draft?.run.sim) film(false);
}
function edit(experiment, reset = true) {
  HistoryPlot.close();
  cancelSeek();
  cancelAnimationFrame(frameId);
  run = experiment;
  if (reset) Workspace.reset();
  screen('workbench');
  $('#workbench').classList.toggle('lab', !!level.free);
  $('#workbench').dataset.kind = level.kind;
  $('#diagram').setAttribute('aria-label', level.free ? '자유 실험 도판' : level.title + ' 운동 도판');
  $('.stem').hidden = !!level.free;
  $('#labHead').hidden = $('#labLine').hidden = !level.free;
  Workspace.tools(!!level.free);
  $('#intoLab').hidden = !!level.free;
  $('#clear span').textContent = level.free ? '장치 지우기' : '모두 지우기';
  $('#answerLine').hidden = !!level.free;
  $('#filmline').hidden = true;
  $('#liveHead').hidden = true;
  $('#labParams').hidden = false;
  $('#rulesLab').hidden = !level.free;
  $('#rulesExam').hidden = !!level.free;
  Plate.setup(level, run.world, 'edit');
  Editor.start(reset);
  if (level.free) Lab.readout();
  else selection();
}
function selection() {
  [...$('#choices').children].forEach((b, j) => b.setAttribute('aria-pressed', mine === level.answers[j]));
  const number = level.answers.indexOf(mine) + 1;
  const custom = mine !== null && !number;
  $('#handwrite').textContent = custom ? unit(mine) : '직접 쓰기';
  $('#handwrite').setAttribute('aria-label', custom ? '내 답 ' + unit(mine) + ' 고치기' : '답 직접 쓰기');
  $('#handwrite').classList.toggle('written', custom);
  $('#submit').textContent = mine === null ? '연습하기' : custom ? '내 답으로 승부' : number + '번으로 승부';
  Contest.plan();
  Plate.target(mine);
}
$('#handwrite').onclick = () => {
  const field = $('#myNumber');
  field.value = mine ?? '';
  $('#myUnit').textContent = level.unit;
  $('#eraseAnswer').hidden = mine === null;
  $('#writePrompt').textContent = level.no + '번　' + (level.measure || level.ask);
  $('#writeAnswer').showModal();
  field.select();
};
$('#eraseAnswer').onclick = () => {
  mine = null;
  $('#writeAnswer').close();
  selection();
};
$('#writeForm').onsubmit = (e) => {
  e.preventDefault();
  const v = $('#myNumber').valueAsNumber;
  if (!Number.isFinite(v) || v < 0) return;
  mine = Math.round(v * 100 + 1e-8) / 100;
  $('#writeAnswer').close();
  selection();
  pencil();
};
function pick(j) {
  if (phase !== 'workbench' || level.free) return;
  mine = mine === level.answers[j] ? null : level.answers[j];
  selection();
  pencil();
}
function submit() {
  if (phase !== 'workbench' || Editor.dragging) return;
  if (run.retainedPaper) {
    run = Experiment.replay(level, run.retainedPaper);
    return film();
  }
  const issue = level.free ? Physics.layoutError(level, run.world)
    : !Physics.clearance(level, run.world.lines, run.world.springs) && '출발할 때 막대가 다른 물체와 겹칩니다.';
  if (issue) {
    Editor.notice(issue, true);
    return;
  }
  if (!run.playable) return;
  run.start();
  film();
}
// Remember a deliberate close-up separately from the playback camera:
// following the moving load must not take the hinges out of reach on return.
let drawingView;
function film(play = true) {
  const cam = Plate.camera;
  drawingView = level.free && !cam.atHome ? { x: cam.x, y: cam.y, zoom: cam.zoom } : null;
  const target = level.free ? Lab.selected ?? Lab.deviceId(Editor.selected) : null;
  cancelSeek();
  screen('workbench');
  phase = 'film';
  Workspace.close();
  Editor.clearSelection();
  $('#answerLine').hidden = true;
  $('#filmline').hidden = false;
  $('#seek').max = run.durationTicks;
  const readout = $('#liveHead');
  readout.hidden = false;
  readout.disabled = !level.free || !!run.inkSource;
  readout.title = readout.disabled ? '' : '운동 분석';
  if (readout.disabled) readout.removeAttribute('aria-controls');
  else readout.setAttribute('aria-controls', 'historyPlot');
  $('#labLine').hidden = true;
  Workspace.tools(false);
  $('#labParams').hidden = true;
  $('#answer span').textContent = level.free ? '배치로' : mine === null ? '답 고르기' : '내 답 ' + unit(mine);
  $('#answer').title = $('#answer').ariaLabel = level.free ? '배치 수정' :
    mine === null ? '답 고르기' : '내 답 ' + unit(mine) + ' 고치기';
  $('#skip').hidden = false;
  if (level.free) Lab.readout(target);
  Plate.setup(level, run.world, 'film');
  Plate.target(mine);
  Editor.start(false);
  tone(490, 0.09);
  tone(680, 0.12, 0.11);
  if (play) resume();
  else pauseAtCurrent(true);
}
function revise(world, { keep = false, fromHere = false } = {}) {
  HistoryPlot.close();
  if (run.inkSource) return edit(run.inkSource, false);
  const cam = Plate.camera;
  const position = level.free && cam.locked && !run.sim?.sky
    ? { x: cam.x, y: cam.y, zoom: cam.zoom, locked: true, showTarget: cam.showTarget } : drawingView;
  const timed = !level.free && !keep && !fromHere && run.log.length;
  const next = timed ? run.answerDraft() : new Experiment(level);
  const count = world.lines.length + world.springs.length;
  if (!timed) {
    next.nextId = run.nextId;
    Object.assign(next.world, structuredClone(world));
    next.kick = run.kick;
    for (const k of ['lines', 'springs']) next.world[k] = next.world[k].filter((o) => !next.blocked(k, o));
    Motors.prune(Assembly.design(level), next.world);
    if (level.free) {
      Rigging.prune(level, next.world);
      next.restoreDrawingHistory(run);
    }
  }
  const points = (s) => run.coordinates(s);
  const path = run.trace;
  Workspace.history(path.length ? [points(run.poses[0]), ...path, points(run.ball)] : null);
  if (!keep) Editor.clearSelection();
  edit(next, false);
  if (position) {
    Object.assign(cam, position, { auto: false, atHome: false });
    cam.paint();
    Editor.refresh();
  }
  if (timed) Editor.notice('답만 바꾸면 실험 도중에 한 조작도 그대로 재생돼요.');
  else if (count !== next.world.lines.length + next.world.springs.length)
    Editor.notice('출발점에서 공과 겹치는 장치를 뺐습니다.', true);
}
function prepareEdit() {
  if (phase === 'film' && run.sim.done) revise(run.world, { keep: true });
}
$('#answer').onclick = () => revise(run.world);
$('#startHere').onclick = () => {
  Workspace.close();
  revise(run.world, { fromHere: true });
};
const textValue = (el, s) => {
  if (el.textContent !== s) el.textContent = s;
};
let seeking = false;
let seekJob, refreshJob;
function cancelSeek() {
  clearTimeout(seekJob);
  seekJob = null;
  clearTimeout(refreshJob);
  $('#transport').removeAttribute('aria-busy');
}
// Start replaying the old inputs as soon as a paused drawing is revised. The
// playhead stays still, and UI events can preempt the work between batches.
function prepareBranch() {
  clearTimeout(refreshJob);
  if (!run.solver && run.sim && paused && !seekJob) {
    const activeRun = run;
    const batch = () => {
      if (phase !== 'film' || run !== activeRun || !paused) return;
      if (!run.prepare(performance.now() + 5)) refreshJob = setTimeout(batch, 0);
    };
    refreshJob = setTimeout(batch, 18);
  }
}

function updateTransport() {
  const s = run.sim;
  icon(
    $('#pause'),
    s.done ? 'replay' : paused ? 'play' : 'pause',
    (s.done ? '다시 재생' : paused ? '재생' : '일시정지') + ' (Space)',
  );
  $('#skip').className = s.done ? 'solid' : 'quiet';
  textValue(
    $('#skip'),
    level.free
      ? s.sky?.ink
        ? '연출 닫기'
        : s.done
          ? '배치 수정'
          : '처음부터'
      : s.done
        ? '정석이 반응 →'
        : '끝까지 ▸',
  );
  $('#prevFrame').disabled = run.tick === 0;
  $('#nextFrame').disabled = s.done;
  $('#frames').style.visibility = paused ? 'visible' : 'hidden';
  const track = $('#seek');
  const fixedSpan = paused && run.kick?.tick === run.tick && +track.max >= run.tick ? +track.max : 0;
  if (!seeking) Inspector.range(track, run.tick, 0, KickTiming.span || fixedSpan || run.durationTicks, 1);
  else track.style.setProperty('--fill', (100 * run.tick) / +track.max + '%');
  const kickMark = $('#kickMark');
  kickMark.hidden = HistoryPlot.active || !!s.sky?.ink || !run.kick || run.kick.tick > +track.max;
  if (!kickMark.hidden) {
    kickMark.style.left = (100 * run.kick.tick) / track.max + '%';
    kickMark.dataset.time = Flight.clock(run.kickSeconds);
    kickMark.setAttribute('aria-label', '튕기는 시점 ' + kickMark.dataset.time + ' · 좌우로 이동');
  }
  const clock = $('#now');
  textValue(clock, Flight.clock(s.t));
  clock.classList.toggle('elapsed', s.t >= 100);
  clock.title = '경과 시간 ' + decimal(s.t) + ' s';
  track.setAttribute('aria-valuetext', decimal(s.t) + '초');
  const marks = $('#marks'),
    key = [run.impacts.length, run.log.length, track.max, run.impacts.at(-1), run.log.at(-1)?.tick].join('/');
  if (marks.dataset.marks !== key) {
    marks.dataset.marks = key;
    const edits = run.log.filter((item, i) => item.tick > 0 && (!i || item.tick - run.log[i - 1].tick > 12));
    marks.innerHTML =
      run.impacts
        .map((tick) => '<i class="impact" style="left:' + (100 * tick) / track.max + '%"></i>')
        .join('') +
      edits.map(({ tick }) => '<i style="left:' + (100 * tick) / track.max + '%"></i>').join('');
  }
  const c = Math.max(0, ...s.compression);
  const b = s.others[0],
    watching = level.free ? run.at(Lab.watched) : s;
  const velocity = (p) => decimal(Math.hypot(p.vx, p.vy));
  const meter = level.free
    ? watching
      ? watching.id + '　' + Flight.speed(Math.hypot(watching.vx, watching.vy))
      : s.grains?.length && !run.world.lines.some((o) => o.kind === 'rod')
        ? '모래 ' + s.grains.length / 2 + '개'
        : 'ω = ' + decimal(s.angularSpeed ?? 0) + ' rad/s'
    : level.kind === 'torque'
      ? 'ω = ' + decimal(s.angularSpeed) + ' rad/s'
      : level.kind === 'pulley'
        ? 'Δh = ' + decimal(Math.abs(s.y - level.spawn.y)) + ' m'
        : b
          ? 'B  ' + velocity(b) + ' m/s'
          : 'v = ' + velocity(s) + ' m/s';
  $('#meter').classList.toggle('measured', s.done);
  textValue($('#meter'), s.done ? (s.stopped ? stopText[s.stopped] : unit(decimal(s.value))) : meter);
  let reading = s.sandFull ? '모래 최대 ' + Granular.limit + '개' : '';
  if (s.done && level.free) {
    textValue($('#meter'), '실험 끝');
    reading = watching ? '지면 충돌 ' + s.hits.length + '회' : meter;
  } else if (s.done) {
    reading = s.stopped
      ? {
          table: '수평면에서 멈췄습니다.',
          timeout: level.pivot ? 'Q에 도달하지 않았습니다.' : '착지점을 잴 수 없습니다.',
        }[s.stopped]
      : level.measure
        ? level.measure
        : s.springPeak > 0.002
          ? '최대 압축 ' + decimal(s.springPeak) + ' m'
          : level.kind === 'time'
            ? '출발부터 착지까지'
            : level.n === 2
              ? '두 번째 착지점'
              : '첫 착지점';
  } else if (c > 0.002) {
    const k = run.world.springs[s.compression.indexOf(c)]?.k;
    reading = '압축 ' + decimal(c) + ' m' + (k ? ' · ' + decimal(k * c) + ' N' : '');
  } else if (s.lastContact && s.t - s.lastContact.t < 0.23) {
    reading =
      {
        ball: [s.lastContact.who, s.lastContact.other].sort().join(' · ') + ' 충돌',
        line: s.lastContact.who === 'rod' ? '막대 충돌' : '고무판 충돌 ' + s.lineHits + '회',
        wall: '벽면 충돌',
        arm: '막대 충돌',
        planet: '지표면 충돌',
        moon: '달 표면 충돌',
        spring: '용수철',
        ground: level.free
          ? '지면 충돌 ' + s.hits.length + '회'
          : level.n === 2
            ? '첫 번째 착지'
            : '지면 접촉',
      }[s.lastContact.kind] || '';
  }
  const vector = $('#vector').getAttribute('aria-pressed') === 'true';
  let source;
  const points = run.points(s);
  const screens = run.world.fans.length
    ? Occlusion.screens(Assembly.design(level), run.world, s, points)
    : null;
  for (const [i, p] of points.entries()) {
    const f = Physics.fieldAt(run.world, p, {}, screens);
    if (level.free) Mechanics.loadVector(level, level.balls[i], p, s.t, f);
    Plate.fieldVector(p, vector ? f : null, i);
    if ((f.wind || f.magnet || f.drag || f.grainContact ||
      ((f.drive || f.magnetic) && p === watching)) && (!source || p === watching)) source = { ...f, id: p.id };
  }
  if (!reading && !s.done) {
    if (source) {
      const sources = [
        source.wind ? '바람' : '',
        source.magnet ? '자석' : '',
        source.drive ? '외력' : '',
        source.magnetic ? '자기력' : '',
        source.drag || source.grainContact ? '모래' : '',
      ].filter(Boolean);
      reading =
        (b ? source.id + ' · ' : '') +
        (sources.length === 1 ? sources[0] : '장치 합력') +
        ' ' +
        Math.hypot(source.fx, source.fy).toFixed(1) +
        ' N';
    } else if (level.free && watching) {
      if (watching.omega !== undefined) reading = 'ω = ' + decimal(watching.omega) + ' rad/s';
      else if (Assembly.hasMachine(level))
        reading = (level.plan ? '세로 ' : '높이 ') + decimal(Measures.height(level, watching)) + ' m';
      else if (level.links.some((j) => j.kind === 'pulley' && (j.a === watching.id || j.b === watching.id)))
        reading = 'Δh = ' + decimal(watching.y - Assembly.node(level, watching.id).y) + ' m';
      else if (run.points(s).length === 2) {
        const other = s === watching ? b : s;
        reading = other.id + '　' + velocity(other) + ' m/s';
      } else if (b) reading = '충돌 ' + s.pairHits + '회';
    } else if (level.observe === 'B') reading = 'A  ' + velocity(s) + ' m/s';
    else if (s.onTable && run.world.paint[Math.floor((s.x + 6) * 10)]?.strength) reading = '사포 위';
  }
  const selected = Editor.selected;
  const measurement = selected ? s.motors[selected.id] : !watching ? Object.values(s.motors)[0] : null;
  if (measurement && !s.done)
    reading =
      (watching ? decimal(measurement.speed) + ' rad/s · ' : '') + decimal(measurement.torque) + ' N·m';
  if (level.free && Lab.probe) {
    const [main, extra] = Parts.gauge(Lab.probe, s);
    textValue($('#meter'), main);
    reading = extra;
  } else if (level.free && !s.done && watching && !measurement && !source) {
    const links = level.links.filter((j) => j.a === watching.id || j.b === watching.id);
    const j = links.find((j) => j.kind === 'rope');
    if (j && s.cords?.[j.id]) reading = Parts.tension(s.cords[j.id]);
    else if (links.length === 1 && s.axial?.[links[0].id] && !(s.lastContact && s.t - s.lastContact.t < 0.23))
      reading = Parts.axialForce(s.axial[links[0].id].force);
  }
  const ref = level.free && HistoryPlot.reference;
  if (ref?.ball && ref.probe === Lab.observed && !measurement) {
    const gap = Measures.separation(run, s, ref);
    if (gap != null) reading = '위치 차이 ' + decimal(gap) + ' m';
  }
  textValue($('#reading'), reading);
  if (s.sky && (s.sky.ink || (!Lab.probe && s.sky.id === watching?.id) || s.done)) {
    const [speed, info] = Sky.read(s);
    const other = !s.sky.ink && s.sky.id !== watching?.id;
    textValue($('#meter'), other ? meter : speed);
    textValue($('#reading'), other ? s.sky.id + ' · ' + info : info);
  }
  if (level.free) {
    Lab.present(s);
    HistoryPlot.sync();
  }
  Sky.rates();
}
function drawFrame(track = false) {
  Sky.show(run.sim, track);
  updateTransport();
  if (!level.free) {
    if (run.sim.done) Contest.finish(Desk.record());
    else Contest.live(run.sim);
  }
}
function resume() {
  cancelSeek();
  cancelAnimationFrame(frameId);
  paused = false;
  previous = performance.now();
  carry = 0;
  drawFrame(true);
  frameId = requestAnimationFrame(render);
}
function pauseAtCurrent(track = false) {
  paused = true;
  cancelAnimationFrame(frameId);
  Editor.refresh();
  drawFrame(track);
}
function seek(tick) {
  cancelSeek();
  paused = true;
  cancelAnimationFrame(frameId);
  const advance = () => {
    const cursor = run.cursor;
    const complete = run.seek(tick, performance.now() + 8);
    if (cursor !== run.cursor) Editor.refresh();

    drawFrame(true);
    if (!complete) {
      $('#transport').setAttribute('aria-busy', 'true');
      seekJob = setTimeout(advance, 0);
    } else {
      seekJob = null;
      $('#transport').removeAttribute('aria-busy');
    }
  };
  advance();
}
document.addEventListener(
  'pointerdown',
  (e) => {
    if (seekJob && e.target !== $('#seek')) cancelSeek();
  },
  true,
);
function stepFrame(sign) {
  if (phase !== 'film' || Editor.dragging) return;
  seek(Math.max(0, run.tick + sign * Math.round(1 / 60 / Physics.dt)));
}
function togglePause() {
  if (phase !== 'film' || Editor.dragging) return;
  if (run.sim.done) {
    seek(0);
    resume();
  } else if (paused) resume();
  else pauseAtCurrent();
}
function render(now) {
  if (phase !== 'film' || paused) return;
  if (!Editor.holding) {
    carry += Math.max(0, Math.min((now - previous) / 1000, 0.08)) * Sky.speed(run.sim);
    const sky = run.sim.sky;
    const kicked = run.sim.kickUsed,
      contact = run.sim.lastContact,
      old = run.cursor;
    const budget = performance.now() + 10;
    while (carry >= Physics.dt && !run.sim.done) {
      if (run.tick === run.end && !run.prepare(budget)) {
        carry = 0;
        break;
      }
      run.step();
      carry -= Physics.dt;
      if (run.tick % 8 === 0 && performance.now() > budget) {
        carry = Math.min(carry, 0.02);
        break;
      }
    }
    if (old !== run.cursor) Editor.refresh();

    if (!kicked && run.sim.kickUsed) tone(290, 0.08, 0, 0.075, 'triangle');
    const flight = run.sim.sky;
    if (flight?.result === 'escape' || flight?.result === 'return' || flight?.result === 'ink') pencil();
    if (flight?.result === 'orbit' || (Math.abs(sky?.sweep) < 4 && Math.abs(flight?.sweep) >= 4)) {
      tone(1040, 0.085, 0, 0.025);
      tone(1040, 0.085, 0.2, 0.025);
    }
    if (contact !== run.sim.lastContact) {
      const hit = run.sim.lastContact;
      const gain = clamp(hit.approach / 95, 0.012, 0.12);
      if (hit.kind === 'spring') {
        tone(230, 0.21, 0, gain, 'triangle');
        tone(344, 0.26, 0.025, gain * 0.44);
      } else tone(hit.kind === 'line' ? 360 : 162, 0.105, 0, gain, 'triangle');
      if (hit.approach > 0.8) Plate.flecks(hit.x, hit.y, clamp(Math.ceil(hit.approach), 4, 9));
    }
    drawFrame(true);
  }
  previous = now;
  if (run.sim.done) pauseAtCurrent();
  else frameId = requestAnimationFrame(render);
}
$('#pause').onclick = togglePause;
let snapWindow = 0;
$('#seek').onpointerdown = (e) => {
  seeking = true;
  const slider = e.currentTarget;
  snapWindow = e.altKey
    ? 0
    : Math.min(24, ((e.pointerType === 'touch' ? 6 : 3) * slider.max) / Math.max(1, slider.clientWidth - 14));
  if (!paused) pauseAtCurrent();
};
$('#seek').oninput = (e) => {
  let t = +e.target.value;
  if (seeking && snapWindow) {
    let closest = snapWindow;
    for (const hit of run.impacts) {
      const distance = Math.abs(+e.target.value - hit);
      if (distance <= closest) {
        t = hit;
        closest = distance;
      }
    }
    if (!run.sim.sky?.ink && run.kick && Math.abs(+e.target.value - run.kick.tick) <= closest) t = run.kick.tick;
  }
  seek(t);
};
window.addEventListener('pointerup', () => {
  if (seeking) {
    seeking = false;
    updateTransport();
  }
});
window.addEventListener('pointercancel', () => {
  seeking = false;
});
$('#skip').onclick = () => {
  if (phase !== 'film' || Editor.dragging) return;
  if (level.free) {
    if (run.sim.sky?.ink || run.sim.done) revise(run.world);
    else {
      seek(0);
      resume();
    }
    return;
  }
  if (run.sim.done) {
    Desk.reveal();
    return;
  }
  seek(Infinity);
};
$('#submit').onclick = submit;
$('#start').onclick = () => {
  tone(530, 0.12);
  Atlas.show();
};
Plate.cover();
screen('cover');
