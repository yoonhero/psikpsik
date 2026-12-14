const Atlas = (() => {
  const sheet = $('#atlas'),
    roads = $('#roads');
  const key = 'paper-mechanics-results';
  const drafts = new Map();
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
    button.innerHTML = `<svg class="sketch" viewBox="0 0 160 94" aria-hidden="true">${sketches[i]}</svg>
       <span class="itemTitle"><b>${no}.${grade}</b> ${title}</span>
       <svg class="pinLock" aria-hidden="true" viewBox="0 0 16 20"><path d="M4 9V5a4 4 0 0 1 8 0v4M2 9h12v9H2Z"/></svg>`;
    button.onclick = () => pick(no);
    button.onmouseenter = button.onfocus = () => explain(no);
    button.onmouseleave = button.onblur = () => explain();
    $(no < 6 ? '#basics' : no < 10 ? '#extensions' : '#finalQuestion').append(button);
    return button;
  });
  function explain(n) {
    if (n && !Routes.open(scores, n)) {
      if (n === 10)
        hint.textContent =
          '응용 문제를 ' + (2 - Routes.completed(scores)) + '개 더 통과하면 종합 문제가 열립니다.';
      else hint.textContent = Routes.links(n).join('번, ') + '번 중 하나를 통과하면 ' + n + '번이 열립니다.';
    } else if (n && drafts.has(n)) {
      hint.textContent = n + '번을 풀던 곳에서 이어갑니다.';
    } else if (Routes.passed(scores, 10)) {
      const rest = list.filter((q) => !Routes.passed(scores, q.no)).length;
      hint.textContent = rest
        ? '종합 문제 통과. 남은 문제는 ' + rest + '개입니다.'
        : '전 문항 통과. 정석이가 다시 채점해 달랍니다.';
    } else {
      hint.textContent = '정답을 맞히거나 정석이를 이기면 선으로 이어진 문제가 열립니다.';
    }
  }
  function connect() {
    if (sheet.hidden) return;
    const vertical =
      getComputedStyle(roads).display === 'flex' && getComputedStyle(roads).flexDirection === 'row';
    const box = roads.getBoundingClientRect(),
      rects = buttons.map((b) => b.getBoundingClientRect());
    const links = [];
    for (let n = 6; n <= 9; n++)
      for (const prev of Routes.links(n)) {
        const a = rects[prev - 1],
          b = rects[n - 1];
        let x, y, u, v;
        if (vertical) {
          x = a.right - box.left + 1;
          y = a.top - box.top + a.height * 0.47;
          u = b.left - box.left - 1;
          v = b.top - box.top + b.height * 0.47;
        } else {
          x = a.left - box.left + a.width / 2;
          y = a.bottom - box.top + 4;
          u = b.left - box.left + b.width / 2;
          v = b.top - box.top - 2;
        }
        const active = Routes.passed(scores, prev);
        links.push(`<path class="${active ? 'inked' : ''}" d="M${x} ${y}L${u} ${v}"/>`);
      }
    $('#junctions').innerHTML = links.join('');
  }
  new ResizeObserver(connect).observe(roads);
  function leave() {
    if ((phase !== 'workbench' && phase !== 'film') || level.free) return;
    cancelSeek();
    cancelAnimationFrame(frameId);
    if (
      run.sim ||
      mine !== null ||
      run.kick ||
      run.undo.length ||
      run.redo.length ||
      Objects.list(run.world).length
    )
      drafts.set(level.no, { run, answer: mine });
    else drafts.delete(level.no);
    Workspace.close();
  }
  function show() {
    leave();
    screen('atlas');
    const passed = list.filter((q) => Routes.passed(scores, q.no)).length;
    $('#gradeCount').innerHTML = `<b>${passed}</b> / 10 통과`;
    const count = Routes.completed(scores);
    $('#finalGate').textContent =
      count < 2 ? '6~9번 중 두 문제를 통과하면 열립니다　' + count + ' / 2' : '종합 문제';
    buttons.forEach((btn, i) => {
      const { no, title } = list[i];
      const open = Routes.open(scores, no),
        record = scores[no];
      btn.dataset.record = record || '';
      btn.setAttribute('aria-disabled', !open);
      btn.setAttribute(
        'aria-label',
        no +
          '번 ' +
          title +
          (!open
            ? ' 잠김'
            : record === 'me'
              ? ' 내 승리'
              : record === 'both'
                ? ' 공동 정답'
                : drafts.has(no)
                  ? ' 이어 풀기'
                  : ''),
      );
      btn.classList.toggle('resume', drafts.has(no));
      btn.classList.toggle('recent', no === last && Routes.passed(scores, no));
    });
    explain();
    connect();
    last = 0;
  }
  function pick(n) {
    if (!Routes.open(scores, n)) {
      explain(n);
      return;
    }
    const i = questions.indexOf(list[n - 1]);
    const draft = drafts.get(n);
    drafts.delete(n);
    tone(520, 0.08);
    openQuestion(i, draft);
  }
  function mark(no, grade) {
    last = no;
    drafts.delete(no);
    Routes.record(scores, no, grade.winner);
    try {
      localStorage.setItem(key, JSON.stringify(scores));
    } catch {}
  }
  $('#mapCover').onclick = () => screen('cover');
  $('#mapLab').onclick = () => Lab.open();
  $('#toMap').onclick = $('#qn').onclick = show;
  return { show, mark, pick, leave };
})();
