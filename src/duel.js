// Guided exam. Keep its pencil marks and playhead separate from both the
// open-ended exam and the laboratory, including when making a copy.
const Duel = (() => {
  const key = 'paper-mechanics-notebook-v1';
  const canvas = $('#puzzlePaper'), ctx = canvas.getContext('2d');
  const faces = ['smug', 'normal', 'confused', 'smug', 'normal', 'confused', 'normal', 'smug', 'confused', 'normal'];
  const directions = ['오른쪽', '오른쪽 위', '위', '왼쪽 위', '왼쪽', '왼쪽 아래', '아래', '오른쪽 아래'];
  const actions = ['실험하기', '두 공 놓기', '추 놓기', '막대 돌리기', '공 돌리기', '튕겨 보기', '시간 재기', '1.5초에 촬영', '진자 놓기', '두 공 놓기'];
  const $face = $('.faceCut .actor');
  const book = load();
  const spins = new Map();
  let n, item, input, trial, previous, outcome, peakIndex, pickPoint;
  let state, job, start, length, painted, grading, clues, grabbed;
  let preview, cue, cueJob, cueActive, editCaption, reviewed;
  let drag, review;
  let storeFailed = false;
  const passed = (page) => Notebook.passed(book, page);
  const count = () => Notebook.count(book);
  const bank = () => book.answers[n] ?? {};
  const progress = () => count() + ' / 10';
  const title = (page) => Margin.problems[page].title;
  const showEnding = () => passed(10) && passed(book.last);
  function load() {
    try { return Notebook.read(JSON.parse(localStorage.getItem(key))); }
    catch { return Notebook.read(); }
  }
  function updateCover() {
    const label = showEnding() ? '마지막 장' : Object.keys(book.drafts).length ? '이어서' : '시작';
    $('#puzzleStart b').textContent = '조건 퍼즐 · ' + label;
    $('#openBook').textContent = count() ? '문항표 ' + count() + '/10' : '문항표';
  }
  function save() {
    book.last = n;
    book.drafts[n] = { ...input };
    try { localStorage.setItem(key, Notebook.serialize(book)); }
    catch { storeFailed = true; }
    updateCover();
  }
  function cancel() {
    cancelAnimationFrame(job);
    cancelAnimationFrame(cueJob);
    grabbed = null;
    drag = null;
  }
  function recommended() {
    if (!passed(book.last)) return book.last;
    return Notebook.next(book, book.last);
  }
  function gate(page) {
    for (const c of Notebook.chapters) {
      if (c.pages.includes(page)) break;
      const needed = c.need - Notebook.count(book, c.pages);
      if (needed > 0) return c.pages.length === 1 ? '먼저 1번을 풀어 보세요.' :
        c.pages[0] + '∼' + c.pages.at(-1) + '번 중 ' + needed + '문제를 더 풀면 다음 장이 열립니다.';
    }
    return '';
  }
  function showBook() {
    cancel();
    screen('notebook');
    const suggested = recommended();
    const rows = $('#bookPages');
    rows.replaceChildren();
    $('#bookScore').textContent = progress() + ' 해결';
    $('#bookNote').textContent = count() === 10 ? '모든 문제에 동그라미가 생겼습니다. 마지막 장에 정석이가 남긴 글이 있습니다.' :
      passed(10) ? '마지막 문제까지 풀었습니다. 빈칸을 다 채우면 정석이의 뒷이야기가 열립니다.' :
      '풀고 싶은 문제를 고르세요. 각 장에 표시된 수만큼 풀면 다음 장이 열립니다.';
    for (const c of Notebook.chapters) {
      const row = document.createElement('div');
      row.className = 'chapter';
      const mark = Notebook.count(book, c.pages);
      const chapterTitle = document.createElement('div');
      chapterTitle.className = 'chapterTitle';
      const target = c.pages[0] === 10 ? '마지막 문제' : c.pages.length === 1 ? '첫 문제' : c.need + '문제 풀기';
      chapterTitle.innerHTML = '<b>' + c.name + '</b><small>' +
        (mark >= c.need ? '통과' : target) + '</small>';
      row.append(chapterTitle);
      for (const page of c.pages) {
        const b = document.createElement('button');
        const locked = !Notebook.open(book, page);
        const partial = !passed(page) && !!book.answers[page];
        b.dataset.page = page;
        b.className = 'pageLink';
        b.classList.toggle('recommended', page === suggested);
        b.classList.toggle('solved', passed(page));
        b.setAttribute('aria-disabled', String(locked));
        if (locked) b.title = gate(page);
        const status = locked ? '잠김' : passed(page) ? '해결' : partial ? '한 길 발견' :
          book.drafts[page] ? '이어 풀기' : page === suggested ? '다음 문제' : Puzzles.question(page).title;
        b.innerHTML = '<span>' + page + '</span><div><b>' + title(page) + '</b><small>' + status + '</small></div>';
        b.onclick = () => {
          if (!locked) enter(page);
          else {
            $('#bookNote').textContent = gate(page);
            $('#bookProgress').textContent = gate(page);
          }
        };
        row.append(b);
      }
      rows.append(row);
    }
    $('#bookProgress').textContent = storeFailed ? '기록은 이 창에서만 유지됩니다.' :
      passed(10) ? '' : gate(10) || '이제 10번에 도전할 수 있습니다.';
    $('#bookEnding').hidden = !passed(10) || count() === 10;
    $('#bookResume').textContent = suggested ? suggested + '번 풀기 →' : '마지막 장 →';
    $('#bookResume').onclick = () => suggested ? enter(suggested) : ending();
  }
  function progressDots() {
    $('#duelProgress').innerHTML = Notebook.pages.map((i) =>
      '<span aria-hidden="true" class="' + (passed(i) ? 'passed ' : '') +
      (i === n ? 'here' : '') + '">' + i + '</span>').join('');
    $('#duelProgress').ariaLabel = n + '번 문제, 열 문제 중 ' + count() + '개 해결';
  }
  function choosePage(chapter) {
    const dialogue = {
      2: ['smug', '그럼 내기하자. 여기서 두 문제만 더 맞혀 봐.'],
      5: ['shock', '잠깐, 네가 맞았어? 그럼 이 그림들은 어때?'],
      8: ['annoyed', '종 치겠다. 둘 중 하나만 골라. 나도 풀어 볼게.'],
      10: ['happy', '내 답도 네 답도 5 m야. 공만 다르네. 같이 해 볼까?'],
    };
    const dialog = $('#chapterBreak'), first = chapter.pages[0];
    const todo = chapter.pages.filter((p) => !passed(p));
    const need = chapter.need - Notebook.count(book, chapter.pages);
    const [mood, line] = dialogue[first];
    $('#breakNo').textContent = (Notebook.chapters.indexOf(chapter) + 1) + '장';
    $('#breakTitle').textContent = chapter.name;
    $('#chapterBreak .actor').dataset.mood = need < chapter.need ? 'normal' : mood;
    $('#breakLine').textContent = need < chapter.need ? '한 문제 남았어. 어느 쪽으로 갈래?' : line;
    $('#breakRule').textContent = first === 10 ? '이번에는 한정석과 함께 풉니다.' :
      todo.length + '문제 중 ' + need + '문제를 풀면 통과합니다.';
    const choose = (page) => () => {
      dialog.close();
      enter(page);
    };
    const root = $('#breakOptions');
    root.replaceChildren();
    for (const page of todo) {
      const b = document.createElement('button');
      b.dataset.pick = page;
      b.innerHTML = '<span>' + page + '</span><div><b>' + title(page) + '</b><small>' +
        Margin.problems[page].hook + '</small></div><i>→</i>';
      b.onclick = choose(page);
      root.append(b);
    }
    const lastChapter = Notebook.chapter(book.last);
    const extra = lastChapter.pages.find((i) => i !== book.last && !passed(i));
    const spare = $('#extraPage');
    spare.hidden = !extra || chapter === lastChapter;
    if (!spare.hidden) {
      spare.textContent = '남겨 둔 ' + extra + '번 풀기';
      spare.onclick = choose(extra);
    }
    $('#breakMap').onclick = () => {
      dialog.close();
      showBook();
    };
    dialog.showModal();
    root.firstChild.focus({ preventScroll: true });
  }
  function speakInMargin(text, mood) {
    $face.dataset.mood = mood;
    $('#banter').textContent = text;
  }
  // On the first sheet one answer is already in pencil. By the last
  // sheet there are two of them, graded independently at first contact.
  function writtenAnswers(showResult) {
    const strip = $('#answerStrip');
    strip.hidden = n !== 1 && n !== 10;
    if (strip.hidden) return;
    const actual = (ok) => showResult && ok ? ' class="actual"' : '';
    if (n === 1) {
      const answers = Puzzles.question(n).answers;
      strip.innerHTML = '<small>내 답</small>' + answers.map((m, i) =>
        '<span' + actual(showResult && Puzzles.same(trial.sim.hits[0]?.x, m)) + '><i' +
        (m === 6 ? ' class="filled" aria-label="칠한 답 2번"' : '') + '>' + (i + 1) + '</i>' + m + ' m</span>').join('');
    } else {
      strip.innerHTML = ['A', 'B'].map((id, i) =>
        '<span' + actual(showResult && Puzzles.same(trial.sim.landings?.[id]?.x, 5)) +
        '><small>' + (i ? '정석이의 답' : '내 답') + '</small> ' + id + '　5 m</span>').join('');
    }
  }
  function enter(page, fromEnding = false) {
    if (!Notebook.open(book, page)) return;
    cancel();
    n = page;
    review = fromEnding && passed(page);
    item = Margin.problems[n];
    input = { ...(book.drafts[n] ?? Puzzles.defaults(n)) };
    preview = null;
    clues = 0;
    $('#clueLines').replaceChildren();
    previous = null;
    if (n === 6 && book.answers[n]) {
      const low = bank().low;
      const sameLow = low && low.bounce === input.bounce && low.grip === input.grip;
      const first = sameLow && bank().high ? bank().high : low ?? bank().high;
      previous = Puzzles.replay(n, first);
    }
    screen('duel');
    progressDots();
    $('#duelNo').textContent = n + '.';
    $('#duelTitle').textContent = item.title;
    $('#duelGoal').textContent = item.goal.replace(/(\d) (m|kg|N)/g, '$1\u00a0$2');
    $('#tryPuzzle').lastChild.textContent = actions[n - 1];
    icon($('#tryPuzzle i'), n === 8 ? 'camera' : 'play');
    $('#duelFacts').textContent = item.facts;
    canvas.ariaLabel = item.goal + ' ' + item.cue + ' 아래의 설정으로도 조작할 수 있습니다.';
    icon($('#duelSound'), unmuted ? 'speaker' : 'mute', unmuted ? '소리 끄기' : '소리 켜기');
    $('#showTrace').setAttribute('aria-pressed', 'true');
    controls();
    if (!review) save();
    editPaper();
    if (review) play(bank().win ?? bank().high, true);
    tone(560, 0.07);
    $('.challenge h2').focus({ preventScroll: true });
  }
  function redraw() {
    if (phase !== 'duel' || !trial) return;
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const dpi = Math.min(3, Math.max(1.5, window.devicePixelRatio));
    const w = Math.round(box.width * dpi), h = Math.round(box.height * dpi);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.clearRect(0, 0, w, h);
    const compare = !$('#showTrace').hidden && $('#showTrace').getAttribute('aria-pressed') === 'true' ? previous : null;
    pickPoint = PuzzleInk.draw(ctx, w, h, {
      trial: cue ?? trial, input, compare, peakIndex, compact: box.width < 580, width: box.width,
      interactive: true, pendingKick: cue ? trial.kick : null, drag, routes: bank(),
    });
  }
  new ResizeObserver(redraw).observe(canvas);
  document.fonts.ready.then(redraw);

  function set(key, value) {
    if (state !== 'edit' || value === input[key]) return;
    const c = Puzzles.controls[n].find((c) => c.key === key);
    if (!c?.values.includes(value)) return;
    input[key] = value;
    trial = Puzzles.prepare(n, input);
    readControls();
    if (key === 'when' || cueActive) previewKick(true);
    else redraw();
    if (!grabbed) save();
    tone(390 + 26 * c.values.indexOf(value), 0.04, 0, 0.022);
  }
  // Scrub only up to the chosen instant, without revealing the outcome.
  // A new mass or surface invalidates the unforced trajectory. Moving
  // the time backwards, or choosing a different ball, can reuse it.
  function previewKick(active) {
    cancelAnimationFrame(cueJob);
    const b = $('#cueSwitch');
    cue = null;
    cueActive = active;
    b.setAttribute('aria-pressed', String(active));
    b.textContent = active ? '출발 장면으로' : '튕기기 직전 보기';
    if (!active) {
      $('#howTo').textContent = editCaption;
      redraw();
      return;
    }
    preview = Evidence.preview(n, input, preview);
    const { record } = preview;
    const draw = () => {
      if (!record.seek(trial.kick.tick, performance.now() + 7)) {
        $('#howTo').textContent = '튕기기 직전까지 계산 중…';
        cueJob = requestAnimationFrame(draw);
        return;
      }
      cue = record;
      $('#howTo').textContent = Evidence.before(n, record.sim, input);
      redraw();
    };
    draw();
  }
  $('#cueSwitch').onclick = () => previewKick(!cueActive);
  function controls() {
    const root = $('#variables');
    root.replaceChildren();
    for (const c of Puzzles.controls[n]) {
      const group = document.createElement('div');
      group.className = 'dial';
      group.dataset.variable = c.key;
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', c.title);
      group.innerHTML = '<div><span>' + c.title + '</span>' + (c.labels ? '' : '<output></output>') + '</div>';
      const row = document.createElement('div');
      row.className = c.labels ? 'choiceRow' : 'stepRow';
      if (c.key === 'arm') {
        group.firstElementChild.innerHTML = '<span>B에서 축까지 (m)</span><span>내 기록 (rad/s)</span>';
        row.className = 'pivotTests';
        for (const arm of c.values) {
          const b = document.createElement('button');
          b.innerHTML = '<b>' + arm + '</b><span></span>';
          b.onclick = () => set(c.key, arm);
          row.append(b);
        }
      } else if (c.labels) {
        c.labels.forEach((label, i) => {
          const b = document.createElement('button');
          b.textContent = label;
          b.setAttribute('aria-label', c.title + ' ' + (n === 5 ? directions[i] : label));
          b.onclick = () => set(c.key, c.values[i]);
          row.append(b);
        });
      } else {
        const stepper = (sign) => {
          const b = document.createElement('button');
          b.textContent = sign === -1 ? '−' : '+';
          b.ariaLabel = c.title + (sign === -1 ? ' 줄이기' : ' 늘리기');
          b.onclick = () => set(c.key, c.values[c.values.indexOf(input[c.key]) + sign]);
          return b;
        };
        const track = document.createElement('input');
        track.type = 'range';
        track.min = 0;
        track.max = c.values.length - 1;
        track.step = 1;
        track.ariaLabel = c.title;
        track.oninput = () => set(c.key, c.values[+track.value]);
        row.append(stepper(-1), track, stepper(1));
      }
      group.append(row);
      root.append(group);
    }
    $('#duel').dataset.page = n;
    canvas.dataset.interactive = String(![6, 10].includes(n));
  }
  function readControls() {
    const root = $('#variables');
    for (const [i, c] of Puzzles.controls[n].entries()) {
      const g = root.children[i], row = g.lastElementChild;
      const x = input[c.key], j = c.values.indexOf(x);
      if (c.key === 'arm') {
        [...row.children].forEach((b, i) => {
          const arm = c.values[i], value = spins.get(arm);
          b.setAttribute('aria-pressed', String(i === j));
          b.lastElementChild.textContent = value ? Margin.fmt(value) : '·';
          b.ariaLabel = arm + ' m, ' + (value ? Margin.fmt(value) + ' rad/s' : '아직 측정 안 함');
          b.style.setProperty('--height', (value || 0) * 25 + '%');
        });
      } else if (c.labels) {
        [...row.children].forEach((el, k) => el.setAttribute('aria-pressed', String(k === j)));
      } else {
        const text = (['grip', 'bounce', 'when'].includes(c.key) ? Margin.fmt(x) : x) + (c.unit ? ' ' + c.unit : '');
        g.querySelector('output').textContent = text;
        const range = g.querySelector('input');
        range.value = j;
        range.setAttribute('aria-valuetext', text);
        range.style.setProperty('--fill', 100 * j / (c.values.length - 1) + '%');
        row.firstElementChild.disabled = j === 0;
        row.lastElementChild.disabled = j === c.values.length - 1;
      }
    }
  }
  function stage(name) {
    state = name;
    $('#duel').dataset.state = name;
    if (name === 'loading' || name === 'result' || name === 'edit') writtenAnswers(name === 'result');
    $('#adjustments').hidden = name !== 'edit';
    $('#duelResult').hidden = name !== 'result';
    $('#duelTransport').hidden = name === 'edit' || name === 'result';
    $('#moments').hidden = name !== 'result' && !(reviewed && (name === 'play' || name === 'paused'));
    if (name === 'result' || name === 'play') clearMoment();
    $('#cueSwitch').hidden = name !== 'edit' || input.when == null;
    if (name !== 'edit') { cue = null; cueActive = false; }
    $('#duelStamp').hidden = true;
    $('#resetPuzzle').hidden = name !== 'edit';
    $('#duelSaved').hidden = name !== 'edit' || !Object.keys(bank()).length;
    $('#duelSaved').textContent = passed(n) ? '해결' : bank().low ? '낮은 길 ✓' : '높은 길 ✓';
    $('#openRecord').hidden = !Object.keys(bank()).length || name !== 'edit';
    $('#openOther').hidden = n !== 6 || !passed(n) || name !== 'edit';
    $('#openRecord').textContent = n === 6 && passed(n) ? '낮은 길 보기' : '내 풀이 보기';
    $('#makeShort').hidden = name !== 'result';
    $('#copyPuzzle').hidden = !['edit', 'result'].includes(name);
    $('#showTrace').hidden = !previous || ![1, 5, 6, 7, 8, 9, 10].includes(n);
    $('#showTrace').textContent = n === 9 ? '지난 속력' : '지난 궤적';
    $('#duelHint').disabled = name === 'loading';
  }
  function editPaper(message, suggestion) {
    cancel();
    outcome = peakIndex = null;
    stage('edit');
    trial = Puzzles.prepare(n, input);
    readControls();
    editCaption = message || item.cue;
    previewKick(false);
    const partial = n === 6 && book.answers[n] && !passed(n);
    speakInMargin(suggestion || (partial ? (bank().low ? '낮은 길은 찾았어. 높게 튀어도 12 m가 나올까?' :
      '이번엔 낮게 튀겨서 같은 곳에 보내 볼래?') : item.opening), suggestion ? 'normal' : faces[n - 1]);
  }
  // These drawings use pointer events exclusively. Prevent a quick
  // release from turning the next tap on the play button into a fling stop.
  canvas.addEventListener('touchstart', (e) => {
    if (e.cancelable && state === 'edit' && canvas.dataset.interactive === 'true') e.preventDefault();
  }, { passive: false });
  canvas.onpointerdown = (e) => {
    if (state !== 'edit' || grabbed || !e.isPrimary || e.button !== 0 || canvas.dataset.interactive !== 'true') return;
    if (n === 3) {
      const [fx, fy] = coordinates(e), pair = pickPoint(fx, fy);
      if (!pair) return;
      drag = { key: pair[0], tap: pair[1], x: e.clientX, y: e.clientY, fx, fy };
    }
    canvas.setPointerCapture(e.pointerId);
    grabbed = { id: e.pointerId, before: { ...input } };
    move(e);
  };
  function coordinates(e) {
    const b = canvas.getBoundingClientRect();
    return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height];
  }
  function move(e) {
    if (grabbed?.id !== e.pointerId || state !== 'edit') return;
    const [fx, fy] = coordinates(e);
    if (drag) {
      drag.fx = fx;
      drag.fy = fy;
      drag.moved ||= Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5;
      redraw();
      const [, target] = pickPoint(fx, fy);
      $('#howTo').textContent = drag.key.slice(4) + ' kg ' + ['빼기', 'A에 걸기', 'B에 걸기'][target];
      return;
    }
    const pair = pickPoint?.(fx, fy);
    if (pair) set(...pair);
  }
  canvas.onpointermove = move;
  // Preview the same drawing while dragging. A cancelled placement
  // must not overwrite the student's last answer in the notebook.
  function finishPlacement(commit) {
    if (!grabbed) return;
    const { before, id } = grabbed;
    grabbed = null;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    if (drag) {
      drag = null;
      $('#howTo').textContent = editCaption;
      redraw();
    }
    if (Object.keys(before).every((key) => input[key] === before[key])) return;
    if (commit) return save();
    input = before;
    trial = Puzzles.prepare(n, input);
    readControls();
    previewKick(cueActive);
  }
  canvas.onpointerup = (e) => {
    if (grabbed?.id !== e.pointerId || state !== 'edit') return;
    const [x, y] = coordinates(e);
    const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
    if (inside) {
      move(e);
      if (drag) set(...(drag.moved ? pickPoint(x, y) : [drag.key, drag.tap]));
    }
    finishPlacement(inside);
  };
  canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
    if (grabbed?.id === e.pointerId) finishPlacement(false);
  };
  window.addEventListener('blur', () => finishPlacement(false));
  $('#resetPuzzle').onclick = () => {
    input = Puzzles.defaults(n);
    save();
    editPaper();
  };
  $('#showTrace').onclick = (e) => {
    const b = e.currentTarget;
    b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
    redraw();
  };

  // Resolve contact frames in short batches. The player, manual scrubber
  // and video recorder all use these immutable poses, including failures.
  function play(inputToShow = input, fromRecord = false) {
    cancel();
    stage('loading');
    $('#howTo').textContent = '실험 준비 중…';
    $('#duelFast').disabled = $('#duelSeek').disabled = $('#duelPause').disabled = true;
    input = { ...inputToShow };
    trial = Puzzles.prepare(n, input);
    trial.start();
    grading = !fromRecord;
    reviewed = false;
    $('#duelFast').textContent = '결과 보기';
    pencil();
    const compute = () => {
      if (!trial.seek(Infinity, performance.now() + 10)) {
        job = requestAnimationFrame(compute);
        return;
      }
      outcome = Puzzles.evaluate(trial);
      markMoments();
      peakIndex = n === 9 ? trial.poses.findIndex((p) => Puzzles.speed(p) === outcome.peak) : null;
      $('#duelFast').disabled = $('#duelSeek').disabled = $('#duelPause').disabled = false;
      $('#duelSeek').max = trial.end;
      length = Math.min(5200, Math.max(2200, trial.sim.t * 1550));
      if (n === 9) length = 3250;
      restart();
    };
    compute();
  }
  function clearMoment() {
    for (const b of $('#moments').children) b.setAttribute('aria-pressed', 'false');
  }
  function markMoments() {
    const root = $('#moments');
    root.replaceChildren();
    for (const moment of Evidence.moments(trial, input)) {
      const b = document.createElement('button');
      const caption = Margin.fmt(moment.time) + '초';
      b.innerHTML = '<b>' + moment.label + '</b><span>' + caption + '</span>';
      b.ariaLabel = moment.label + ' ' + caption + ' 보기. ' + moment.detail;
      b.onclick = () => {
        pause();
        frame(moment.tick);
        b.setAttribute('aria-pressed', 'true');
        $('#howTo').textContent = moment.detail;
        $('#duelClock').textContent = Margin.fmt(moment.time) + ' s';
      };
      root.append(b);
    }
  }
  function restart() {
    painted = -1;
    trial.seek(0);
    speakInMargin(item.opening, faces[n - 1]);
    frame(0);
    resume();
  }
  function frame(tick) {
    trial.seek(tick);
    const s = trial.sim;
    $('#duelSeek').value = trial.tick;
    $('#duelSeek').style.setProperty('--fill', 100 * trial.tick / trial.end + '%');
    $('#duelSeek').setAttribute('aria-valuetext', Margin.fmt(s.t) + '초');
    $('#duelClock').textContent = Margin.fmt(s.t) + ' s';
    let read;
    if (n === 2 || n === 3 || n === 4 || n === 8 || n === 10) read = Margin.measure(n, s);
    else if (n === 6 && s.hits.length) read = '첫 착지 ' + Margin.fmt(s.hits[0].x) + ' m';
    else if (n === 5) read = s.angularSpeed < 0 ? '시계 방향' : '반시계 방향';
    else read = 'A ' + Margin.fmt(Puzzles.speed(s)) + ' m/s';
    if (n === 9 && trial.tick >= peakIndex) read += ' · 최고 ' + Margin.fmt(outcome.peak) + ' m/s';
    $('#howTo').textContent = read;
    if (state === 'paused') clearMoment();
    if (state === 'play' && painted >= 0 && trial.tick > painted) {
      if (s.kickUsed && !trial.poses[painted].kickUsed) tone(294, 0.14, 0, 0.052, 'triangle');
      if (s.lastContact && s.lastContact !== trial.poses[painted].lastContact) tone(187, 0.1, 0, 0.065, 'triangle');
    }
    painted = trial.tick;
    redraw();
  }
  function update(now) {
    const tick = Math.min(trial.end, Math.max(0, Math.floor((now - start) / length * trial.end)));
    frame(tick);
    if (tick >= trial.end) finish();
    else job = requestAnimationFrame(update);
  }
  function resume() {
    cancel();
    stage('play');
    icon($('#duelPause'), 'pause', '일시정지');
    start = performance.now() - length * trial.tick / trial.end;
    job = requestAnimationFrame(update);
  }
  function pause() {
    cancel();
    stage('paused');
    icon($('#duelPause'), 'play', '재생');
  }
  function skip() {
    cancel();
    frame(trial.end);
    finish();
  }
  function fanfare() {
    for (const [i, f] of [523, 659, 784, 1046].entries()) tone(f, 0.18, i * 0.078, 0.052);
  }
  function routeTrace(route) {
    const solution = bank()[route === 'high' ? 'low' : 'high'];
    if (!solution) return;
    previous = Puzzles.replay(6, solution);
    $('#showTrace').setAttribute('aria-pressed', 'true');
  }
  function finish() {
    cancel();
    const { pass, route, peak } = outcome;
    const before = Notebook.pending(book);
    if (grading) {
      const rec = Notebook.mark(book, n, input, outcome);
      outcome.first = rec.first;
      outcome.unlock = rec.gained && before !== Notebook.pending(book);
      grading = false;
      save();
    }
    if (!reviewed && n === 6 && pass && passed(6)) routeTrace(route);
    stage('result');
    const partial = n === 6 && pass && !passed(n);
    const won = pass && !partial;
    const result = $('#duelResult');
    result.dataset.won = String(pass);
    progressDots();
    const s = trial.sim;
    if (n === 4) spins.set(input.arm, s.value);
    const detail = Margin.measure(n, s, peak);
    $('#howTo').textContent = detail;
    const line = Margin.comment(n, s, outcome, bank());
    speakInMargin(line, pass ? (n === 10 || partial ? 'happy' : 'shock') : 'confused');
    const label = !pass ? '다시 도전' : partial ? (route === 'low' ? '낮은 길 발견' : '높은 길 발견') :
      n === 10 ? '공동 정답!' : '정답!';
    $('#resultGrade').textContent = label;
    const next = Notebook.next(book, n), chapter = Notebook.pending(book);
    const chooseNext = chapter && (outcome.unlock || chapter.pages.filter((p) => !passed(p)).length > 1);
    const endingNow = won && (review || n === 10 || count() === 10);
    let note;
    if (!pass) {
      if (n === 4) {
        const bestSpin = Math.max(...spins.values());
        note = '내 최고 기록 ' + Margin.fmt(bestSpin) + ' rad/s';
      } else note = Margin.observation(n, s, outcome);
    } else if (partial) note = outcome.first ? '첫 궤적을 남겼어요. 다른 길도 찾아보세요.' : '이 길은 이미 찾았어요. 다른 높이에 도전하세요.';
    else if (n === 10) note = Margin.fmt(Math.abs(s.landings.A.t - s.landings.B.t)) + '초 차이로 같은 곳에 착지했어요.';
    else if (review) note = '공동 답안지에 남긴 풀이입니다.';
    else if (endingNow) note = count() === 10 ? '열 문제를 모두 풀었습니다.' : '마지막 종이 울렸습니다.';
    else if (outcome.unlock) note = count() + '문제 해결 · 다음 장이 열렸어요.';
    else note = count() + '문제 해결' + (chooseNext ? ' · 다음 문제를 고르세요.' : next ? ' · 다음은 ' + title(next) : '');
    $('#resultDetail').textContent = storeFailed ? '기록은 이 창에서만 유지됩니다.' : note;
    const stamp = $('#duelStamp');
    stamp.textContent = partial ? '1 / 2' : n === 10 ? '공동 정답' : '정답';
    stamp.hidden = !pass;
    $('#revisePuzzle').hidden = !won;
    const action = $('#duelNext');
    action.textContent = !pass ? '다시 놓기' : partial ? '다른 길 찾기 →' :
      endingNow ? '마지막 장 →' : chooseNext ? (outcome.unlock ? '다음 장 →' : '문제 고르기 →') :
      next ? next + '번 풀기 →' : '문항표 →';
    action.onclick = !won ? reviseTrial : endingNow ? ending : chooseNext ? () => choosePage(chapter) :
      next ? () => enter(next) : showBook;
    if (!reviewed) {
      if (pass) fanfare();
      else tone(220, 0.16, 0, 0.035);
    }
    reviewed = true;
    $('#duelFast').textContent = '결과로';
    redraw();
  }
  function reviseTrial() {
    review = false;
    const text = !outcome.pass && n !== 6 ? $('#howTo').textContent : '';
    if (n !== 6 || !Object.keys(bank()).length || outcome.pass) previous = trial;
    if (n === 6 && outcome.pass && !passed(6)) $('#showTrace').setAttribute('aria-pressed', 'true');
    editPaper(text ? '직전 ' + text : undefined, outcome.pass ? '' : $('#banter').textContent);
  }
  function ending() {
    cancel();
    screen('lastPage');
    const all = count() === 10;
    $('#lastPage').dataset.full = String(all);
    $('#endingTitle').textContent = all ? '두 사람이 낸 첫 문제' : '우리 둘 다 정답';
    $('#endingScore').textContent = count() + ' / 10';
    $('#farewell').textContent = all ? '잠깐, 뒷장 비었다. 이번엔 우리가 문제 낼까?' :
      '선생님, 저희 답이 같은데요. 풀이가 좀 깁니다.';
    $('#endingLine').textContent = all ? '종이 울리고도 우리는 한참 남았다. 빈 종이 맨 위에 정석이가 썼다. “11.”' :
      '마지막 답 옆에 정석이가 동그라미를 그렸다. 아직 빈칸이 남았다. 전부 채우면 뒷장이 열린다.';
    $('#closingMarks').innerHTML = Notebook.pages.map((i) => '<button data-review="' + i +
      '" class="' + (passed(i) ? 'solved' : '') + '" aria-label="' + i + '번 ' + title(i) +
      (passed(i) ? ' 해결' : ' 미해결') + '">' + i + '</button>').join('');
    for (const b of $('#closingMarks').children) b.onclick = () => enter(+b.dataset.review, true);
    $('#postscript').textContent = all ? '11번 만들기 →' : '빈칸 채우기 →';
    $('#postscript').onclick = all ? () => Afterword.compose(ending) : () => enter(Notebook.next(book, 10));
    $('#openPhotoDesk').textContent = '방과 후 사진부　' + PhotoClub.count() + '/3';
    fanfare();
  }

  function nextClue() {
    const li = document.createElement('li');
    li.textContent = item.hints[clues++];
    $('#clueLines').append(li);
    $('#moreClues').textContent = clues === 1 ? '원리 보기' : clues === 2 ? '풀이 예시 보기' : '다시 실험하기';
  }
  function showClues() {
    if (state === 'play') pause();
    $('#clueTitle').textContent = n + '. ' + item.title;
    if (!clues) nextClue();
    $('#clue').showModal();
  }
  $('#moreClues').onclick = () => clues < 3 ? nextClue() : $('#clue').close();
  $('#duelHint').onclick = showClues;
  $('#duelSound').onclick = () => {
    $('#audio').click();
    icon($('#duelSound'), unmuted ? 'speaker' : 'mute', unmuted ? '소리 끄기' : '소리 켜기');
  };
  $('#duelSeek').oninput = (e) => {
    pause();
    frame(+e.target.value);
  };
  $('#duelPause').onclick = () => state === 'play' ? pause() : resume();
  $('#duelFast').onclick = skip;
  $('#tryPuzzle').onclick = () => play();
  $('#duelAgain').onclick = restart;
  $('#revisePuzzle').onclick = reviseTrial;
  $('#openRecord').onclick = () => play(bank().win ?? bank().low ?? bank().high, true);
  $('#openOther').onclick = () => play(bank().high, true);
  $('#copyPuzzle').onclick = () => {
    cancel();
    Lab.copyExam(trial.level, trial);
    Workspace.returnLink(n + '번 문제로 돌아가기', () => {
      screen('duel');
      icon($('#duelSound'), unmuted ? 'speaker' : 'mute', unmuted ? '소리 끄기' : '소리 켜기');
      if (cueActive) previewKick(true);
      else redraw();
      $('.challenge h2').focus({ preventScroll: true });
    });
  };
  $('#makeShort').onclick = () => {
    const other = n === 6 && outcome.pass && passed(6) ?
      { record: previous, input: outcome.route === 'low' ? bank().high : bank().low } : null;
    Studio.open(trial, input, other);
  };
  $('#endingFilm').onclick = () => {
    const settings = book.answers[10].win;
    Studio.open(Puzzles.replay(10, settings), settings);
  };
  $('#showSheet').onclick = () => AnswerSheet.open(book, PhotoClub.count() === 3);
  $('#openPhotoDesk').onclick = () => PhotoClub.open((showSheet) => {
    ending();
    if (showSheet) $('#showSheet').click();
  });
  const supplement = $('#supplement');
  function extras() {
    screen('cover');
    $('#extraPhotos b').textContent = '방과 후 사진부　' + PhotoClub.count() + '/3';
    supplement.showModal();
  }
  $('#openSupplement').onclick = extras;
  $('#extraPhotos').onclick = () => {
    supplement.close();
    PhotoClub.open(extras, '별책 부록');
  };
  $('#extraAuthor').onclick = () => {
    supplement.close();
    Afterword.compose(extras, '별책 부록');
  };
  $('#duelBook').onclick = $('#endingBook').onclick = showBook;
  $('#openBook').onclick = () => {
    supplement.close();
    showBook();
  };
  $('#bookHome').onclick = $('#endingHome').onclick = () => screen('cover');
  $('#bookEnding').onclick = ending;
  $('#readCode').onclick = () => Afterword.read(showBook);
  $('#coverCode').onclick = () => Afterword.read();
  $('#bookClassic').onclick = () => Atlas.show();
  $('#puzzleStart').onclick = () => {
    supplement.close();
    if (showEnding()) return ending();
    const chapter = Notebook.pending(book);
    if (!passed(book.last) || !chapter) return enter(recommended() ?? 1);
    showBook();
    choosePage(chapter);
  };
  window.addEventListener('blur', () => {
    if (phase === 'duel' && state === 'play') pause();
  });
  document.addEventListener('keydown', (e) => {
    if ($('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (phase === 'notebook') {
      if (e.key === 'Escape') screen('cover');
      if (/^[0-9]$/.test(e.key)) enter(+e.key || 10);
      return;
    }
    if (phase === 'lastPage' && e.key === 'Escape') return showBook();
    if (phase !== 'duel') return;
    if (grabbed) {
      if (e.key === 'Escape') finishPlacement(false);
      return;
    }
    if (e.key === 'Escape') return showBook();
    if (e.key === '?' && state !== 'loading') return showClues();
    if (e.target.closest('button, input') || ![' ', 'Enter'].includes(e.key)) return;
    e.preventDefault();
    if (state === 'edit') play();
    else if (state === 'result') $('#duelNext').click();
    else if (state !== 'loading') e.key === 'Enter' ? skip() : $('#duelPause').click();
  });
  updateCover();
})();
