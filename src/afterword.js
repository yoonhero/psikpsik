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
  let n, input, trial, question, chosen, author, leave, job, mode;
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
    const view = mode === 'ready' ? Object.assign(Object.create(trial), { sim: null, tick: 0 }) : trial;
    PuzzleInk.draw(ctx, w, h, { trial: view, input, compact: box.width < 580, quiz: true });
  }
  new ResizeObserver(draw).observe(canvas);
  document.fonts.ready.then(draw);

  function stage(next) {
    mode = next;
    const edit = next === 'edit', busy = next === 'computing' || next === 'playing';
    $('#quizEdit').hidden = !edit;
    $('#sourceLabel').hidden = !edit;
    $('#predict').hidden = edit || next === 'computing';
    $('#changeSetup').hidden = edit || !author || busy;
    $('#copyCode').hidden = $('#afterVideo').hidden = edit || busy;
    $('#quizTime').textContent = '';
    $('#quizMessage').textContent = edit ? '조건을 바꾸면 실험 결과에 맞춰 보기 다섯 개가 생깁니다.' :
      next === 'computing' ? '실험으로 보기를 검산하고 있어요…' : '';
    $('#manualCopy').hidden = true;
    $('#checkQuiz').disabled = next === 'ready' || next === 'computing';
    $('#checkQuiz').textContent = next === 'playing' ? '결과 보기' : next === 'done' ? '다시 보기' : '실험하기';
  }
  function setup() {
    trial = Puzzles.prepare(n, input);
    $('#quizAsk').textContent = Prediction.questions[n];
    $('#quizSetup').textContent = Prediction.setup(n, input);
    $('#quizPhysics').textContent = Margin.problems[n].facts;
    canvas.ariaLabel = $('#quizAsk').textContent + ' ' + $('#quizSetup').textContent;
    draw();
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
    stage('computing');
    chosen = null;
    setup();
    trial.start();
    const compute = () => {
      if (!trial.seek(Infinity, performance.now() + 10)) {
        job = requestAnimationFrame(compute);
        return;
      }
      question = Prediction.create(trial, input);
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
      $('#copyCode').textContent = ProblemLink.label;
      stage('ready');
      draw();
      heading();
    };
    compute();
  }
  function finish() {
    cancelAnimationFrame(job);
    trial.seek(trial.end);
    stage('done');
    draw();
    const correct = chosen === question.correct;
    const b = answers.children[question.correct];
    b.classList.add('answer');
    b.ariaLabel = '정답 ' + b.textContent;
    $('#quizGrade').textContent = (correct ? '정답! ' : '실험 결과는 ') +
      Prediction.numbers[question.correct] + ' ' + question.choices[question.correct] + ' ' + question.unit;
    $('#quizExplain').textContent = question.insight;
    $('#quizTime').textContent = Margin.fmt(trial.sim.t) + ' s';
    tone(correct ? 784 : 294, 0.14);
  }
  function experiment() {
    if (mode === 'playing') return finish();
    if (chosen == null) return;
    stage('playing');
    for (const b of answers.children) {
      b.disabled = true;
      b.classList.remove('answer');
      b.removeAttribute('aria-label');
    }
    $('#quizGrade').textContent = '선택한 답은 ' + Prediction.numbers[chosen] + '번';
    $('#quizExplain').textContent = '';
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
  function enter(back, label, challenge) {
    leave = back;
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
  const compose = (back) => enter(back, '마지막 장');
  function read(back = home) {
    $('#codeError').textContent = '';
    $('#paperCode').value = '';
    $('#enterCode').showModal();
    $('#readQuestion').onsubmit = (e) => {
      e.preventDefault();
      const quiz = Prediction.decode($('#paperCode').value.trim().split('#11=').at(-1));
      if (!quiz) {
        $('#codeError').textContent = '코드를 확인해 주세요. P1으로 시작하는 코드를 쓰면 됩니다.';
        return;
      }
      $('#enterCode').close();
      enter(back, '문항표', quiz);
    };
  }
  function close(back) {
    cancelAnimationFrame(job);
    trial = null;
    if (!author && location.hash.startsWith('#11=')) {
      try { history.replaceState(history.state, '', location.href.split('#')[0]); }
      catch { /* Some local file viewers disallow changing the address. */ }
    }
    back();
  }
  select.onchange = () => configure(Number(select.value));
  $('#setQuestion').onclick = prepare;
  $('#checkQuiz').onclick = experiment;
  $('#changeSetup').onclick = () => configure(n, input);
  $('#afterVideo').onclick = () => Studio.open(trial, input, null, true);
  $('#copyCode').onclick = () => ProblemLink.copy(question.code, $('#manualCopy'), $('#quizMessage'));
  $('#backFromQuiz').onclick = () => close(leave);
  $('#afterHome').onclick = () => close(home);
  document.addEventListener('keydown', (e) => {
    if (phase !== 'afterword' || $('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    if (e.key === 'Escape') return close(leave);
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
