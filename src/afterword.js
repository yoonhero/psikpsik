// A film and its playable question share only the versioned settings.
// Retain the short code when the document is opened from a local file.
const ProblemLink = (() => {
  const web = ['http:', 'https:'].includes(location.protocol);
  const name = web ? '문제 링크' : '문제 코드';
  async function copy(code, field, status) {
    const text = web ? location.origin + location.pathname + '#11=' + code : code;
    field.hidden = true;
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = name + '를 복사했습니다. 문제 코드 ' + code;
    } catch {
      field.hidden = false;
      field.value = text;
      field.select();
      status.textContent = '선택된 ' + name + '를 복사하세요.';
    }
  }
  return { label: name + ' 복사', copy };
})();

// The two desk mates have handed in the paper. A separate prediction
// problem can be played from its code, without opening the saved exam.
const Afterword = (() => {
  const canvas = $('#quizPaper'), ctx = canvas.getContext('2d');
  const select = $('#sourceQuestion'), answers = $('#quizAnswers');
  const home = () => screen('cover');
  let n, input, trial, question, chosen, author, leave, job, mode, version, turn;
  for (const page of Notebook.pages) {
    const option = document.createElement('option');
    option.value = page;
    option.textContent = page + '번  ' + Puzzles.question(page).title;
    select.append(option);
  }
  const heading = () => $('.backTitle h2').focus({ preventScroll: true });
  function draw() {
    if (phase !== 'afterword' || !trial) return;
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const w = Math.round(box.width * 2), h = Math.round(box.height * 2);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.clearRect(0, 0, w, h);
    // The completed run exists before a number is picked. Restrict the
    // drawing to the initial conditions until the student commits to one.
    const preview = mode === 'ready' || mode === 'computing';
    const view = preview ? Object.assign(Object.create(trial), { sim: null, tick: 0 }) : trial;
    const compare = turn && mode === 'done' && [1, 5, 6, 9, 10].includes(n) ? turn.trial : null;
    PuzzleInk.draw(ctx, w, h, { trial: view, input, compact: box.width < 580, quiz: true, compare });
  }
  new ResizeObserver(draw).observe(canvas);
  document.fonts.ready.then(draw);

  function stage(next) {
    mode = next;
    const edit = next === 'edit', busy = next === 'computing' || next === 'playing';
    const won = !!turn && next === 'done' && turn.solved;
    $('#trySetup').hidden = busy;
    $('#tryOriginal').hidden = author || busy;
    $('#tryOriginal').textContent = '본시험 ' + n + '번 ↗';
    $('#quizEdit').hidden = !edit && !turn;
    $('#quizInputs').hidden = won;
    $('#sourceLabel').hidden = !edit || !!turn;
    $('#predict').hidden = !!turn || edit || next === 'computing';
    $('#changeSetup').hidden = !!turn || edit || !author || busy;
    $('#copyCode').hidden = $('#afterVideo').hidden = turn ? !won : edit || busy;
    $('#copyCode').textContent = (won ? '바꾼 ' : '') + ProblemLink.label;
    $('#turnQuiz').hidden = !!turn || version === 1 || next !== 'done';
    $('#correction').hidden = $('#originalQuiz').hidden = !turn;
    $('#correction').dataset.won = String(won);
    $('#turnHint').hidden = won || busy;
    $('#setQuestion').textContent = !turn ? '문제 만들기 →' : won ? '다시 보기' :
      next === 'playing' ? '결과 보기' : '실험하기';
    $('#setQuestion').disabled = next === 'computing';
    for (const field of $('#quizInputs').children) field.querySelector('select').disabled = busy;
    $('#quizTime').textContent = '';
    $('#quizMessage').textContent = turn ? '' : edit ? '조건을 바꾸면 실험 결과에 맞춰 보기 다섯 개가 생깁니다.' :
      next === 'computing' ? '실험으로 보기를 검산하고 있어요…' : '';
    $('#manualCopy').hidden = true;
    $('#checkQuiz').disabled = next === 'ready' || next === 'computing';
    $('#checkQuiz').classList.toggle('solid', next !== 'done' || version === 1);
    $('#setQuestion').classList.toggle('solid', !won);
    $('#checkQuiz').textContent = next === 'playing' ? '결과 보기' : next === 'done' ? '다시 보기' : '실험하기';
  }
  function describe() {
    $('#quizAsk').textContent = Prediction.questions[n];
    $('#quizSetup').textContent = Prediction.setup(n, input);
    $('#quizPhysics').textContent = Margin.problems[n].facts;
    canvas.ariaLabel = $('#quizAsk').textContent + ' ' + $('#quizSetup').textContent;
    draw();
  }
  function setup() {
    trial = Puzzles.prepare(n, input);
    describe();
    if (turn) {
      $('#turnTarget').textContent = '꼬리 문제　목표 ' + turn.target;
      $('#turnStatus').textContent = '원래 결과는 ' + turn.original + '입니다. 조건을 바꿔 목표에 맞춰 보세요.';
      $('#setQuestion').disabled = Prediction.encode(n, input) === turn.question.code;
    }
  }
  function configure(page, a = Puzzles.defaults(page)) {
    n = page;
    input = { ...a };
    select.value = n;
    stage('edit');
    const root = $('#quizInputs');
    root.replaceChildren();
    for (const variable of Puzzles.controls[n]) {
      const { key, title, labels, values, unit } = variable;
      const row = document.createElement('label');
      row.textContent = title;
      const drop = document.createElement('select');
      for (const [i, v] of values.entries()) {
        const label = labels ? labels[i] : v + (unit ? ' ' + unit : '');
        drop.append(new Option(label, String(v), false, input[key] === v));
      }
      drop.onchange = () => {
        input[key] = Number(drop.value);
        if (turn) stage('edit');
        setup();
      };
      row.append(drop);
      root.append(row);
    }
    setup();
  }
  function choose(index) {
    if (mode !== 'ready') return;
    chosen = index;
    [...answers.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === chosen)));
    $('#checkQuiz').disabled = false;
    pencil();
  }
  function prepare() {
    if (!turn) chosen = null;
    setup();
    stage('computing');
    if (turn) $('#turnStatus').textContent = '바꾼 조건으로 실험 중…';
    trial.start();
    const compute = () => {
      if (!trial.seek(Infinity, performance.now() + 10)) {
        job = requestAnimationFrame(compute);
        return;
      }
      question = Prediction.create(trial, input, version);
      if (turn) return experiment();
      answers.replaceChildren();
      for (const [i, value] of question.choices.entries()) {
        const b = document.createElement('button');
        b.innerHTML = '<span>' + Prediction.numbers[i] + '</span> ' + value;
        b.setAttribute('aria-pressed', 'false');
        b.onclick = () => choose(i);
        answers.append(b);
      }
      $('#quizGrade').textContent = '결과를 예상해 보세요.';
      $('#quizExplain').textContent = '실험값에 가장 가까운 보기를 고르세요. 측정값은 소수 둘째 자리까지 표시합니다.';
      stage('ready');
      draw();
      heading();
    };
    compute();
  }
  function finish() {
    cancelAnimationFrame(job);
    trial.seek(trial.end);
    if (turn) turn.solved = question.choices[question.correct] === turn.task.value;
    stage('done');
    draw();
    $('#quizTime').textContent = Margin.fmt(trial.sim.t) + ' s';
    if (turn) {
      const actual = question.choices[question.correct];
      const label = actual + ' ' + question.unit;
      if (turn.solved) {
        pencil();
        $('#turnTarget').textContent = '정답!　' + turn.original + ' → ' + label;
        $('#turnClue').hidden = true;
        $('#turnStatus').textContent = question.insight + ' 바꾼 문제를 친구에게 내 볼까요?';
      } else {
        $('#turnStatus').textContent = '이번엔 ' + label + '. ' + question.insight;
      }
      tone(turn.solved ? 784 : 294, 0.14);
      return;
    }
    const correct = chosen === question.correct;
    const b = answers.children[question.correct];
    b.classList.add('answer');
    b.ariaLabel = '정답 ' + b.textContent;
    $('#quizGrade').textContent = (correct ? '정답! ' : '실험 결과는 ') +
      Prediction.numbers[question.correct] + ' ' + question.choices[question.correct] + ' ' + question.unit;
    const task = version === 2 && SecondTry.task(question, chosen);
    const feedback = task?.feedback ? '\n' + question.choices[chosen] + ' ' + question.unit + '? ' + task.feedback : '';
    $('#quizExplain').textContent = question.insight + feedback;
    if (task) $('#turnQuiz').textContent = (task.reachable ? '내가 찍은 ' : '이번에는 ') +
      task.value + ' ' + question.unit + ' 만들기 →';
    tone(correct ? 784 : 294, 0.14);
  }
  function experiment() {
    if (mode === 'playing') return finish();
    if (chosen == null) return;
    stage('playing');
    if (!turn) {
      for (const b of answers.children) {
        b.disabled = true;
        b.classList.remove('answer');
        b.removeAttribute('aria-label');
      }
      $('#quizGrade').textContent = '선택한 답은 ' + Prediction.numbers[chosen] + '번';
      $('#quizExplain').textContent = '';
    } else {
      $('#turnTarget').textContent = '꼬리 문제　목표 ' + turn.target;
      $('#turnStatus').textContent = '원래 결과는 ' + turn.original + '입니다.';
    }
    trial.seek(0);
    draw();
    const start = performance.now(), duration = Math.max(2100, Math.min(trial.poses.at(-1).t * 1550, 5400));
    const update = (t) => {
      if (t - start >= duration) return finish();
      trial.seek(Math.max(0, Math.floor((t - start) / duration * trial.end)));
      $('#quizTime').textContent = Margin.fmt(trial.sim.t) + ' s';
      draw();
      job = requestAnimationFrame(update);
    };
    job = requestAnimationFrame(update);
  }
  // The follow-up deliberately keeps the received experiment intact.
  // Only the measured value matters, so any alternative solution counts.
  function revise() {
    const task = SecondTry.task(question, chosen);
    turn = {
      task, trial, question, input, solved: false, hints: 0,
      original: question.choices[question.correct] + ' ' + question.unit,
      target: task.value + ' ' + question.unit,
    };
    $('#turnClue').hidden = true;
    $('#turnHint').textContent = '힌트';
    configure(n, input);
    heading();
  }
  function restore() {
    cancelAnimationFrame(job);
    ({ trial, question, input } = turn);
    turn = null;
    stage('done');
    describe();
    $('#quizTime').textContent = Margin.fmt(trial.sim.t) + ' s';
    heading();
  }
  function enter(back, label, challenge) {
    leave = back;
    turn = null;
    version = challenge?.version ?? 2;
    author = !challenge;
    screen('afterword');
    $('#backFromQuiz span').textContent = label;
    $('#backFromQuiz').hidden = back === home;
    if (author) configure(1);
    else {
      ({ n, input } = challenge);
      prepare();
    }
    heading();
  }
  const compose = (back, label = '마지막 장') => enter(back, label);
  function read(back = home) {
    $('#codeError').textContent = '';
    $('#paperCode').value = '';
    $('#enterCode').showModal();
    $('#readQuestion').onsubmit = (e) => {
      e.preventDefault();
      const quiz = Prediction.decode($('#paperCode').value.trim().split('#11=').at(-1));
      if (!quiz) {
        $('#codeError').textContent = '문제 코드를 확인해 주세요. P1 또는 P2로 시작해요.';
        return;
      }
      $('#enterCode').close();
      enter(back, '문항표', quiz);
    };
  }
  function release() {
    cancelAnimationFrame(job);
    trial = turn = null;
    if (!author && location.hash.startsWith('#11=')) {
      try { history.replaceState(history.state, '', location.href.split('#')[0]); }
      catch { /* Some local file viewers disallow changing the address. */ }
    }
  }
  function close(back) {
    release();
    back();
  }
  select.onchange = () => configure(Number(select.value));
  $('#turnQuiz').onclick = revise;
  $('#turnHint').onclick = () => {
    turn.hints = (turn.hints + 1) % 3;
    $('#turnClue').hidden = !turn.hints;
    $('#turnClue').textContent = turn.hints === 1 ? turn.task.clue : Prediction.setup(n, turn.task.input);
    $('#turnHint').textContent = ['힌트', '풀이 예시', '접기'][turn.hints];
  };
  $('#originalQuiz').onclick = restore;
  $('#setQuestion').onclick = () => {
    if (mode === 'playing') return finish();
    if (turn?.solved) return experiment();
    prepare();
  };
  $('#checkQuiz').onclick = experiment;
  $('#changeSetup').onclick = () => configure(n, input);
  $('#afterVideo').onclick = () => Studio.open(trial, input, null, true, version);
  $('#copyCode').onclick = () => ProblemLink.copy(question.code, $('#manualCopy'), $('#quizMessage'));
  $('#backFromQuiz').onclick = () => close(leave);
  $('#afterHome').onclick = () => close(home);
  $('#tryOriginal').onclick = () => close(() => Atlas.pick(n));
  $('#trySetup').onclick = () => {
    Lab.copyExam(trial.level, trial);
    Workspace.returnLink(author ? '출제 화면으로' : '받은 문제로', () => {
      screen('afterword');
      draw();
      heading();
    }, release);
  };
  document.addEventListener('keydown', (e) => {
    if (phase !== 'afterword' || $('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    if (e.key === 'Escape') return turn ? restore() : close(leave);
    if (e.target.closest('input, select')) return;
    if (mode === 'ready' && /^[1-5]$/.test(e.key)) choose(+e.key - 1);
  });
  const incoming = () => {
    if (phase !== 'cover' || !location.hash.startsWith('#11=')) return;
    const data = Prediction.decode(location.hash.slice(4));
    if (data) enter(home, '', data);
  };
  window.addEventListener('hashchange', incoming);
  incoming();
  return { compose, read };
})();
