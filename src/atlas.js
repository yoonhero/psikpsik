const Atlas = (() => {
  const roads = $('#roads');
  const key = 'paper-mechanics-results';
  const drafts = new Map();
  const papers = new Map();
  const lastMarked = new Map();
  const reviewing = new WeakMap();
  const scores = {};
  try {
    Object.assign(scores, JSON.parse(localStorage.getItem(key)));
  } catch {}
  const list = [...questions].sort((a, b) => a.no - b.no);
  const hint = $('#mapHint');
  let last = 0;
  const ink = (x, y) => `<use href="#indexBall" x="${x}" y="${y}" stroke="none"/>`;
  const path = (d, attrs = '') => `<path d="${d}" ${attrs}/>`;
  const arc = (d) => path(d, 'stroke-dasharray="3 3" stroke-width="1.15"');
  const floor = (x, y, w) =>
    `<rect x="${x}" y="${y}" width="${w}" height="6" fill="url(#paperRuling)" stroke="none"/>` +
    path(`M${x} ${y}h${w}`);
  const pin = (x, y) =>
    `<circle cx="${x}" cy="${y}" r="4.3" fill="white"/><circle cx="${x}" cy="${y}" r="1.9" fill="#171717" stroke="none"/>`;
  const vector = (
    x,
    y,
    angle,
    len,
  ) => `<g transform="translate(${x} ${y}) rotate(${angle})">${path('M0 0h' + len)}
       <path d="M${len} 0l-8 -3 2.5 3-2.5 3Z" fill="#171717" stroke="none"/></g>`;
  const sketches = [
    floor(11, 39, 55) +
      path('M66 39V80') +
      floor(66, 80, 82) +
      arc('M58 30Q118 30 138 70') +
      ink(46, 29) +
      vector(64, 29, 0, 32),
    floor(5, 69, 149) +
      ink(39, 59) +
      ink(115, 59) +
      vector(57, 59, 0, 37) +
      path('M75 25l8 13 6-16m5 18 11-11', 'stroke-width="1.4"'),
    floor(54, 4, 52) +
      path('M80 10V33M60 65V33a20 20 0 0 1 40 0v18') +
      '<circle cx="80" cy="33" r="17" fill="white"/>' +
      path('M80 16v34M63 33h34M68 21l24 24M92 21L68 45', 'stroke-width="1.1"') +
      pin(80, 33) +
      ink(60, 72) +
      ink(100, 58),
    '<g transform="rotate(-17 79 55)">' +
      path('M37 55H131', 'stroke-width="4"') +
      ink(40, 55) +
      ink(130, 55) +
      pin(79, 55) +
      '</g>' +
      vector(119, 28, -105, 24) +
      arc('M70 19q-17 4-20 20') +
      path('M45 32l5 7 7-6'),
    '<circle cx="80" cy="48" r="35" stroke-width="1.25" stroke-dasharray="4 3"/>' +
      path('M80 48H115') +
      pin(80, 48) +
      ink(115, 48) +
      vector(115, 33, -90, 28) +
      path('M41 48h8'),
    floor(6, 32, 37) +
      path('M43 32v48') +
      floor(43, 80, 111) +
      arc('M36 22Q72 22 85 70Q117 -10 147 70') +
      ink(27, 22) +
      ink(85, 70),
    floor(9, 37, 62) +
      path('M71 37v42') +
      floor(71, 79, 82) +
      ink(28, 27) +
      vector(44, 27, 0, 24) +
      '<circle cx="116" cy="42" r="24" fill="white"/><circle cx="116" cy="42" r="20.5" stroke-width=".85"/>' +
      path('M116 22v5M96 42h4M116 62v-5M136 42h-4M112 12h8m-4 0v6M116 30v12l11 5M97 27l-5-5M89 25l6-6') +
      pin(116, 42),
    floor(12, 80, 136) +
      path('M19 80V22L135 80') +
      path('M19 22L135 80h-14L19 29Z', 'fill="url(#paperRuling)"') +
      ink(50, 26) +
      path('M104 80q0-7 4-13', 'stroke-width="1.25"'),
    floor(51, 3, 58) +
      path('M80 9v10M80 19L33 52', 'stroke-width="3"') +
      pin(80, 19) +
      ink(33, 52) +
      arc('M33 52q47 50 94 0M80 19v58') +
      path('M76 77h8'),
    floor(7, 35, 81) +
      path('M88 35v46') +
      floor(88, 81, 67) +
      ink(21, 25) +
      ink(72, 25) +
      vector(35, 25, 0, 21) +
      arc('M84 25Q134 24 150 72'),
  ];
  const grade = `<svg aria-hidden="true" class="pencilMark" viewBox="0 0 50 48"><path d="M39 5C9 -1 -9 36 16 42S56 11 32 4Q24 1 16 6"/><path d="M24 2C1 6 -5 40 16 45S52 32 47 13Q43 1 24 2"/></svg>`;
  roads.insertAdjacentHTML(
    'beforebegin',
    `<svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs>
     <g id="indexBall">${Plate.sphere(10, 6)}</g>
     <pattern id="paperRuling" patternUnits="userSpaceOnUse" width="5" height="5"><path d="M-1 1l2 -2M0 5l5 -5M4 6l2 -2" stroke="#222" stroke-width=".85"/></pattern>
     </defs></svg>`,
  );
  const buttons = list.map(({ no, title }, i) => {
    const button = document.createElement('button');
    button.className = 'questionNode';
    button.dataset.question = no;
    button.innerHTML = `<b class="folioNumber">${String(no).padStart(2, '0')}${grade}</b>
      <svg class="sketch" viewBox="0 0 160 94" aria-hidden="true">${sketches[i]}</svg>
      <span class="itemTitle">${title}</span>`;
    button.onclick = () => pick(no);
    button.onmouseenter = button.onfocus = () => explain(no);
    button.onmouseleave = button.onblur = () => explain();
    roads.append(button);
    return button;
  });
  function explain(n) {
    if (n && drafts.has(n)) hint.textContent = n + '번을 풀던 곳에서 이어갑니다.';
    else if (n) hint.textContent = n + '번　' + (list[n - 1].measure || (n === 6 ? '두 번째 착지점' :
      n === 7 ? '첫 착지까지 걸린 시간' : '첫 착지점'));
    else hint.textContent = '그림을 바꿔서 정석이보다 실측값에 가까운 답을 만들자!';
  }
  function jacket() {
    const passed = Routes.completed(scores);
    const again = passed || drafts.size || Object.keys(scores).length;
    $('#start span').textContent = again ? '시험지 열기' : '시험 시작';
    $('#start small').hidden = !again;
    $('#start small').textContent = passed + ' / 10';
    const quote = $('#shout');
    if (passed === list.length) quote.innerHTML = '야, 종 쳤다!<br>잠깐만 기다려 봐.';
    else if (again) quote.innerHTML = '오늘은 또 무슨<br>그림을 그리려고?';
  }
  jacket();
  function keepDraft() {
    if (run.sim?.done || review(run)) return;
    if (
      run.sim ||
      run.retainedPaper ||
      mine !== null ||
      run.kick ||
      run.undo.length ||
      run.redo.length ||
      Objects.list(run.world).length
    )
      drafts.set(level.no, { run, answer: mine });
    else drafts.delete(level.no);
    jacket();
  }
  function show() {
    Workspace.leave();
    screen('atlas');
    const passed = Routes.completed(scores);
    $('#passCount').innerHTML = `<b>${passed}</b> / 10`;
    Desk.refresh(passed);
    $('#myPapers').hidden = !papers.size;
    buttons.forEach((btn, i) => {
      const { no, title } = list[i];
      const record = scores[no];
      btn.dataset.record = record || '';
      const result = record === 'me' ? ' 내 승리' : record === 'both' ? ' 공동 정답' : '';
      btn.setAttribute('aria-label', no + '번 ' + title + result + (drafts.has(no) ? ' 이어 풀기' : ''));
      btn.classList.toggle('resume', drafts.has(no));
      btn.classList.toggle('recent', no === last && Routes.passed(scores, no));
    });
    explain();
    last = 0;
  }
  // Continue in paper order, wrapping around any questions skipped
  // earlier. This suggestion never changes the choices on the map.
  function nextOpen(no) {
    const unmarked = list.filter(q => !Routes.passed(scores, q.no));
    return (unmarked.find(q => q.no > no) ?? unmarked[0])?.no;
  }
  function pick(n, draft = drafts.get(n)) {
    if (!Routes.open(scores, n)) return;
    const i = questions.indexOf(list[n - 1]);
    // A direct trip back from the lab can reopen a past paper while
    // another drawing of the same question is still on the desk.
    if (drafts.get(n)?.run === draft?.run) drafts.delete(n);
    tone(520, 0.08);
    openQuestion(i, draft);
  }
  function review(trial) {
    const old = reviewing.get(trial);
    if (old && trial.matches(old.paper)) return old.scene;
  }
  function mark(trial, scene) {
    const { level: question, sim } = trial;
    const { no } = question;
    const { grade } = scene;
    const measurement = sim.stopped ? stopText[sim.stopped] : decimal(sim.value) + ' ' + question.unit;
    const latest = { paper: trial.paper(), question, scene, measurement };
    const prior = papers.get(no)?.[0];
    papers.delete(no);
    papers.set(no, prior ? [latest, prior] : [latest]);
    if (grade.winner === 'practice') return;
    lastMarked.set(no, scene.record);
    last = no;
    Routes.record(scores, no, grade.winner);
    jacket();
    try {
      localStorage.setItem(key, JSON.stringify(scores));
    } catch {}
  }
  $('#myPapers').onclick = () => {
    const dialog = $('#past');
    $('#pastList').replaceChildren(...Array.from(papers.values()).reverse().flat().map((entry) => {
      const { paper, question, scene, measurement } = entry;
      const button = document.createElement('button');
      const title = document.createElement('b'), numbers = document.createElement('span');
      title.textContent = question.no + '. ' + question.title;
      const method = document.createElement('em');
      method.textContent = scene.description;
      title.append(method);
      const guess = scene.record.mine;
      numbers.textContent = (guess === null ? '연습' : '내 답 ' + guess + ' ' + question.unit) + '　실측 ' + measurement;
      button.append(title, numbers);
      button.onclick = () => {
        dialog.close();
        const trial = Experiment.replay(question, paper);
        reviewing.set(trial, entry);
        openQuestion(questions.indexOf(question), { run: trial, answer: guess });
        resume();
      };
      return button;
    }));
    dialog.showModal();
  };
  $('#mapTalk').onclick = () => Desk.chat(Routes.completed(scores));
  $('#mapCover').onclick = () => screen('cover');
  $('#mapLab').onclick = () => Lab.open();
  $('#toMap').onclick = $('#qn').onclick = show;
  return {
    show, mark, review, pick, keepDraft, nextOpen,
    marks: () => list.map(q => scores[q.no]),
    // Rehearsing in between two answers shouldn't make him forget the
    // first answer. Only this small record survives paper-list eviction.
    previous: (n) => lastMarked.get(n),
    completed: () => Routes.completed(scores),
  };
})();
