// Enlarge only the evidence needed in each photograph. Positions,
// compression, arrows and times come from the solver, including the decoy.
const PhotoPrints = (() => {
  const names = ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ'];
  const fmt = Margin.fmt;
  const svg = (w, h, body) => '<svg aria-hidden="true" viewBox="0 0 ' + w + ' ' + h + '">' + body + '</svg>';
  const label = (x, y, text) => '<text x="' + x + '" y="' + y + '">' + text + '</text>';
  const line = (x, y, u, v, cls = '') => '<path class="' + cls + '" d="M' + x + ' ' + y + 'L' + u + ' ' + v + '"/>';
  function rail(x, y, width) {
    let pattern = line(x, y, x + width, y, 'base');
    for (let i = 7; i < width; i += 7) pattern += line(x + i, y, x + i - 6, y + 8, 'shade');
    return pattern;
  }
  function ball(x, y, r, dark = false) {
    return '<circle class="' + (dark ? 'dark' : 'light') + '" cx="' + x + '" cy="' + y + '" r="' + r + '"/>' +
      '<path class="glint" d="M' + (x - 0.65 * r) + ' ' + y + 'q1 -10 10 -12"/>';
  }
  function arrow(x, y, dx) {
    const len = Math.abs(dx);
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + Math.sign(dx) + ' 1)">' +
      line(0, 0, len, 0, 'vector') +
      '<path class="arrow" d="M' + len + ' 0l-12 -6 3 6 -3 6Z"/></g>';
  }
  function spring(shot, r) {
    const scale = 58, slope = r.level.slope, spring = r.world.springs[0];
    const h = Physics.halfWidth * scale, cap = Physics.cap * scale;
    const length = (spring.length - shot.compression) * scale;
    const radius = Physics.radius * scale, x = -(length + radius + shot.gap * scale);
    let coil = '';
    for (let i = 0; i <= 120; i++) {
      const u = i / 120;
      coil += (i ? 'L' : 'M') + (-cap - (length - 2 * cap) * u).toFixed(2) +
        ' ' + (-h + 14 * Math.sin(u * Math.PI * 12)).toFixed(2);
    }
    const plate = (at) => '<rect class="plate" x="' + at + '" y="' + (-2 * h) +
      '" width="' + cap + '" height="' + (2 * h) + '"/>';
    const dir = Math.sign(shot.p.vx);
    const body = '<g transform="translate(212 191) rotate(' + slope + ')">' +
      rail(-223, 0, 224) + plate(-cap) + plate(-length) + '<path class="coil" d="' + coil + '"/>' +
      ball(x, -radius, radius) + arrow(x - dir * 17, -radius, dir * 34) + '</g>';
    return svg(326, 209, body);
  }
  function collision(shot) {
    const body = (p, dark) => {
      const x = 136 + (p.x - 3.5) * 52, v = Math.round(p.vx);
      const speed = v ? Math.abs(v) + ' m/s' : '정지';
      return ball(x, 66, 22, dark) + label(x, 30, p.id + '   ' + speed) +
        (v ? arrow(x + Math.sign(v) * 24, 66, 17 * v) : '');
    };
    return svg(680, 111, rail(28, 88, 624) + body(shot.p, false) + body(shot.b, true));
  }
  function caption(id, shot, i) {
    if (id === 1) return names[i] + '. ' + (shot.p.vx > 0 ? '내리막' : '오르막') +
      (shot.gap > 0 ? ', 용수철과 틈이 있음' : ', 용수철을 누르고 있음');
    if (id === 2) return (i + 1) + '번, ' + fmt(shot.t) + '초, 높이 ' + fmt(shot.p.y) + ' m';
    return names[i] + '. A ' + Math.round(shot.p.vx) + ' m/s, B ' + Math.round(shot.b.vx) + ' m/s';
  }
  // Horizontal and vertical distances use the same scale. Buttons sit
  // directly on the recorded centres. The axis underneath labels time.
  function arc(r, shots) {
    const [left, right] = r.sim.hits;
    const scale = 316 / (right.x - left.x);
    const x = (p) => 42 + (p.x - left.x) * scale, y = (p) => 298 - p.y * scale;
    let path = 'M42 298';
    for (const p of r.poses) if (p.hits.length === 1) path += 'L' + x(p).toFixed(2) + ' ' + y(p).toFixed(2);
    let body = '<path class="arc" d="' + path + 'L358 298"/>' + rail(36, 298, 328);
    for (const [i, shot] of shots.entries()) {
      const px = x(shot.p), py = y(shot.p);
      body += line(px, py, px, 298, 'guide') + label(px, 327, fmt(shot.t)) +
        line(42, py, 358, py, 'height mark' + i);
    }
    body += label(371, 327, '초');
    return {
      path: svg(400, 340, body),
      positions: shots.map(({ p }) => [x(p) / 4 + '%', y(p) / 3.4 + '%']),
    };
  }
  function print(root, page, r, shots, onPick) {
    root.replaceChildren();
    const graph = page.id === 2 && arc(r, shots);
    if (graph) root.innerHTML = graph.path;
    for (const [i, shot] of shots.entries()) {
      const b = document.createElement('button');
      b.ariaLabel = caption(page.id, shot, i);
      b.dataset.shot = i;
      b.onclick = () => onPick(i);
      if (graph) {
        [b.style.left, b.style.top] = graph.positions[i];
        b.textContent = i + 1;
      } else {
        b.innerHTML = '<b>' + names[i] + '</b>' + (page.id === 1 ? spring(shot, r) : collision(shot)) +
          '<i></i><small></small>';
      }
      root.append(b);
    }
  }
  function select(root, page, shots, picks, success) {
    const buttons = [...root.querySelectorAll('button')];
    const changingOrder = success && page.id === 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = changingOrder && buttons.map((b) => b.getBoundingClientRect());
    for (const b of buttons) {
      const i = +b.dataset.shot, order = picks.indexOf(i);
      const active = order >= 0;
      b.setAttribute('aria-pressed', String(active));
      b.disabled = success;
      if (page.id === 2) {
        root.querySelector('.mark' + i).classList.toggle('show', active);
      } else {
        b.querySelector('i').textContent = active ? page.id === 1 ? order + 1 : '✓' : '';
        b.style.order = success && page.id === 1 ? order : i;
        const note = !success ? '' : page.id === 1 ? fmt(shots[i].t) + '초' :
          Math.round(shots[i].total) + ' kg·m/s';
        b.querySelector('small').textContent = note;
        b.ariaLabel = caption(page.id, shots[i], i) + (active ? ' 선택 ' + (order + 1) : '') + ' ' + note;
      }
    }
    if (changingOrder) buttons.forEach((b, i) => {
      const end = b.getBoundingClientRect();
      const from = 'translate(' + (start[i].left - end.left) + 'px,' + (start[i].top - end.top) + 'px)';
      b.animate([{ transform: from }, { transform: 'none' }], { duration: 380, easing: 'ease-out' });
    });
  }
  return { names, print, select };
})();

const PhotoClub = (() => {
  const key = 'paper-mechanics-photo-club-v1';
  const desk = $('#photoDesk'), prints = $('#prints'), check = $('#checkPhotos');
  const { pages } = PhotoCases;
  const letters = PhotoPrints.names;
  let back, page, shots, picks, success, job, hint;
  const marks = new Set();
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(stored)) for (const p of pages) if (stored.includes(p.id)) marks.add(p.id);
  } catch { /* Progress can still live in this tab. */ }
  const count = () => marks.size;
  const next = () => pages.find((p) => !marks.has(p.id));
  function tabs() {
    for (const b of $('#photoTabs').children) {
      const id = +b.dataset.case;
      b.setAttribute('aria-pressed', String(page.id === id));
      b.classList.toggle('done', marks.has(id));
      b.ariaLabel = id + '번 ' + pages[id - 1].title + (marks.has(id) ? ' 완료' : '');
    }
  }
  function updateLine(message, mood = 'normal') {
    $('#photoDesk .actor').dataset.mood = mood;
    $('#photoLine').textContent = message;
    hint = false;
    $('#photoHint').setAttribute('aria-pressed', 'false');
    $('#photoHint').disabled = success;
  }
  function caption() {
    if (page.id === 1) {
      if (!picks.length) return '먼저 찍은 사진부터 누르세요.';
      return Array.from({ length: page.need }, (_, i) => letters[picks[i]] ?? '＿').join(' → ');
    }
    if (page.id === 2) {
      if (!picks.length) return '궤적 위에서 두 점을 고르세요.';
      return picks.map((i) => Margin.fmt(shots[i].t) + '초').join(' ↔ ');
    }
    return picks.length ? letters[picks[0]] + ' 사진을 골랐습니다.' : '충격을 주지 않은 한 장을 고르세요.';
  }
  function refresh() {
    PhotoPrints.select(prints, page, shots, picks, success);
    desk.dataset.solved = String(success);
    $('#photoNote').textContent = success ? '정답!　' + caption() : caption();
    $('#resetPhotos').disabled = !picks.length;
    check.disabled = picks.length !== page.need;
    check.textContent = success ? next() ? '다음 문제 →' : finishLabel : page.action;
  }
  function pick(i) {
    if (success || !shots?.[i]) return;
    picks = PhotoCases.pick(page, picks, i);
    tone(420 + 72 * picks.length, 0.05);
    refresh();
  }
  function load(target) {
    cancelAnimationFrame(job);
    page = target;
    shots = null;
    picks = [];
    success = false;
    desk.dataset.solved = 'false';
    desk.dataset.case = page.id;
    tabs();
    $('#photoTitle').textContent = '사진부 ' + page.id + '. ' + page.title;
    $('#photoGoal').textContent = page.goal;
    $('#photoFacts').textContent = page.facts;
    updateLine(page.line);
    check.disabled = $('#resetPhotos').disabled = true;
    check.textContent = page.action;
    prints.replaceChildren();
    $('#photoNote').textContent = '실험 사진을 고르고 있어요…';
    $('#photoTitle').focus({ preventScroll: true });
    const records = PhotoCases.negatives(page.id);
    let index = 0;
    function expose() {
      const run = records[index];
      if (!run.sim) run.start();
      if (run.seek(Infinity, performance.now() + 9)) index++;
      if (index < records.length) {
        job = requestAnimationFrame(expose);
        return;
      }
      shots = PhotoCases.develop(page.id, records);
      PhotoPrints.print(prints, page, records[0], shots, pick);
      refresh();
    }
    job = requestAnimationFrame(expose);
  }
  function leave(showSheet = false) {
    cancelAnimationFrame(job);
    back(showSheet);
  }
  for (const p of pages) {
    const b = document.createElement('button');
    b.dataset.case = p.id;
    b.textContent = p.id;
    b.onclick = () => load(p);
    $('#photoTabs').append(b);
  }
  $('#photoBack').onclick = () => leave();
  $('#photoHint').onclick = () => {
    hint = !hint;
    $('#photoHint').setAttribute('aria-pressed', String(hint));
    $('#photoLine').textContent = hint ? page.hint : page.line;
  };
  $('#resetPhotos').onclick = () => {
    success = false;
    picks = [];
    updateLine(page.line);
    refresh();
  };
  check.onclick = () => {
    if (success) return next() ? load(next()) : leave(true);
    const result = PhotoCases.judge(page, shots, picks);
    if (!result) return;
    success = result.pass;
    updateLine(result.line, success ? 'happy' : 'confused');
    if (success) {
      marks.add(page.id);
      try { localStorage.setItem(key, JSON.stringify([...marks])); }
      catch { $('#clubStorage').hidden = false; }
      tabs();
      pencil();
      tone(659, 0.16);
      tone(986, 0.17, 0.11);
    } else tone(220, 0.1);
    refresh();
  };
  document.addEventListener('keydown', (e) => {
    if (phase !== 'photoDesk' || $('dialog[open]') || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') leave();
    if (/^[1-7]$/.test(e.key)) pick(Number(e.key) - 1);
    if (e.key === '?') $('#photoHint').click();
  });
  let finishLabel;
  function open(returnTo, label = '마지막 장') {
    back = returnTo;
    $('#photoBack span').textContent = label;
    finishLabel = label === '마지막 장' ? '공동 답안지 →' : label + ' →';
    screen('photoDesk');
    load(next() ?? pages[0]);
  }
  return { open, count };
})();
