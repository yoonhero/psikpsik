// Building matter and joints is a design-time operation. Devices and impulses
// stay editable on the live timeline, independently of the initial conditions.
const Lab = (() => {
  const A = Assembly,
    bar = $('#partBar'),
    tools = $('#builders'),
    form = $('#labForm');
  let selected = null,
    tool = null,
    pending = null,
    watched = null,
    manualWatch = false;
  const glyph = {
    ball: `<g stroke="none" transform="translate(17 16)">${Plate.sphere(10, 6)}</g><path d="M31 5h12m-6-6v12" stroke-width="2.5"/>`,
    rope: `<path d="M6 6Q14 31 26 25Q36 20 43 5M8 6Q15 28 25 23Q35 18 41 5"/><path d="m8 9 4-2m0 9 4-3m0 8 4-3m1 8 1-4m6 3 -2-4m8-1 -3-3m7-3 -3-2m7-4 -3-3"/><circle cx="6" cy="5" r="3"/><circle cx="42" cy="5" r="3"/>`,
    rod: `<path d="M6 22 41 5l2 5L8 27Z" fill="#dadada"/><circle cx="7" cy="24" r="5" fill="white"/><circle cx="42" cy="7" r="5" fill="white"/><circle cx="7" cy="24" r="1.4" fill="#222"/><circle cx="42" cy="7" r="1.4" fill="#222"/>`,
    pin: `<path d="M8 23H40M16 23l4-12h8l4 12M9 28l5-5m1 5 5-5m1 5 5-5m1 5 5-5m1 5 5-5"/><circle cx="24" cy="10" r="7" fill="white"/><circle cx="24" cy="10" r="2.7" fill="#222"/>`,
    pulley: `<path d="M14 24V12a10 10 0 0 1 20 0v9M24 4v16m-8-8h16m-14-6 12 12M18 18 30 6"/><circle cx="24" cy="12" r="8"/><circle cx="24" cy="12" r="2" fill="#222"/><circle cx="14" cy="26" r="3.6" fill="#ccc"/><circle cx="34" cy="22" r="3.6" fill="#ccc"/>`,
  };
  const names = { ball: '공 추가', rope: '실', rod: '연결봉', pin: '회전축', pulley: '도르래' };
  const hints = {
    ball: '공을 놓을 곳을 누르세요.',
    rope: '공끼리 이으세요. 빈 곳은 고정점이 됩니다.',
    rod: '두 공을 질량 없는 봉으로 이으세요. 빈 곳끼리 이으면 자유 막대가 됩니다.',
    pin: '빈 곳에 놓거나 막대 위에 축을 찍으세요.',
    pulley: '두 공을 잇거나 빈 곳에 한 쌍을 만드세요.',
  };
  const isBall = (o) => o?.m !== undefined;
  // Preserve the short-throw scale while leaving room to aim very fast throws.
  const launchLength = (v) => 0.85 + (v <= 12 ? 0.285 * v : 3.42 + 1.65 * Math.log(v / 12));
  const speedFor = (d) => (d <= 4.27 ? (d - 0.85) / 0.285 : 12 * Math.exp((d - 4.27) / 1.65));
  const makeIcon = (name, title, id) =>
    `<button type="button" id="${id}" data-icon="${name}" title="${title}" aria-label="${title}"></button>`;
  const field = (id, title, val, unit, min, max, step = 'any') =>
    `<label>${title} <input id="${id}" type="number" value="${val}" aria-label="${title}" min="${min}" max="${max}" step="${step}" inputmode="decimal"> ${unit}</label>`;
  const get = () => selected && A.get(level, selected);
  const target = () => (isBall(get()) ? get() : (A.node(level, level.observe) ?? level.balls[0]));
  const height = (l, p) => p.y + (l.plan ? 0 : Physics.radius);
  const groundY = (l, y) => y - (l.plan ? 0 : Physics.radius);
  function point(l, p) {
    const x = round(p.x), y = round(p.y), globe = Orbit.system(l, Physics.radius);
    return { x, y: globe ? Orbit.outsideY(globe, x, y) : l.plan ? y : Math.max(-Physics.radius, y) };
  }
  function open() {
    index = -1;
    level = A.terrestrial();
    mine = null;
    edit(new Experiment(level));
    tone(455, 0.08);
  }
  function clear() {
    selected = tool = pending = null;
    bar.hidden = true;
    $('#plate').classList.remove('labDraw');
    for (const b of tools.children) b.setAttribute('aria-pressed', 'false');
  }
  function readout() {
    const q = questions.find((q) => q.no === level.source);
    $('#labHead h2').textContent = level.moon ? '달 표면' : '자유 실험';
    const planet = Orbit.system(level, Physics.radius);
    const model = level.plan ? '위에서 본 평면 · ' : planet?.satelliteMu ? '지구와 달 · 지표 ' : planet ? '지구 · 지표 ' : '';
    const g = planet ? round(Orbit.earthG) : level.plan ? level.normalG ?? 10 : level.g;
    $('#labData').textContent = (q ? q.no + '. ' + q.title + '　' : '') + model + 'g = ' + g + ' m/s²';
    $('#labPlay').disabled = !run.playable;
    $('#labImport').hidden = !!run.sim;
    $('#watch').hidden = !run.sim || !level.balls.length;
    if (run.sim) {
      manualWatch = false;
      watched = level.observe;
      $('#watchBall').innerHTML = level.balls
        .map((b) => `<option value="${b.id}">${b.id}　${b.m} kg</option>`)
        .join('');
      $('#watchBall').value = watched;
    }
  }
  function replot(fit = false) {
    Plate.setup(level, run.world, 'edit');
    if (fit) Plate.camera.fit();
    if (fit) Plate.fitStart();
    readout();
    Editor.refresh();
    panel();
  }
  function choose(id) {
    Editor.select([]);
    selected = id;
    panel();
    Plate.drawMatter();
  }
  function arm(kind) {
    const same = tool === kind;
    Editor.select([]);
    tool = same ? null : kind;
    panel();
    Plate.drawMatter();
  }
  function commit(next, id, reset = false) {
    const reason = Physics.layoutError(next, run.world);
    if (reason) {
      Editor.notice(reason, true);
      Plate.drawMatter();
      panel();
      return false;
    }
    run.remember(run.snapshot());
    Object.assign(level, next);
    Motors.prune(level, run.world);
    if (run.kick && !A.node(level, run.kick.target)) run.kick = null;
    Editor.clearSelection();
    selected = id;
    replot(reset);
    return true;
  }
  function alter(fn) {
    if (!get()) return;
    const next = structuredClone(level),
      o = A.get(next, selected);
    fn(o, next);
    commit(next, selected);
  }
  function remove(id = selected) {
    if (!id || run.sim) return false;
    const next = structuredClone(level);
    A.remove(next, id);
    commit(next, null);
    return true;
  }
  function duplicate() {
    const b = get();
    if (!isBall(b)) return false;
    for (const [dx, dy] of [
      [1.2, 0],
      [-1.2, 0],
      [0, 1.2],
      [1.2, 1.2],
      [0, -1.2],
      [2.4, 0],
    ]) {
      const next = structuredClone(level),
        other = A.addBall(next, b.x + dx, b.y + dy, b.m);
      other.angle = b.angle;
      other.v = b.v;
      if (!Physics.layoutError(next, run.world)) return commit(next, other.id);
    }
    Editor.notice('바로 옆에 공을 놓을 자리가 없습니다.', true);
    return true;
  }
  function nudge(dx, dy) {
    if (!get()) return false;
    alter((o, l) => offset(l, o, dx, dy));
    return true;
  }
  function panel() {
    const o = get();
    bar.hidden = !tool && !o;
    $('#plate').classList.toggle('labDraw', !!tool);
    for (const b of tools.children) b.setAttribute('aria-pressed', tool === b.dataset.build);
    if (bar.hidden) return;
    const globe = Orbit.system(level, Physics.radius);
    const limit = globe ? Orbit.maxCoordinate : 1e6;
    let content = makeIcon('back', '선택 해제', 'partDone');
    const toggle = (t) => `<button id="partToggle" type="button" class="wordButton">${t}</button>`;
    if (tool) content += `<b>${names[tool]}</b><span>${pending ? '다른 끝을 고르세요.' : hints[tool]}</span>`;
    else if (isBall(o)) {
      content += `<b>공 ${o.id}</b>` + field('bodyMass', '질량', o.m, 'kg', 0.1, 20, 0.01);
      if (!o.fixed)
        content +=
          field('bodySpeed', '속력', o.v, 'm/s', 0, globe ? Orbit.maxSpeed : Assembly.flatSpeedLimit) +
          field('bodyAngle', '방향', o.angle, '°', -360, 360);
      content +=
        makeIcon('controls', '위치와 세부 조건', 'partDetail') + makeIcon('copy', '공 복제', 'partCopy');
      if (o.fixed) content += toggle('고정 풀기');
    } else if (A.isPin(o)) {
      content +=
        '<b>회전축</b>' +
        field('partX', '가로', round(o.x), 'm', -limit, limit) +
        field(
          'partY',
          level.plan ? '세로' : '높이',
          round(height(level, o)),
          'm',
          level.plan || globe ? -limit : 0,
          limit,
        );
    } else {
      const [a, b] = A.ends(level, o),
        distance = delta(a, b);
      const caption = (p) => (A.isPin(p) ? 'O' : p.id);
      content += `<b>${names[o.kind]}　${caption(a)}–${caption(b)}</b>`;
      if (o.kind === 'rope') {
        content +=
          field('slack', '여유', o.slack, 'm', 0, 10000) +
          `<span>길이 ${decimal(distance + o.slack)} m</span>`;
      } else if (o.kind === 'rod') {
        content += field('rodLength', '길이', decimal(distance), 'm', 0.5, 1e5);
        if (!A.isPin(a) && !A.isPin(b)) {
          if (o.axis != null) content += field('armRatio', '축 위치', round(o.axis * 100), '%', 0, 100);
          content += toggle(o.axis == null ? '회전축' : '축 풀기');
        }
        content += `<button id="partMotor" type="button" class="wordButton">${Motors.mounted(level, run.world, o.id) ? '모터 선택' : '모터 연결'}</button>`;
        const drive = A.isPin(b) ? a : b;
        content += field('torqueForce', drive.id + ' 접선력', drive.drive, 'N', -60, 60);
      } else {
        content +=
          field('wheelY', '높이', round(height(level, { y: o.height })), 'm',
            globe ? -limit : 0.5, limit) +
          field('wheelRadius', '반지름', round(A.wheel(level, o).r), 'm', 0.48, 1000);
      }
    }
    if (o) content += makeIcon('trash', '선택 삭제', 'partRemove');
    // A change event can fire between pointerdown and click on the next
    // field. Update values in place while the chosen part stays the same.
    const shape = [
      selected,
      tool,
      !!pending,
      o?.axis != null,
      o?.fixed,
      o?.kind,
      level.plan,
      run.world.motors.length,
    ].join('/');
    if (o && bar.dataset.shape === shape) {
      const draft = document.createElement('template');
      draft.innerHTML = content;
      const controls = draft.content.querySelectorAll('input');
      if (
        controls.length === bar.querySelectorAll('input').length &&
        [...controls].every((f) => bar.querySelector('#' + f.id))
      ) {
        for (const f of controls) bar.querySelector('#' + f.id).value = f.value;
        for (const f of ['b', 'span'])
          if (draft.content.querySelector(f))
            bar.querySelector(f).textContent = draft.content.querySelector(f).textContent;
        return;
      }
    }
    bar.dataset.shape = shape;
    bar.innerHTML = content;
    for (const i of bar.querySelectorAll('[data-icon]')) icon(i, i.dataset.icon);
    $('#partDone').onclick = () => choose(null);
    if (!o) return;
    $('#partRemove').onclick = () => remove();
    if ($('#partCopy')) $('#partCopy').onclick = duplicate;
    if ($('#partDetail')) $('#partDetail').onclick = settings;
    if ($('#partMotor'))
      $('#partMotor').onclick = () => DriveEditor.install(o.id, 0.5, toolList.motors.defaults);
    if ($('#partToggle'))
      $('#partToggle').onclick = () =>
        alter((o) => {
          if (isBall(o)) o.fixed = false;
          else if (o.axis == null) o.axis = 0.5;
          else delete o.axis;
        });
    for (const f of bar.querySelectorAll('input')) {
      f.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          f.blur();
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          panel();
        }
      };
      f.onchange = () => {
        const v = f.valueAsNumber;
        if (!Number.isFinite(v) || !f.checkValidity()) {
          Editor.notice('입력 범위는 ' + f.min + ' ~ ' + f.max + '입니다.', true);
          panel();
          return;
        }
        alter((o, l) => {
          if (f.id === 'bodyMass') o.m = v;
          if (f.id === 'bodySpeed') o.v = v;
          if (f.id === 'bodyAngle') o.angle = (v + 360) % 360;
          if (f.id === 'partX') o.x = v;
          if (f.id === 'partY') o.y = groundY(l, v);
          if (f.id === 'slack') o.slack = v;
          if (f.id === 'armRatio') o.axis = v / 100;
          if (f.id === 'wheelY') o.height = groundY(l, v);
          if (o.kind) {
            const [a, b] = A.ends(l, o);
            if (f.id === 'torqueForce') (A.isPin(b) ? a : b).drive = v;
            if (f.id === 'wheelRadius') {
              const w = A.wheel(l, o),
                d = Math.sign(a.x - b.x) * v;
              a.x = w.x + d;
              b.x = w.x - d;
            }
            if (f.id === 'rodLength') {
              const start = A.isPin(b) ? b : a,
                end = start === a ? b : a;
              Object.assign(end, A.between(start, end, v / delta(start, end)));
            }
          }
        });
      };
    }
  }
  function snap(p, ball = false, alt = false, id) {
    let { x, y } = p;
    if (!alt && $('#grid').getAttribute('aria-pressed') === 'true') {
      x = Math.round(2 * x) / 2;
      const origin = level.plan ? 0 : Physics.radius;
      y = Math.round(2 * (y + origin)) / 2 - origin;
    }
    if (level.plan) return point(level, { x, y });
    if (!ball) return point(level, { x, y });
    const globe = Orbit.system(level, Physics.radius);
    if (level.h && x >= -8 && x <= 0 && y < level.h + (alt ? 0 : 0.23) &&
      (!globe || y > -2 * Physics.radius)) y = level.h;
    if (globe) {
      const column = level.balls.length && id !== level.balls[0].id ? round(x) : globe.cx;
      y = Orbit.outsideY(globe, column, round(y), Physics.radius, alt ? 0 : 0.21);
    } else y = y < (alt ? 0 : 0.21) ? 0 : round(y);
    if (level.slope && (!globe || y > -2 * Physics.radius)) {
      const ramp = Mechanics.slope(level, Physics.radius);
      if (x >= ramp.x && x <= ramp.end) {
        const tangent = ramp.y + (Physics.radius - (x - ramp.x) * ramp.s) / ramp.c;
        if (y < tangent + (alt ? 0 : 0.25))
          return {
            x: round(x),
            y: Math.max(0, ramp.y + (Physics.radius - (round(x) - ramp.x) * ramp.s) / ramp.c),
          };
      }
    }
    return { x: round(x), y };
  }
  function offset(l, o, dx, dy) {
    const shift = (p) => {
      p.x += dx;
      p.y += dy;
    };
    if (!o.kind) shift(o);
    else if (o.kind === 'pulley') {
      for (const b of A.ends(l, o)) b.x += dx;
      o.height += dy;
    } else for (const p of A.ends(l, o)) shift(p);
  }
  function place(kind, p, id = null, exact = false) {
    const next = structuredClone(level);
    let o = id ? A.get(next, id) : null;
    if (kind === 'ball') {
      const q = exact ? p : snap(p, true);
      o = A.addBall(next, q.x, q.y);
    } else if (kind === 'pin') {
      if (!o && DriveEditor.axle(p)) return true;
      if (o?.kind === 'rod' && !A.ends(next, o).some(A.isPin)) o.axis = ratio(next, o, p);
      else if (isBall(o)) o.fixed = !o.fixed;
      else if (!o) {
        const q = exact ? p : snap(p);
        o = A.pin(next, q.x, q.y);
      } else {
        Editor.notice('막대나 빈 곳을 고르세요.');
        return false;
      }
    } else if (kind === 'pulley') {
      const q = exact ? p : snap(p);
      const a = A.addBall(next, q.x - 1.5, q.y - 3.25, 3),
        b = A.addBall(next, q.x + 1.5, q.y - 3.25, 2);
      const globe = Orbit.system(next, Physics.radius);
      const floor = (x) => !globe ? 0 : q.y < globe.cy ? -Infinity : Orbit.surface(globe, x, Physics.radius);
      const y = Math.max(a.y, floor(a.x), floor(b.x));
      a.y = b.y = y;
      o = A.connect(next, kind, a, b);
      o.height = exact ? q.y : Math.max(q.y, y + 1.25);
    } else return false;
    return commit(next, o.id);
  }
  function ratio(l, j, p) {
    const [a, b] = A.ends(l, j),
      dx = b.x - a.x,
      dy = b.y - a.y;
    const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy);
    return Math.abs(t - 0.5) < 0.025 ? 0.5 : round(clamp(t, 0, 1));
  }
  function nearest(p, e) {
    const threshold = Math.max(0.54, (e.pointerType === 'touch' ? 21 : 13) / Plate.ppm);
    let id = null,
      best = threshold;
    for (const n of [...level.balls, ...level.pins]) {
      const d = delta(p, n);
      if (d < best) {
        best = d;
        id = n.id;
      }
    }
    return id;
  }
  function anchor(p, e) {
    const id = nearest(p, e);
    return id ? { id, ...A.node(level, id) } : snap(p, false, e.altKey);
  }
  function join(start, end) {
    if (start.id && start.id === end.id) {
      Editor.notice('다른 끝을 고르세요.');
      return;
    }
    const next = structuredClone(level);
    let a = start.id && A.node(next, start.id),
      b = end.id && A.node(next, end.id);
    if (tool === 'pulley' && (!isBall(a) || !isBall(b))) {
      Editor.notice('두 공을 골라 주세요.');
      return;
    }
    if (tool === 'rod' && !a && !b) {
      DriveEditor.bar(start, end);
      return;
    }
    if (!a) a = b && isBall(b) ? A.pin(next, start.x, start.y) : A.addBall(next, ...xy(snap(start, true)));
    if (!b) b = isBall(a) ? A.pin(next, end.x, end.y) : A.addBall(next, ...xy(snap(end, true)));
    const j = A.connect(next, tool, a, b);
    commit(next, j.id);
  }
  const xy = (p) => [p.x, p.y];
  function guide(p, e) {
    if (!tool) return;
    const q = tool === 'ball' ? snap(p, true, e.altKey) : anchor(p, e);
    Plate.buildGuide(tool, q, pending);
  }
  function begin(p, e, hit) {
    const id = hit?.closest('[data-part]')?.dataset.part ?? nearest(p, e);
    const o = id && A.get(level, id);
    if (tool) {
      if (tool === 'ball' || tool === 'pin' || (tool === 'pulley' && !pending && !isBall(o)))
        return { action: 'place', id };
      return { action: 'link', start: pending ?? anchor(p, e) };
    }
    if (!o) return null;
    if (hit?.closest('[data-handle="launch"]')) {
      const gain = launchLength(o.v) / Math.max(0.25, delta(p, o));
      return { action: 'velocity', id, gain };
    }
    if (hit?.closest('[data-rod-axis]')) return { action: 'axis', id };
    return { action: 'move', id };
  }
  function change(g, p, e, commitNow) {
    const { action, id, start } = g.part;
    if (action === 'place') {
      if (commitNow) {
        const k = tool;
        const position = e.altKey ? snap(p, k === 'ball', true) : p;
        const placed = place(k, position, g.moved ? nearest(p, e) : id, e.altKey);
        if (placed && e.shiftKey) arm(k);
      } else guide(p, e);
      return;
    }
    if (action === 'link') {
      if (!commitNow) {
        Plate.buildGuide(tool, anchor(p, e), start);
        return;
      }
      if (!g.moved && !pending) {
        pending = start;
        panel();
        guide(p, e);
        Plate.drawMatter();
        return;
      }
      const k = tool;
      join(start, anchor(p, e));
      if (!tool && e.shiftKey) arm(k);
      return;
    }
    if (!g.moved) {
      if (commitNow) choose(id);
      return;
    }
    const next = structuredClone(level),
      o = A.get(next, id);
    let caption = '';
    if (action === 'velocity') {
      const d = delta(p, o);
      let angle = degree(p.x - o.x, p.y - o.y);
      if (!e.altKey && Math.abs(angle - Math.round(angle / 45) * 45) <= 3)
        angle = (Math.round(angle / 45) * 45) % 360;
      o.angle = angle;
      const limit = Orbit.system(level, Physics.radius) ? Orbit.maxSpeed : Assembly.flatSpeedLimit;
      o.v = clamp(Math.round(speedFor(d * g.part.gain) * 10) / 10, 0, limit);
      caption = o.v + ' m/s · ' + o.angle + '°';
    } else if (action === 'axis') {
      o.axis = ratio(next, o, p);
      caption = round(o.axis * 100) + '%';
    } else {
      const dx = p.x - g.origin.x,
        dy = p.y - g.origin.y;
      if (!o.kind) {
        Object.assign(o, snap({ x: o.x + dx, y: o.y + dy }, isBall(o), e.altKey, o.id));
        caption = 'x ' + decimal(o.x) + ' m　y ' + decimal(height(next, o)) + ' m';
      } else {
        offset(next, o, dx, dy);
        caption = o.kind === 'pulley' ? '높이 ' + decimal(o.height + Physics.radius) + ' m' : names[o.kind];
      }
    }
    if (commitNow) {
      commit(next, id);
      return;
    }
    const issue = Physics.layoutError(next, run.world);
    Plate.drawMatter(next);
    Plate.note(e, issue || caption, !!issue);
  }

  const fields = form.elements;
  let changing;
  function launchGuide() {
    const model = fields.gravityModel.value;
    const hidden = $('#modelField').hidden || model === 'flat';
    $('#orbitGuide').hidden = hidden;
    $('#gravityField').hidden = fields.g.disabled = !hidden;
    fields.v.max = hidden ? Assembly.flatSpeedLimit : Orbit.maxSpeed;
    const limit = hidden ? 1e6 : Orbit.maxCoordinate;
    fields.x.max = fields.y.max = limit;
    fields.x.min = fields.y.min = -limit;
    $('#gravityName').textContent = fields.terrain.value === 'plan' ? '수직 중력' : '중력 가속도';
    const error = $('#labError');
    error.textContent = fields.v.validity.rangeOverflow
      ? (hidden ? '평면' : '지구') + ' 실험의 출발 속력은 ' + Number(fields.v.max).toLocaleString('ko-KR') + ' m/s까지입니다.'
      : '';
    if (hidden) return;
    const { l, b } = conditions();
    const globe = Orbit.system(l, Physics.radius);
    const dx = b?.x - globe?.cx, dy = b?.y - globe?.cy;
    const r = Math.hypot(dx, dy);
    const valid = b && !b.fixed && !A.attached(l, b.id).length && r >= Orbit.earth + Physics.radius;
    const onDesk = valid && l.h && b.x >= -8 && b.x <= 0 && Math.abs(b.y - l.h) < 1e-6;
    $('#launchChoices').hidden = !valid;
    $('#orbitHint').textContent = '지구 반지름 ' + Flight.length(Orbit.earth) +
      ' · 지표 중력 ' + decimal(Orbit.earthG) + ' m/s²' +
      (valid ? ' · 공 ' + b.id + ' 고도 ' + Flight.length(r - Orbit.earth) : '') +
      (model === 'lunar' ? '. 달까지 평균 384,400 km. 아래 속력은 지구만 고려합니다.' : '') +
      (onDesk ? ' 원궤도를 누르면 탁자에 닿지 않게 공을 1 cm 올립니다.' :
        valid && (l.h || l.slope) ? ' 지형이 궤도를 가로막을 수 있습니다.' : '');
    if (!valid) return;
    const speeds = Orbit.speeds(globe.mu, r);
    const radial = Math.atan2(dy, dx) * 180 / Math.PI;
    function offer(id, label, speed, angle, formula, lift = 0) {
      const button = $(id);
      button.textContent = label + ' ≈ ' + Flight.speed(speed);
      button.title = formula + ' ≈ ' + decimal(speed) + ' m/s · 반올림 전 속력과 방향을 적용합니다.';
      button.onclick = () => {
        fields.v.value = speed;
        fields.angle.value = angle;
        if (lift) fields.y.value = Number((height(l, b) + lift).toFixed(6));
        launchGuide();
      };
    }
    // The table's normal force over the first few metres would otherwise
    // give a shallow nominal orbit enough radial velocity to hit Earth.
    const lift = onDesk ? 0.01 : 0;
    const circular = Orbit.speeds(globe.mu, Math.hypot(dx, dy + lift)).circular;
    const tangent = Math.atan2(dy + lift, dx) * 180 / Math.PI - 90;
    offer('#circularLaunch', '원궤도', circular, tangent, '√(GM/r)', lift);
    offer('#escapeLaunch', '수직 탈출', speeds.escape, radial, '√(2GM/r)');
  }
  function terrainFields() {
    const type = fields.terrain.value;
    $('#slopeField').hidden = type !== 'slope';
    $('#heightField').hidden = type === 'plan' || type === 'floor';
    $('#heightName').textContent = type === 'slope' ? '빗면 높이' : '탁자 높이';
    $('#floorField').hidden = type === 'plan';
    $('#modelField').hidden = type === 'plan' || level.moon;
    $('#bodyYName').textContent = type === 'plan' ? '세로 위치' : '중심 높이';
    for (const item of form.querySelectorAll('input, select')) item.disabled = !!item.closest('[hidden]:not(dialog)');
    launchGuide();
  }
  function writeForm(l) {
    const b = A.node(l, changing);
    $('#particleSection').hidden = !b;
    $('#driveLabel').hidden = !b || !A.attached(l, b.id).some((link) => link.kind === 'rod');
    $('#massLegend').textContent = b ? '공 ' + b.id : '';
    if (b)
      for (const k of ['m', 'v', 'angle', 'drive', 'x', 'y']) {
        const n = k === 'y' ? height(l, b) : b[k];
        fields[k].value = Number(n.toFixed(6));
      }
    fields.terrain.value = l.plan ? 'plan' : l.slope ? 'slope' : l.h ? 'desk' : 'floor';
    fields.slope.value = l.slope || 30;
    fields.h.value = l.slope ? l.peak.y + Physics.radius : l.h || 4;
    fields.g.value = l.plan ? l.normalG ?? 10 : Orbit.system(l, Physics.radius) ? 9.81 : l.g;
    fields.groundE.value = l.groundE;
    fields.restitution.value = l.restitution;
    fields.gravityModel.value = !Orbit.system(l, Physics.radius) ? 'flat' : l.withMoon ? 'lunar' : 'earth';
    terrainFields();
  }
  function settings() {
    changing = target()?.id;
    writeForm(level);
    $('#conditions').showModal();
  }
  $('#collapseCompare').onclick = () => {
    if (!fields.m.reportValidity() || !fields.v.reportValidity()) return;
    const { b } = conditions();
    if (b) CollapseLab.open({ kind: 'ball', id: b.id, mass: b.m, speed: b.fixed ? 0 : b.v, radius: Physics.radius });
  };
  function conditions() {
    const l = structuredClone(level);
    const type = fields.terrain.value;
    const val = (k) => Number(fields[k].value);
    const b = A.node(l, changing);
    l.plan = type === 'plan';
    if (b) {
      for (const key of ['m', 'v', 'angle', 'drive', 'x', 'y']) {
        if (fields[key].disabled) continue;
        const value = key === 'y' ? groundY(l, val(key)) : val(key);
        if (Math.abs(value - b[key]) > 1e-6) b[key] = value;
      }
      b.angle = (b.angle + 360) % 360;
    }
    l.g = l.plan ? 0 : val('g');
    if (l.plan) l.normalG = val('g');
    l.h = type === 'desk' ? val('h') : 0;
    l.slope = type === 'slope' ? val('slope') : 0;
    l.peak = l.slope ? { x: level.peak?.x ?? -4.5, y: val('h') - Physics.radius } : null;
    l.groundE = val('groundE');
    l.restitution = val('restitution');
    l.flat = fields.gravityModel.disabled || fields.gravityModel.value === 'flat';
    l.withMoon = !l.flat && fields.gravityModel.value === 'lunar';
    if (!l.flat) l.g = Orbit.earthG;
    const newTerrain =
      l.h !== level.h || l.plan !== level.plan || l.slope !== level.slope || l.peak?.y !== level.peak?.y;
    if (newTerrain)
      for (const p of l.balls) {
        if (l.plan) continue;
        const globe = Orbit.system(l, Physics.radius);
        p.y = globe ? Orbit.outsideY(globe, p.x, p.y, Physics.radius) : Math.max(0, p.y);
        if (globe && p.y <= -2 * Physics.radius) continue;
        if (l.h && p.x >= -8 && p.x <= 0 && (Math.abs(p.y - level.h) < 1e-6 || p.y < l.h)) p.y = l.h;
        if (l.slope) {
          const ramp = Mechanics.slope(l, Physics.radius);
          const surface = ramp.y + (Physics.radius - (p.x - ramp.x) * ramp.s) / ramp.c;
          if (
            p.x >= ramp.x &&
            p.x <= ramp.end &&
            (p.y <= surface ||
              (level.slope &&
                Math.abs(Mechanics.slope(level, Physics.radius).above(p) - Physics.radius) < 0.001))
          )
            p.y = Math.max(0, surface);
        }
      }
    return { l, b, newTerrain };
  }
  function apply(e) {
    e.preventDefault();
    const { l, b, newTerrain } = conditions();
    const issue = Physics.layoutError(l, run.world);
    if (issue) {
      $('#labError').textContent = issue;
      return;
    }
    run.remember(run.snapshot());
    if (newTerrain) {
      if ((!l.h && !l.slope) || !!l.slope !== !!level.slope) run.world.paint = {};
      if (l.plan !== level.plan) Object.assign(run.world, { groundGrip: {}, pads: {}, patches: [] });
      for (const i of Object.keys(run.world.wallGrip))
        if (+i >= Math.ceil(l.h * 10)) delete run.world.wallGrip[i];
    }
    Object.assign(level, l);
    $('#conditions').close();
    Editor.clearSelection();
    replot(newTerrain);
    if (b && !newTerrain && !Plate.visible(b)) PaperView.go(b);
    pencil();
  }
  function loadPaper(l) {
    const before = run.snapshot();
    const fresh = new Experiment(l);
    run.remember(before);
    Object.assign(level, l);
    Object.assign(run.world, fresh.world);
    run.kick = null;
    Editor.clearSelection();
    Workspace.history(null);
    replot(true);
  }
  function templates() {
    const list = $('#problemCopies');
    if (!list.childElementCount) {
      for (const q of [...questions].sort((a, b) => a.no - b.no)) {
        const button = document.createElement('button');
        button.dataset.copy = q.no;
        button.append($('#atlas [data-question="' + q.no + '"] .sketch').cloneNode(true));
        const name = document.createElement('span');
        name.textContent = q.no + '. ' + q.title;
        button.append(name);
        button.onclick = () => {
          $('#patterns').close();
          loadPaper(A.fromQuestion(q));
        };
        list.append(button);
      }
    }
    $('#patterns').showModal();
  }
  function copyExam(original = level, source = run) {
    const l = A.fromQuestion(original),
      next = source.answerDraft(l);
    Workspace.leave();
    index = -1;
    level = l;
    mine = null;
    edit(next);
    if (next.retainedPaper) Editor.notice('재생하면 도중에 바꾼 장치도 그대로 움직여요.');
  }
  $('#labImport').onclick = templates;
  $('#intoLab').onclick = () => {
    const no = level.no, draft = { run, answer: mine };
    copyExam();
    Workspace.returnLink(no + '번으로 돌아가기', () => Atlas.pick(no, draft));
  };
  $('#plainLab').onclick = () => {
    $('#patterns').close();
    loadPaper(A.terrestrial({ h: 0, balls: [], observe: null }));
  };
  $('#originalLab').onclick = () => {
    $('#patterns').close();
    loadPaper(A.terrestrial());
  };
  $('#practice').onclick = open;
  $('#labParams').onclick = settings;
  $('#resetLab').onclick = () => {
    const l = A.terrestrial();
    if (changing) l.balls[0].id = changing;
    writeForm(l);
  };
  $('#labPlay').onclick = submit;
  function watch(id, manual = false) {
    if ((!manual && manualWatch) || (watched === id && !manual)) return;
    watched = id;
    $('#watchBall').value = id;
    if (manual) {
      manualWatch = true;
      PaperView.follow();
      drawFrame(false);
    }
  }
  $('#watchBall').onchange = (e) => watch(e.target.value, true);
  fields.terrain.onchange = () => {
    const plan = fields.terrain.value === 'plan';
    if (plan !== $('#floorField').hidden && fields.y.value)
      fields.y.value = Number((+fields.y.value + (plan ? -Physics.radius : Physics.radius)).toFixed(6));
    terrainFields();
  };
  form.oninput = launchGuide;
  form.onsubmit = apply;
  tools.innerHTML = Object.keys(names)
    .map(
      (kind) =>
        `<button type="button" data-build="${kind}" title="${hints[kind]}" aria-pressed="false"><svg viewBox="0 -2 48 34" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">${glyph[kind]}</svg><span>${names[kind]}</span></button>`,
    )
    .join('');
  for (const b of tools.children) {
    const k = b.dataset.build;
    b.onclick = () => arm(k);
    let origin;
    b.onpointerdown = (e) => {
      if (e.button !== 0) return;
      origin = { x: e.clientX, y: e.clientY };
      b.setPointerCapture(e.pointerId);
    };
    b.onpointermove = (e) => {
      if (!origin || delta(origin, { x: e.clientX, y: e.clientY }) < 6) return;
      if (tool !== k) arm(k);
      guide(Plate.pos(e), e);
    };
    b.onpointerup = (e) => {
      if (!origin) return;
      const onPaper = document.elementFromPoint(e.clientX, e.clientY)?.closest('#plate');
      if (onPaper && tool === k) {
        const p = Plate.pos(e);
        const part = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-part]')?.dataset.part;
        if (k === 'ball' || k === 'pin' || k === 'pulley') place(k, p, part ?? nearest(p, e));
        else {
          pending = anchor(p, e);
          panel();
        }
        b.onclick = () => {};
        setTimeout(() => (b.onclick = () => arm(k)), 0);
      }
      origin = null;
      Plate.clearGuide();
    };
    b.onlostpointercapture = b.onpointercancel = () => {
      origin = null;
    };
  }
  return {
    open,
    copyExam,
    readout,
    replot,
    clear,
    choose,
    arm,
    begin,
    change,
    guide,
    place,
    remove,
    duplicate,
    nudge,
    settings,
    watch,
    launchLength,
    get selected() {
      return selected;
    },
    get tool() {
      return tool;
    },
    get first() {
      return pending?.id;
    },
    get watched() {
      return run.sim ? watched : level.observe;
    },
  };
})();
