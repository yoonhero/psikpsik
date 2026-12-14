let index, level, mine, phase, run, lines, beat, typing;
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
  $('#qn').textContent = level.no + '.';
  $('#problem').innerHTML = problemText(level);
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
  $('#submit').disabled = mine === null;
  $('#submit').textContent = mine === null ? '답안 제출' : level.answers.indexOf(mine) + 1 + '번 제출';
  Plate.target(mine);
}
function pick(j) {
  if (phase !== 'workbench' || level.free) return;
  mine = mine === level.answers[j] ? null : level.answers[j];
  selection();
  pencil();
}
function submit() {
  if (phase !== 'workbench' || (!level.free && mine === null) || Editor.dragging) return;
  if (!Physics.clearance(level, run.world.lines, run.world.springs)) {
    Editor.notice('출발할 때 막대가 다른 물체와 겹칩니다.', true);
    return;
  }
  if (!run.playable) return;
  run.start();
  film();
}
function film(play = true) {
  cancelSeek();
  screen('workbench');
  phase = 'film';
  $('#notice').hidden = true;
  Workspace.close();
  Editor.clearSelection();
  $('#answerLine').hidden = true;
  $('#filmline').hidden = false;
  $('#seek').max = run.durationTicks;
  $('#liveHead').hidden = false;
  $('#labLine').hidden = true;
  $('#labParams').hidden = true;
  $('#answer span').textContent = level.free ? '배치로' : '내 답 ' + unit(mine);
  $('#answer').title = $('#answer').ariaLabel = level.free ? '배치 수정' : '배치와 답 수정';
  $('#skip').hidden = false;
  if (level.free) Lab.readout();
  Plate.setup(level, run.world, 'film');
  Plate.target(mine);
  Editor.start(false);
  tone(490, 0.09);
  tone(680, 0.12, 0.11);
  if (play) resume();
  else pauseAtCurrent(true);
}
function revise(world, keep = false) {
  if (run.inkSource) return edit(run.inkSource, false);
  const cam = Plate.camera,
    pinned = level.free && cam.locked && !run.sim?.sky;
  const position = pinned ? { x: cam.x, y: cam.y, zoom: cam.zoom } : null;
  const next = new Experiment(level);
  next.nextId = run.nextId;
  const count = world.lines.length + world.springs.length;
  Object.assign(next.world, structuredClone(world));
  next.kick = run.kick;
  for (const k of ['lines', 'springs']) next.world[k] = next.world[k].filter((o) => !next.blocked(k, o));
  Motors.prune(Assembly.design(level), next.world);
  const points = (s) => run.coordinates(s);
  const path = run.trace;
  Workspace.history(path.length ? [points(run.poses[0]), ...path, points(run.ball)] : null);
  if (!keep) Editor.clearSelection();
  edit(next, false);
  if (pinned) {
    Object.assign(cam, position, { auto: false, locked: true });
    cam.paint();
    Editor.refresh();
  }
  if (count !== next.world.lines.length + next.world.springs.length)
    Editor.notice('출발점에서 공과 겹치는 장치를 뺐습니다.', true);
}
function prepareEdit() {
  if (phase === 'film' && run.sim.done) revise(run.world, true);
}
$('#answer').onclick = () => revise(run.world);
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
        ? '정석이 반응 보기 →'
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
  kickMark.hidden = !!s.sky?.ink || !run.kick || run.kick.tick > +track.max;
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
    Plate.fieldVector(p, vector ? f : null, i);
    if ((f.wind || f.magnet || f.drag || f.grainContact) && (!source || p === watching)) source = { ...f, id: p.id };
  }
  if (!reading && !s.done) {
    if (source) {
      const sources = [
        source.wind ? '바람' : '',
        source.magnet ? '자석' : '',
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
  textValue($('#reading'), reading);
  if (s.sky && (s.sky.ink || s.sky.id === watching?.id || s.done)) {
    const [speed, info] = Sky.read(s);
    const other = !s.sky.ink && s.sky.id !== watching?.id;
    textValue($('#meter'), other ? meter : speed);
    textValue($('#reading'), other ? s.sky.id + ' · ' + info : info);
  }
  Sky.rates();
}
function drawFrame(track = false) {
  Sky.show(run.sim, track);
  updateTransport();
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
    reveal();
    return;
  }
  seek(Infinity);
};
function reveal() {
  cancelAnimationFrame(frameId);
  const actual = run.sim,
    ideal = Physics.ideal(level),
    grade = Physics.grade(actual.value, mine, ideal);
  lines = conversation({ actual, ideal, grade, level, mine, world: run.world });
  const result = actual.stopped
    ? '측정 실패'
    : grade.winner === 'both'
      ? '공동 정답'
      : grade.winner === 'tie'
        ? '무승부'
        : grade.winner === 'npc'
          ? '모범생 승리'
          : grade.error === 0
            ? '정답!'
            : '내 승리';
  $('#verdict').textContent = result;
  $('#comparison').innerHTML =
    '<span>내 답 <b>' +
    unit(mine) +
    '</b></span><span>실측 <b>' +
    (actual.stopped ? stopText[actual.stopped] : unit(decimal(actual.value))) +
    '</b></span><span>한정석 <b>' +
    unit(ideal) +
    '</b></span>';
  Atlas.mark(level.no, grade);
  $('#next').textContent = '문항 선택 →';
  $('#endline').hidden = $('.nextActions').hidden = true;
  $('#advance').hidden = false;
  screen('reaction');
  $('#say').classList.remove('done');
  beat = 0;
  $('#verdict').dataset.win = String(grade.winner === 'me' || grade.winner === 'both');
  speak();
}
function speak() {
  const [mood, line] = lines[beat];
  Panel.cut(mood, beat);
  $('.actor').setAttribute(
    'aria-label',
    {
      normal: '말을 거는',
      smug: '안경을 올리며 웃는',
      happy: '활짝 웃는',
      shock: '깜짝 놀란',
      annoyed: '이마를 짚은',
      confused: '고개를 갸웃하는',
    }[mood] + ' 한정석',
  );
  const out = $('#speech');
  $('#say').setAttribute('aria-label', '한정석. ' + line + (beat < lines.length - 1 ? ' 대화 계속' : ''));
  const shown = document.createTextNode('');
  const rest = document.createElement('span');
  rest.style.visibility = 'hidden';
  rest.setAttribute('aria-hidden', 'true');
  out.replaceChildren(shown, rest);
  let i = 0;
  function draw() {
    shown.data = line.slice(0, ++i);
    rest.textContent = line.slice(i);
    if (i < line.length) {
      typing = setTimeout(draw, /[.?!…]/.test(line[i - 1]) ? 110 : 44);
    } else completeLine();
  }
  if (reduced()) completeLine();
  else typing = setTimeout(draw, beat ? 105 : 160);
}
function completeLine() {
  clearTimeout(typing);
  typing = null;
  $('#speech').textContent = lines[beat][1];
  if (beat === lines.length - 1) {
    $('#endline').hidden = $('.nextActions').hidden = false;
    $('#advance').hidden = true;
    $('#say').classList.add('done');
    const won = $('#verdict').dataset.win === 'true';
    tone(won ? 523 : 330, 0.14);
    tone(won ? 784 : 247, 0.19, 0.11);
  } else $('#say').classList.remove('done');
}
function advance() {
  if (typing) {
    completeLine();
    return;
  }
  if (beat < lines.length - 1) {
    tone(630, 0.05);
    beat++;
    speak();
  }
}
$('#reaction').onclick = (e) => {
  if (!e.target.closest('.nextActions')) advance();
};
$('#next').onclick = () => {
  tone(660);
  Atlas.show();
};
$('#retry').onclick = () => {
  tone(400);
  revise(run.world);
};
$('#replay').onclick = () => {
  run.seek(0);
  film();
};
$('#submit').onclick = submit;
$('#classic').onclick = () => {
  tone(530, 0.12);
  Atlas.show();
};
Plate.cover();
screen('cover');
