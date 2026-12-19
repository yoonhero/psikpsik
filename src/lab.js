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
    route = [],
    prefer = null,
    transfer = null,
    repeat = false,
    watched = null,
    probe = null,
    manualWatch = false;
  const glyph = {
    spring: '<path d="M3 16h7c-7-14 10-14 4 0s11 14 5 0 11-14 5 0 11 14 5 0 11-14 5 0 11 14 5 0h6"/><circle cx="3" cy="16" r="2"/><circle cx="45" cy="16" r="2"/>',
    damper: '<path d="M3 16h12m17-9H15v18h17m-10-15v12m0-6h23"/><circle cx="3" cy="16" r="2"/><circle cx="45" cy="16" r="2"/>',
    strut: '<path d="M4 2h16M12 2v5l13 11 14 8" stroke-width="2.5"/><circle cx="12" cy="7" r="3" fill="white"/><circle cx="25" cy="18" r="4" fill="white"/><circle cx="39" cy="26" r="5" fill="currentColor"/>',
    gear: '<path fill="#ddd" d="M21 0h6l.5 4.5L31 6l4-2 4 4-2.5 4 1 3 4 1v5l-5 1-1.5 3 1.5 3-4 3-4-3-3.5 1-1 3h-5l-1-4-3-2-4 1-3-4 3-4-1-3-4-1v-5l5-1 2-3-1-3 5-2 2 3 2-.5Z"/><circle cx="24" cy="16" r="7" fill="white"/><circle cx="24" cy="16" r="2"/>',
    ball: `<g stroke="none" transform="translate(17 16)">${Plate.sphere(10, 6)}</g><path d="M31 5h12m-6-6v12" stroke-width="2.5"/>`,
    rope: `<path d="M6 6Q14 31 26 25Q36 20 43 5M8 6Q15 28 25 23Q35 18 41 5"/><path d="m8 9 4-2m0 9 4-3m0 8 4-3m1 8 1-4m6 3 -2-4m8-1 -3-3m7-3 -3-2m7-4 -3-3"/><circle cx="6" cy="5" r="3"/><circle cx="42" cy="5" r="3"/>`,
    pulley: `<path d="M14 24V12a10 10 0 0 1 20 0v9M24 4v16m-8-8h16m-14-6 12 12M18 18 30 6"/><circle cx="24" cy="12" r="8"/><circle cx="24" cy="12" r="2" fill="#222"/><circle cx="14" cy="26" r="3.6" fill="#ccc"/><circle cx="34" cy="22" r="3.6" fill="#ccc"/>`,
  };
  const names = { ball: '공', rod: '막대', pin: '회전축', motor: '전원', pulley: '도르래', rope: '실',
    ...Couplings.names, gear: '기어',
    joint: '연결축', unhook: '연결 풀기', reroute: '실 경로', copy: '조립 복제' };
  const hints = {
    spring: '두 점을 이으세요. 놓은 길이가 자연 길이입니다.',
    damper: '늘거나 줄 때 저항할 두 점을 이으세요.',
    strut: '양끝이 자유롭게 도는 봉입니다. 두 점을 이으세요.',
    gear: '기어의 테두리가 닿으면 서로 맞물립니다.',
    ball: '공을 놓으세요. 막대나 도르래에 달 수도 있습니다.',
    rod: '끌어 놓거나 종이 위에 두 끝점을 찍으세요.',
    pin: '막대 위를 눌러 축을 다세요. 빈 곳에는 고정점을 놓습니다.',
    motor: '회전축에 전원을 놓으면 모터가 됩니다.',
    pulley: '빈 곳에 고정하거나 공·막대에 달고 실을 거세요.',
    rope: '공이나 막대에서 다른 끝으로 끌어 이으세요.',
    reroute: '실을 걸거나 뺄 도르래를 누르세요.',
    copy: '복제할 장치의 중심을 찍으세요. 끌어서 위치를 맞출 수 있습니다.',
    joint: '축을 달 다른 막대의 한 점을 누르세요.',
    unhook: '막대를 떼어 놓을 빈 곳을 누르세요.',
  };
  const isBall = (o) => o?.m !== undefined;
  const linkTool = (kind) => kind === 'rope' || Object.hasOwn(Couplings.names, kind);
  const newWeight = (kind, p) => Object.hasOwn(Couplings.names, kind) && !p.id && !p.gear && p.rod == null;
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
  // Keep the independent experiment at this desk across visits to the
  // exam. Copies opened from a puzzle have their own return link and
  // must not replace the player's build.
  let desk, draft;
  function park() {
    if (level !== desk) return;
    draft = run;
    for (const button of [$('#practice'), $('#mapLab')]) {
      button.title = '이 탭에서 하던 자유 실험 이어서 하기';
      button.setAttribute('aria-label', '자유 실험 이어서 하기');
    }
  }
  function open(example) {
    const fromMap = phase === 'atlas';
    const resume = !example && draft;
    index = -1;
    level = example?.level ?? resume?.level ?? A.terrestrial();
    desk = level;
    draft = null;
    mine = null;
    const experiment = resume || new Experiment(level);
    if (example?.world) {
      experiment.world = example.world;
      experiment.nextId = example.nextId;
    }
    edit(experiment);
    if (resume?.sim) film(false);
    else if (!example) tone(455, 0.08);
    if (fromMap) Workspace.returnLink('문항 선택으로', Atlas.show);
  }
  const blankLevel = () => A.terrestrial({ h: 0, balls: [], observe: null });
  function linkedExample() {
    if (phase !== 'cover' || !location.hash.startsWith('#lab=')) return;
    const slug = location.hash.slice(5);
    if (slug === 'blank') return open({ level: blankLevel() });
    const example = practiceExamples().find((entry) => entry.slug === slug);
    if (example) open(example);
  }
  window.addEventListener('hashchange', linkedExample);
  window.addEventListener('DOMContentLoaded', linkedExample);
  function clear() {
    selected = tool = pending = prefer = transfer = null;
    route = [];
    repeat = false;
    bar.hidden = true;
    $('#plate').classList.remove('labDraw');
    for (const b of builders) b.setAttribute('aria-pressed', 'false');
  }
  function readout(target) {
    const q = questions.find((q) => q.no === level.source);
    $('#labHead h2').textContent = level.moon ? '달 표면' : '자유 실험';
    const planet = Orbit.system(level, Physics.radius);
    const model = level.plan ? '위에서 본 평면 · ' : planet?.satelliteMu ? '지구와 달 · 지표 ' : planet ? '지구 · 지표 ' : '';
    const g = planet ? round(Orbit.earthG) : level.plan ? level.normalG ?? 10 : level.g;
    const data = $('#labData');
    data.textContent = (q ? q.no + '. ' + q.title + '　' : '') + model + 'g = ' + g + ' m/s²';
    if (level.induction) {
      const field = document.createElement('span');
      field.textContent = 'B = ' + level.induction + ' T';
      data.append(field);
    }
    $('#labPlay').disabled = !run.playable;
    $('#partsBook span').textContent = run.sim ? '측정표' : '조립 목록';
    $('#watch').hidden = true;
    if (run.sim) {
      target = HistoryPlot.begin() ?? target;
      manualWatch = false;
      probe = null;
      watched = level.observe;
      const select = $('#watchBall');
      select.replaceChildren();
      for (const b of level.balls) select.append(new Option(b.id + '　' + b.m + ' kg', b.id));
      for (const j of level.links)
        if (linkTool(j.kind) || j.kind === 'rod') select.append(new Option(Connections.name(j.id), j.id));
      for (const g of level.gears) select.append(new Option(Connections.name(g.id), g.id));
      for (const bar of run.world.lines)
        if (bar.kind === 'rod') select.append(new Option(Connections.name(bar.id), 'r' + bar.id));
      $('#watch').hidden = !select.length;
      if (target && [...select.options].some((o) => o.value === target)) {
        manualWatch = true;
        select.value = target;
        if (A.node(level, target)) watched = target;
        else probe = target;
      } else if (watched && A.node(level, watched)) select.value = watched;
      else if (!level.balls.length) probe = select.value;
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
  function tieFrom(o) {
    Editor.select([]);
    tool = 'rope';
    if (o.kind === 'wheel') route = [Rigging.center(level, run.world, o)];
    else if (isBall(o) || (typeof o.id === 'string' && A.isPin(o))) pending = { ...o };
    else prefer = o.id;
    panel();
    Plate.drawMatter();
  }
  function fromPeg(peg, kind) {
    if (kind === 'motor') {
      const arm = A.attached(level, peg.id).find((j) => j.kind === 'rod');
      if (arm) return DriveEditor.power(arm.id, toolList.motors.defaults);
    }
    Editor.select([]);
    tool = kind;
    pending = { ...peg };
    panel();
    Plate.drawMatter();
  }
  function support(o, mode) {
    Editor.select([]);
    tool = mode === 'joint' ? 'joint' : 'unhook';
    transfer = { id: o.id, mode };
    panel();
    Plate.drawMatter();
  }
  function barAt(p, e, exclude) {
    return DriveEditor.near(p, e, { fixed: false, accept: (id) => typeof id === 'number' && id !== exclude });
  }
  function rehang(p, e, save) {
    const { id, mode } = transfer;
    const old = run.world.lines.find((o) => o.id === id);
    const hit = mode === 'joint' && barAt(p, e, id);
    if (mode === 'joint' && !hit) {
      Plate.clearGuide();
      Plate.drawMatter();
      if (save) Editor.notice(hints.joint);
      else Plate.note(e, hints.joint);
      return;
    }
    const pivot = old.pivot ?? old.lastPivot ?? 0.5;
    let o = Objects.withLineMode(Hinges.release(old), hit ? 'pivot' : mode);
    if (hit) Object.assign(o, { parent: hit.id, seat: hit.t, pivot });
    else {
      o = Hinges.anchor(o, pivot, snap(p, false, e.altKey));
      if (mode === 'pivot') o.pivot = pivot;
    }
    const lines = Hinges.align(run.world.lines.map((q) => q.id === id ? o : q));
    const layout = { ...run.world, lines };
    if (save) return commit(structuredClone(level), id, false, layout);
    const issue = Physics.layoutError(Hinges.preview(level, layout), layout);
    Plate.ghost(lines.filter((q, i) => run.world.lines[i] !== q).map((item) => ({ key: 'lines', item })), !!issue);
    Plate.drawMatter(level, layout);
    Plate.note(e, issue || (hit ? Connections.label({ rod: hit.id, t: hit.t }) + '에 연결' : '이곳에 놓기'), !!issue);
  }
  function commit(next, id, reset = false, layout = run.world) {
    Hinges.positionLoads(next, layout);
    A.freeGuides(next);
    const reason = Physics.layoutError(next, layout);
    if (reason) {
      Editor.notice(reason, true);
      Plate.drawMatter();
      panel();
      return false;
    }
    const adjusting = id && id === selected && $('#partMore')?.getAttribute('aria-expanded') === 'true';
    const added = typeof id === 'string' && !A.get(level, id) && A.get(next, id);
    run.remember(run.snapshot());
    Object.assign(level, next);
    if (layout !== run.world) Object.assign(run.world, layout);
    Motors.prune(level, run.world);
    if (run.kick && !A.node(level, run.kick.target)) run.kick = null;
    Editor.clearSelection();
    selected = typeof id === 'number' ? null : id;
    replot(reset);
    if (adjusting && $('#partDetails')) {
      $('#partMore').setAttribute('aria-expanded', 'true');
      $('#partDetails').hidden = false;
    }
    if (typeof id === 'number') Editor.select([id]);
    if (added) fitSound(A.isPin(added) ? 'pin' : added.kind);
    return true;
  }
  function alter(fn) {
    if (!get()) return;
    const next = structuredClone(level),
      o = A.get(next, selected);
    if (fn(o, next) === false) return panel();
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
    if (linkTool(get()?.kind) || ['gear', 'rod', 'pulley'].includes(get()?.kind)) return copyGroup(selected);
    const b = get()?.kind === 'wheel' ? Rigging.center(level, run.world, get()) : get();
    if (!isBall(b) && b?.kind !== 'wheel') return false;
    for (const [dx, dy] of [
      [1.2, 0],
      [-1.2, 0],
      [0, 1.2],
      [1.2, 1.2],
      [0, -1.2],
      [2.4, 0],
    ]) {
      const next = structuredClone(level),
        other = isBall(b) ? A.addBall(next, b.x + dx, b.y + dy, b.m)
          : A.addWheel(next, b.x + dx * (b.r * 2 + 0.5), b.y + dy * (b.r * 2 + 0.5), b.r);
      if (isBall(b)) {
        other.angle = b.angle;
        other.v = b.v;
        for (const key of ['guide', 'charge', 'driveForce']) if (b[key] != null) other[key] = structuredClone(b[key]);
      }
      if (!Physics.layoutError(next, run.world)) return commit(next, other.id);
    }
    Editor.notice('바로 옆에 복제할 자리가 없습니다.', true);
    return true;
  }
  function copyGroup(id) {
    const parts = Rigging.cluster(level, run.world, id);
    const center = Rigging.midpoint(level, run.world, parts);
    if (!Number.isFinite(center.x)) return false;
    Editor.select([]);
    transfer = { id, parts, center };
    tool = 'copy';
    panel();
    Plate.drawMatter();
    return true;
  }
  function placeCopy(p, e, save) {
    const { id, parts, center } = transfer;
    const grid = !e.altKey && $('#grid').getAttribute('aria-pressed') === 'true' ? 2 : 100;
    const dx = Math.round((p.x - center.x) * grid) / grid;
    const dy = Math.round((p.y - center.y) * grid) / grid;
    const clone = Rigging.duplicate(level, run.world, parts, run.nextId, dx, dy);
    if (save) {
      if (commit(clone.scene, clone.ids.get(id), false, clone.layout)) run.nextId = clone.nextId;
      return;
    }
    const issue = Physics.layoutError(clone.scene, clone.layout);
    Plate.copyGuide(parts, dx, dy, !!issue);
    Plate.note(e, issue || parts.size + '개 함께 복제', !!issue);
  }
  function moveAssembly(id, dx, dy, e, save = true) {
    const parts = Rigging.cluster(level, run.world, id);
    const { scene, layout } = Rigging.translate(level, run.world, parts, dx, dy);
    if (save) {
      if (dx || dy) commit(scene, id, false, layout);
      else choose(id);
      return;
    }
    const issue = Physics.layoutError(scene, layout);
    Plate.shiftDevices(parts, dx, dy);
    Plate.drawMatter(scene, layout);
    Plate.note(e, issue || parts.size + '개 함께 이동 · ' + decimal(dx) + ', ' + decimal(dy) + ' m', !!issue);
  }
  function nudge(dx, dy) {
    if (!get()) return false;
    if (linkTool(get().kind)) moveAssembly(selected, dx, dy);
    else alter((o, l) => offset(l, o, dx, dy));
    return true;
  }
  function panel() {
    const o = get();
    bar.hidden = !tool && !o;
    $('#plate').classList.toggle('labDraw', !!tool);
    for (const b of builders) b.setAttribute('aria-pressed', (tool === 'pair' ? 'pulley' : tool) === b.dataset.build);
    if (bar.hidden) return;
    const globe = Orbit.system(level, Physics.radius);
    const limit = globe ? Orbit.maxCoordinate : 1e6;
    let content = makeIcon('back', '선택 해제', 'partDone');
    let title = '', fine = '', actions = '', caption = '';
    const option = (id, name, t) => `<button type="button" id="${id}"><i data-icon="${name}"></i>${t}</button>`;
    const action = (id, t) => `<button type="button" id="${id}" class="wordButton">${t}</button>`;
    const tie = action('partTie', o?.kind === 'wheel' ? '실 걸기' : '실 묶기');
    const companion = isBall(o) ? level.wheels.find((w) => w.hub === o.id)
      : o?.kind === 'wheel' && typeof o.hub === 'string' ? A.node(level, o.hub) : null;
    if (tool) {
      let hint = tool === 'pair' ? '두 추를 매달 도르래의 중심을 누르세요.' : pending ? '다른 끝을 고르세요.' : hints[tool];
      if (tool === 'rod' && !pending && run.world.lines.some((o) => o.kind === 'rod'))
        hint = '기존 막대에서 시작하면 연결축이 됩니다.';
      if (pending && tool === 'motor') hint = '이 축에서 돌릴 막대의 끝을 찍으세요.';
      if (tool === 'ball' && transfer) hint = '다른 막대에 달거나 빈 곳에 놓으세요.';
      if (tool === 'gear' && transfer?.mate) hint = '맞물릴 방향을 찍으세요.';
      if (Object.hasOwn(Couplings.names, tool)) {
        if (pending) hint = '부품에 잇거나 빈 곳에 추를 다세요.';
        else if (!prefer) hint = '두 점을 이으세요. 빈 곳은 시작점 고정, 끝에는 추.';
      }
      if (tool === 'rope') {
        if (pending) hint = level.wheels.length ? '도르래를 거치거나 끝을 묶으세요.' : '다른 끝을 묶으세요.';
        else if (route.length) hint = '실을 묶을 첫 지점을 고르세요.';
        else if (prefer != null) hint = '표시된 부품에서 묶을 곳을 누르세요.';
      }
      const path = route.length > 2 ? '도르래 ' + route.length + '개' : route.map((w) => 'P' + w.id.slice(1)).join(' → ');
      if (linkTool(tool) && !route.length)
        content += '<select id="linkKind" aria-label="연결 방식">' + Connections.kinds(tool) + '</select>';
      else content += `<b>${names[tool] ?? '도르래'}${path ? ' · ' + path : ''}</b>`;
      content += '<span>' + hint + '</span>';
      if (pending || route.length) content += makeIcon('undo', '한 점 취소', 'partBack');
      if (linkTool(tool)) content += action('partRoute', '목록 연결');
      if (tool === 'pulley' && !transfer) content += action('partPair', '두 추 함께');
      if (tool !== 'motor' && tool !== 'reroute' && !transfer && !route.length && !pending)
        content += `<button id="partRepeat" type="button" class="wordButton" aria-pressed="${repeat}" title="같은 도구 계속 쓰기">연속</button>`;
    } else if (isBall(o)) {
      title = '공 ' + o.id;
      const mass = field('bodyMass', '질량', o.m, 'kg', 0.1, 20, 0.01);
      if (o.mount) {
        fine = mass + field('loadRatio', Connections.name(Rigging.owner(o.mount)), round(o.mount.t * 100), '%', 0, 100);
        if (o.mount.gear) fine += field('loadAngle', '각도', o.mount.angle, '°', -360, 360);
        content += action('partMove', '다시 달기');
      } else if (o.fixed) {
        fine = mass;
        content += action('partToggle', '고정 풀기');
      } else {
        content += mass;
        fine = field('bodySpeed', '속력', o.v, 'm/s', 0, globe ? Orbit.maxSpeed : Assembly.flatSpeedLimit) +
          field('bodyAngle', '방향', o.angle, '°', -360, 360);
        fine += '<label>직선 가이드<select id="bodyGuide"><option value="">없음</option>' +
          '<option value="0">가로</option><option value="90">세로</option><option value="angle">각도 지정</option></select></label>';
        if (o.guide != null) fine += field('guideAngle', '가이드 각도', o.guide, '°', -360, 360);
      }
      content += tie;
      actions = option('partDetail', 'controls', '위치와 실험 조건') + option('partCopy', 'copy', '공 복제');
    } else if (o.kind === 'gear') {
      title = Connections.name(o.id);
      const mesh = Gears.pairs(level).filter((pair) => pair.includes(o)).map((pair) => pair.find((g) => g !== o));
      caption = '반지름 ' + decimal(Gears.radius(o)) + ' m · I = ' + decimal(Gears.inertia(o)) + ' kg·m²';
      if (mesh.length) caption += ' · ' + mesh.map((g) => Connections.name(g.id) + '와 ' + o.teeth + '∶' + g.teeth).join(', ');
      if (o.rack) caption += ' · 가로 레일에서 미끄러지지 않고 구릅니다.';
      else content += action('meshGear', '맞물리기');
      content += action('partMotor', Motors.mounted(level, run.world, o.id) ? '모터 선택' : '전원 연결') + tie;
      fine = field('gearTeeth', '잇수', o.teeth, '개', 8, 72, 1) +
        field('gearMass', '질량', o.mass, 'kg', 0.1, 50) +
        field('partX', '가로', round(o.x), 'm', -limit, limit) +
        field('partY', level.plan ? '세로' : '높이', round(height(level, o)), 'm', level.plan ? -limit : 0, limit);
      actions = option('gearRack', 'edit', o.rack ? '기어로 바꾸기' : '구름바퀴로 바꾸기') +
        option('partCopy', 'copy', '장치째 복제');
    } else if (A.isPin(o) || o.kind === 'wheel') {
      title = (o.kind === 'wheel' ? '도르래 P' : '고정점 O') + o.id.slice(1);
      if (o.hub?.rod != null)
        fine = field('hubRatio', Connections.name(o.hub.rod), round(o.hub.t * 100), '%', 0, 100);
      else if (o.hub) fine = field('hubMass', '공 ' + o.hub, A.node(level, o.hub).m, 'kg', 0.1, 20, 0.01);
      else fine = field('partX', '가로', round(o.x), 'm', -limit, limit) +
        field('partY', level.plan ? '세로' : '높이', round(height(level, o)), 'm', level.plan || globe ? -limit : 0, limit);
      if (o.kind === 'wheel') {
        fine += field('radius', '반지름', o.r, 'm', 0.2, 1000);
        if (o.hub) content += action('partMove', '다시 달기');
        if (canHang(o)) content += action('partWeight', '추 달기');
        actions = option('partCopy', 'copy', '도르래 복제');
      } else content += action('partArm', '막대 달기') + action('partMotor', '전원 연결');
      content += tie;
    } else if (Couplings.has(o)) {
      const length = Couplings.span(level, run.world, o);
      title = Connections.name(o.id);
      caption = Connections.caption(o) + ' · 현재 길이 ' + decimal(length) + ' m';
      if (o.kind === 'spring') {
        content += field('linkK', 'k', o.k, 'N/m', 0.01, 2000);
        fine = field('linkRest', '자연 길이', o.rest, 'm', 0, 1e5);
        caption += ' · ' + Parts.axialForce(o.k * (length - o.rest));
        actions += option('balanceSpring', 'edit', '현재 길이를 자연 길이로');
      } else if (o.kind === 'damper') {
        content += field('linkC', 'c', o.c, 'N·s/m', 0, 2000);
        caption += ' · 두 끝이 가까워지거나 멀어질 때 저항합니다.';
      } else {
        content += '<span>' + decimal(length) + ' m</span>';
        caption += ' · 양끝은 회전하고 길이는 일정합니다.';
      }
      content += action('partRoute', '연결 편집');
      actions += option('partCopy', 'copy', '장치째 복제');
    } else if (o.kind === 'rope') {
      const spec = Rigging.design(level, run.world, o);
      const fixed = o.fixedLength != null;
      title = '실 ' + o.id.slice(1);
      caption = Connections.caption(o) + ' · ' + (fixed ? '여유 ' + decimal(spec.slack) : decimal(spec.length)) + ' m';
      fine = fixed ? field('fixedLength', '전체', o.fixedLength, 'm', 0, limit) :
        field('slack', '여유', o.slack, 'm', 0, limit);
      content += '<span class="cordLength">' + decimal(spec.length) + ' m</span>';
      if (level.wheels.length) content += action('partWrap', o.via?.length ? '걸기·빼기' : '도르래 걸기');
      content += action('partRoute', '연결 편집');
      actions = option('partCopy', 'copy', '장치째 복제');
    } else {
      const [a, b] = A.ends(level, o);
      const name = (p) => (A.isPin(p) ? 'O' : p.id);
      title = (o.kind === 'rod' ? '연결봉 ' : '도르래 ') + name(a) + '–' + name(b);
      if (o.kind === 'rod') {
        fine = field('rodLength', '길이', decimal(delta(a, b)), 'm', 0.5, 1e5);
        if (A.isPin(a) || A.isPin(b)) {
          const peg = A.isPin(a) ? a : b;
          content += action('partPeg', '회전축 ' + Connections.name(peg.id));
        } else {
          if (o.axis != null) fine += field('armRatio', '축 위치', round(o.axis * 100), '%', 0, 100);
          content += action('partToggle', o.axis == null ? '축 달기' : '축 풀기');
        }
        if (Motors.bearing(level, run.world, o.id))
          content += action('partMotor', Motors.mounted(level, run.world, o.id) ? '모터 선택' : '전원 연결');
        content += tie;
        const drive = A.isPin(b) ? a : b;
        fine += field('torqueForce', drive.id + ' 접선력', drive.drive, 'N', -60, 60);
      } else {
        fine = field('wheelY', '높이', round(height(level, { y: o.height })), 'm', globe ? -limit : 0.5, limit) +
          field('wheelRadius', '반지름', round(A.wheel(level, o).r), 'm', 0.48, 1000);
        content += action('unGuide', '수직 가이드 풀기');
      }
    }
    if (o && !tool) {
      if (companion) actions += option('partMate', 'edit', Connections.label(companion) + ' 선택');
      content += `<button type="button" id="partMore" class="adjust" aria-controls="partDetails" aria-expanded="false"
        aria-label="세부 조정"><i data-icon="controls"></i>조정</button>` + makeIcon('trash', '선택 삭제', 'partRemove') +
        `<div id="partDetails" class="paperMenu adjustments" hidden>
          <div class="detailHeader"><b>${title}</b>${makeIcon('close', '세부 조정 닫기', 'closePart')}</div>
          ${caption ? '<p>' + caption + '</p>' : ''}
          <div class="partFields">${fine}</div><div class="partOptions">${actions}</div>
        </div>`;
    }
    // A change event can fire between pointerdown and click on the next
    // field. Update values in place while the chosen part stays the same.
    const shape = [
      selected,
      tool,
      !!pending,
      o?.axis != null,
      o?.fixed,
      o?.kind,
      o?.via?.length,
      o?.hub?.rod ?? o?.hub,
      Rigging.owner(o?.mount),
      o?.guide,
      o?.rack,
      companion?.id,
      !!level.wheels.length,
      o?.kind === 'wheel' && canHang(o),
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
        if (bar.querySelector('.cordLength') && draft.content.querySelector('.cordLength'))
          bar.querySelector('.cordLength').textContent = draft.content.querySelector('.cordLength').textContent;
        const note = bar.querySelector('#partDetails p');
        if (note) note.textContent = caption;
        return;
      }
    }
    bar.dataset.shape = shape;
    bar.innerHTML = content;
    if (title) {
      const label = document.createElement('b');
      label.textContent = title;
      $('#partDone').after(label);
      $('#partMore').onclick = () => Inspector.disclose($('#partMore'), $('#partDetails'));
      $('#closePart').onclick = () => {
        Inspector.close();
        $('#partMore').focus({ preventScroll: true });
      };
    }
    for (const i of bar.querySelectorAll('[data-icon]')) icon(i, i.dataset.icon);
    $('#partDone').onclick = () => choose(tool === 'reroute' ? selected : null);
    if ($('#partRepeat')) $('#partRepeat').onclick = (e) => {
      repeat = !repeat;
      e.currentTarget.setAttribute('aria-pressed', repeat);
    };
    if ($('#partBack')) $('#partBack').onclick = rewind;
    if ($('#linkKind')) $('#linkKind').onchange = (e) => {
      tool = e.target.value;
      Plate.clearGuide();
      panel();
      Plate.drawMatter();
      $('#linkKind')?.focus({ preventScroll: true });
    };
    if ($('#partPair')) $('#partPair').onclick = () => {
      tool = 'pair';
      panel();
    };
    if ($('#partRoute')) $('#partRoute').onclick = () => Connections.open(get(), pending, route);
    if (!o || tool) return;
    if ($('#balanceSpring')) $('#balanceSpring').onclick = () =>
      alter((j, l) => { j.rest = Couplings.span(l, run.world, j); });
    if ($('#meshGear')) $('#meshGear').onclick = () => {
      const mate = selected;
      arm('gear');
      transfer = { mate };
      panel();
    };
    if ($('#gearRack')) $('#gearRack').onclick = () => alter((g) => { g.rack = !g.rack; });
    if ($('#bodyGuide')) {
      const guide = $('#bodyGuide');
      guide.value = o.guide == null ? '' : [0, 90].includes(o.guide) ? String(o.guide) : 'angle';
      guide.onchange = () => alter((b) => {
        if (!guide.value) delete b.guide;
        else b.guide = guide.value === 'angle' ? 45 : +guide.value;
      });
    }
    if ($('#partWrap')) $('#partWrap').onclick = () => {
      tool = 'reroute';
      panel();
      Plate.drawMatter();
    };
    if ($('#partTie')) $('#partTie').onclick = () => tieFrom(get());
    if ($('#partMove')) $('#partMove').onclick = () => {
      const id = selected;
      arm(isBall(o) ? 'ball' : 'pulley');
      transfer = id;
      panel();
    };
    if ($('#partMate')) $('#partMate').onclick = () => choose(companion.id);
    if ($('#partWeight')) $('#partWeight').onclick = () => alter((w, l) => {
      const p = Rigging.center(l, run.world, w);
      hang(A.addBall(l, p.x, p.y), p, l);
    });
    if ($('#unGuide')) $('#unGuide').onclick = () => {
      const next = structuredClone(level);
      const wheel = A.unguide(next, A.get(next, o.id));
      commit(next, wheel.id);
    };
    $('#partRemove').onclick = () => remove();
    if ($('#partCopy')) $('#partCopy').onclick = duplicate;
    if ($('#partDetail')) $('#partDetail').onclick = () => {
      Inspector.close();
      settings();
    };
    if ($('#partArm')) $('#partArm').onclick = () => fromPeg(get(), 'rod');
    if ($('#partPeg')) $('#partPeg').onclick = () => choose(A.ends(level, get()).find(A.isPin).id);
    if ($('#partMotor')) $('#partMotor').onclick = () =>
      A.isPin(get()) ? fromPeg(get(), 'motor') : DriveEditor.power(get().id, toolList.motors.defaults);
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
          if (f.id === 'guideAngle') o.guide = v;
          if (f.id === 'linkK') o.k = v;
          if (f.id === 'linkRest') o.rest = v;
          if (f.id === 'linkC') o.c = v;
          if (f.id === 'loadAngle') o.mount.angle = v;
          if (f.id === 'gearMass') o.mass = v;
          if (f.id === 'gearTeeth' && !Gears.resize(l, o, v, run.world.motors)) {
            Editor.notice('맞물림을 유지할 수 없습니다. 기어를 옮기거나 잇수를 바꿔 보세요.', true);
            return false;
          }
          if (f.id === 'hubMass') A.node(l, o.hub).m = v;
          if (f.id === 'hubRatio') o.hub.t = v / 100;
          if (f.id === 'loadRatio') o.mount.t = v / 100;
          if (f.id === 'radius') o.r = v;
          if (f.id === 'partX') o.x = v;
          if (f.id === 'partY') o.y = groundY(l, v);
          if (f.id === 'slack') o.slack = v;
          if (f.id === 'fixedLength') o.fixedLength = v;
          if (f.id === 'armRatio') o.axis = v / 100;
          if (f.id === 'wheelY') o.height = groundY(l, v);
          if (o.kind === 'rod' || o.kind === 'pulley') {
            const [a, b] = A.ends(l, o);
            if (f.id === 'torqueForce') (A.isPin(b) ? a : b).drive = v;
            if (f.id === 'wheelRadius') {
              const w = A.wheel(l, o),
                d = Math.sign(a.x - b.x) * v;
              a.x = w.x + d;
              b.x = w.x - d;
            }
            if (f.id === 'rodLength') {
              const start = A.isPin(b) || b.mount ? b : a,
                end = start === a ? b : a;
              Object.assign(end, A.between(start, end, v / delta(start, end)));
            }
          }
        });
      };
    }
  }
  let guides = [];
  function snap(p, ball = false, alt = false, id, origin, radius = 0) {
    guides = [];
    let { x, y } = p;
    if (!alt && $('#grid').getAttribute('aria-pressed') === 'true') {
      x = Math.round(2 * x) / 2;
      const origin = level.plan ? 0 : Physics.radius;
      y = Math.round(2 * (y + origin)) / 2 - origin;
    } else if (!alt) {
      const gap = Math.min(0.28, (matchMedia('(pointer: coarse)').matches ? 7 : 5) / Plate.ppm);
      ({ x, y, guides } = Rigging.align(level, run.world, p, gap, { id, origin, radius }));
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
    if (o.mount?.gear) {
      o.mount = Gears.pin(Gears.get(l, o.mount.gear), { x: o.x + dx, y: o.y + dy });
    } else if (o.mount) {
      const bar = run.world.lines.find((b) => b.id === o.mount.rod);
      const advance = dx * (bar.x2 - bar.x1) + dy * (bar.y2 - bar.y1);
      o.mount.t = clamp(o.mount.t + advance / delta(...Objects.ends(bar)) ** 2, 0, 1);
    } else if (o.kind === 'wheel' && o.hub) {
      const p = Rigging.center(l, run.world, o);
      mount(l, o, { x: p.x + dx, y: p.y + dy });
    } else if (!o.kind || o.kind === 'wheel' || o.kind === 'gear') shift(o);
    else if (o.kind === 'pulley') {
      for (const b of A.ends(l, o)) b.x += dx;
      o.height += dy;
    } else for (const p of A.ends(l, o)) shift(p);
  }
  function mount(l, w, p, exact = false, e = {}) {
    const hit = DriveEditor.near(p, e);
    const b = A.node(l, nearest(p, e));
    const pos = b?.m && (!exact || delta(b, p) < 1e-6) ? b : hit?.pin ?? (exact ? p : snap(p, false, false, w.id, null, w.r));
    w.x = pos.x;
    w.y = pos.y;
    if (pos === b) w.hub = b.id;
    else if (hit) w.hub = { rod: hit.id, t: hit.t };
    else delete w.hub;
  }
  // Put the load on the existing axle. The chosen radius and the point
  // on a supporting bar must survive either order of assembly.
  const canHang = (w) => !w.hub || typeof w.hub.rod === 'number';
  function hang(b, w, scene) {
    if (w.hub) b.mount = { ...w.hub };
    else delete b.mount;
    if (b.mount) delete b.guide;
    Object.assign(b, { x: w.x, y: w.y, fixed: false, v: 0 });
    if (scene) A.get(scene, w.id).hub = b.id;
  }
  function positionBall(b, p, e = {}, exact = false, scene) {
    const w = wheelAt(p, e);
    if (w && canHang(w) && delta(p, w) <= (exact ? 1e-6 : w.r) &&
        !level.wheels.some((other) => other.hub === b.id)) {
      hang(b, w, scene);
      return Connections.label(w) + '에 추 달기';
    }
    const hit = (!exact || e.coordinates) && barAt(p, e);
    const gear = !hit && (!exact || e.coordinates) && gearPin(p, e.coordinates);
    if (hit || gear) {
      const mount = hit ? { rod: hit.id, t: hit.t } : gear;
      delete b.guide;
      Object.assign(b, hit ? hit.pin : Gears.point(level, gear), { mount, fixed: false, v: 0 });
      return Connections.label(b.mount) + '에 추 달기';
    }
    delete b.mount;
    Object.assign(b, exact ? p : snap(p, true, false, b.id));
    return '';
  }
  function place(kind, p, id = null, exact = false, event) {
    const next = structuredClone(level);
    if (exact && !event) {
      event = { coordinates: true, altKey: true };
      id = next.balls.find((b) => delta(b, p) < 1e-6)?.id ?? id;
    }
    const moving = kind === tool && typeof transfer === 'string' && A.get(next, transfer);
    let o = id ? A.get(next, id) : null;
    if (kind === 'gear') {
      o = Gears.add(next, p.x, p.y);
      Object.assign(o, gearPosition(o, p, exact));
    } else if (kind === 'ball') {
      o = moving || A.addBall(next, p.x, p.y);
      positionBall(o, p, event, exact, next);
    } else if (kind === 'pin') {
      if (o?.mount?.gear || o?.kind === 'gear') {
        Editor.notice('기어에는 이미 중심축이 있습니다.');
        return false;
      }
      if (o?.mount) return DriveEditor.attach(o.mount.rod, o.mount.t);
      const hit = DriveEditor.near(p, event);
      if (hit && !isBall(o)) return DriveEditor.attach(hit.id, hit.t);
      if (isBall(o)) o.fixed = !o.fixed;
      else if (!o) {
        const why = DriveEditor.curved(p, event?.pointerType === 'touch', exact);
        if (why) {
          Editor.notice(why, true);
          return false;
        }
        const q = exact ? p : snap(p);
        o = A.pin(next, q.x, q.y);
      } else {
        Editor.notice('막대나 빈 곳을 고르세요.');
        return false;
      }
    } else if (kind === 'pulley') {
      o = moving || A.addWheel(next, p.x, p.y);
      mount(next, o, p, exact, event);
    } else if (kind === 'pair') {
      const q = exact ? p : snap(p);
      const a = A.addBall(next, q.x - 1.5, q.y - 3.25, 3),
        b = A.addBall(next, q.x + 1.5, q.y - 3.25, 2);
      const globe = Orbit.system(next, Physics.radius);
      const floor = (x) => !globe ? 0 : q.y < globe.cy ? -Infinity : Orbit.surface(globe, x, Physics.radius);
      const y = Math.max(a.y, floor(a.x), floor(b.x));
      a.y = b.y = y;
      o = A.addWheel(next, q.x, Math.max(q.y, y + 1.25), 1.5);
      A.connect(next, 'rope', a, b, [o]);
    } else return false;
    return commit(next, o.id);
  }
  function nearest(p, e) {
    // Keep selection generous, but don't pull a new endpoint across two
    // grid intervals when the paper is zoomed out or a phone is sideways.
    const reach = (e.pointerType === 'touch' ? 21 : 13) / Plate.ppm;
    const threshold = e.coordinates ? 1e-6 : clamp(reach, 0.54, tool ? 0.8 : Infinity);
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
  function wheelAt(p, e) {
    const padding = (e.pointerType === 'touch' ? 7 : 3) / Plate.ppm;
    return Rigging.wheels(level, run.world).find((w) => delta(w, p) < w.r + padding);
  }
  function gearPin(p, exact) {
    const g = level.gears.find((g) => delta(g, p) <= Gears.radius(g) + (exact ? 1e-7 : 0.03));
    if (!g) return;
    if (exact) return { gear: g.id, t: Math.min(1, delta(g, p) / Gears.radius(g)),
      angle: Math.atan2(p.y - g.y, p.x - g.x) * 180 / Math.PI };
    const pin = Gears.pin(g, p);
    if (pin.t < 0.12) { pin.t = 0; pin.angle = 0; }
    return pin;
  }
  function gearPosition(g, p, exact) {
    const mate = transfer?.mate && Gears.get(level, transfer.mate);
    const at = exact ? p : snap(p, false, false, g.id);
    return Gears.snap(level, g, at, exact ? 0 : clamp(12 / Plate.ppm, 0.12, 0.65), mate);
  }
  function reroute(w, e, save, end) {
    Plate.clearGuide();
    if (!w) {
      Plate.drawMatter();
      if (save) Editor.notice(hints.reroute);
      return;
    }
    const next = structuredClone(level), j = A.get(next, selected);
    const via = Rigging.thread(next, run.world, j, w, end);
    if (via.length) j.via = via;
    else delete j.via;
    if (save) return commit(next, selected);
    const error = A.issue(next, run.world);
    Plate.drawMatter(next);
    const change = via.some((q) => q.id === w.id) ? '에 걸기' : '에서 빼기';
    Plate.note(e, error || Connections.label(w) + change, !!error);
  }
  function anchor(p, e, kind = tool, origin = pending) {
    const id = nearest(p, e);
    const owner = id && A.node(level, id);
    if (kind === 'rod' && !owner && (!e.altKey || e.coordinates)) {
      const hit = barAt(p, e);
      if (hit) return { ...hit.pin, rod: hit.id, t: hit.t };
    }
    if (linkTool(kind)) {
      const hit = DriveEditor.near(p, e);
      const wheel = kind === 'rope' && !e.coordinates && wheelAt(p, e);
      if (wheel && (delta(wheel, p) < wheel.r || (!hit && (!owner || delta(p, owner) > delta(p, wheel))))) return wheel;
      if (hit && (!owner || delta(p, hit.pin) + 0.1 < delta(p, owner) || hit.id === prefer))
        return { ...hit.pin, rod: hit.id, t: hit.t };
      const pin = (!e.altKey || e.coordinates) && gearPin(p, e.coordinates);
      if (pin && (!owner || prefer === pin.gear)) return { ...pin, ...Gears.point(level, pin) };
    }
    return owner ? { ...owner } : e.coordinates ? p : snap(p, false, e.altKey, null, origin);
  }
  // Coordinate entry and gestures resolve the same kinds of endpoints.
  // Only an exact hit attaches a part when the user typed its position.
  function placeSpan(kind, a, b) {
    const event = { coordinates: true, altKey: true };
    const start = anchor(a, event, kind);
    const end = anchor(b, event, kind, start);
    return join(start, end, kind === tool ? route : [], event, kind);
  }
  const addEnd = (l, p) => p.rod != null || p.gear ? Rigging.ref(p) : p.id ? A.node(l, p.id) : A.pin(l, p.x, p.y);
  function join(start, end, via = route, event, kind = tool) {
    if (start.id && start.id === end.id) {
      Editor.notice('다른 끝을 고르세요.');
      return false;
    }
    const next = structuredClone(level);
    let a = start.id && A.node(next, start.id),
      b = end.id && A.node(next, end.id);
    if (linkTool(kind)) {
      // Draw from an empty support to an empty bob in one gesture. A
      // pre-existing socket always wins, including a second fixed pin.
      const from = addEnd(next, start);
      const to = newWeight(kind, end) ? A.addBall(next, end.x, end.y) : addEnd(next, end);
      const j = A.connect(next, kind, from, to, via, run.world);
      return commit(next, j.id);
    }
    if (kind === 'pulley') {
      if (!isBall(a) || !isBall(b)) {
        Editor.notice('다른 공을 고르세요.');
        return false;
      }
      const r = Math.abs(a.x - b.x) / 2;
      if (r < 0.2) {
        Editor.notice('두 추의 가로 간격을 넓혀 주세요.', true);
        return false;
      }
      const w = A.addWheel(next, (a.x + b.x) / 2, Math.max(a.y, b.y) + Math.max(3, r + 1), r);
      A.connect(next, 'rope', a, b, [w]);
      return commit(next, w.id);
    }
    if (start.rod != null || end.rod != null) {
      const weight = isBall(a) ? a : isBall(b) ? b : null;
      if (weight && !weight.mount && !weight.fixed) {
        const arm = Hinges.bar(run.nextId, start, end);
        weight.mount = { rod: arm.id, t: 1 - arm.pivot };
        weight.v = 0;
        const layout = { ...run.world, lines: [...run.world.lines, arm] };
        if (delta(start, end) < 0.5) {
          Editor.notice('끝점을 더 멀리 잡아 주세요.', true);
          return false;
        }
        if (!commit(next, arm.id, false, layout)) return false;
        run.nextId++;
        return true;
      }
      if ((start.rod != null && end.rod != null) || a || b) {
        Editor.notice('막대에서 빈 곳이나 자유로운 공까지 그리세요.');
        return false;
      }
      return DriveEditor.bar(start, end);
    }
    if (!isBall(a) && !isBall(b)) {
      if (a && b) {
        Editor.notice('두 고정점을 이으려면 실을 고르세요.');
        return false;
      }
      return DriveEditor.bar(start, end, a ? 0 : b ? 1 : undefined, event);
    }
    a ??= A.pin(next, start.x, start.y);
    b ??= A.pin(next, end.x, end.y);
    const j = A.connect(next, 'rod', a, b);
    return commit(next, j.id);
  }
  function rewind() {
    if (route.length) route.pop();
    else pending = null;
    panel();
    Plate.clearGuide();
    Plate.drawMatter();
  }
  function guide(p, e, a = pending, via = route) {
    if (!tool) return;
    guides = [];
    if (tool === 'copy') return placeCopy(p, e, false);
    if (tool === 'reroute') return reroute(wheelAt(p, e), e, false);
    if (tool === 'joint' || tool === 'unhook') return rehang(p, e, false);
    if (tool === 'gear') {
      const g = { teeth: 18 };
      Object.assign(g, gearPosition(g, p, e.altKey));
      const mate = level.gears.find((q) => !q.rack && Math.abs(delta(q, g) - Gears.radius(q) - Gears.radius(g)) < 1e-7);
      Plate.buildGuide('gear', { ...g, r: Gears.radius(g) });
      Plate.note(e, mate ? Connections.name(mate.id) + '에 맞물리기' : '기어 놓기 · 18개');
      return;
    }
    if (tool === 'motor') {
      const peg = level.pins.find((q) => q.id === nearest(p, e));
      if (peg && !a) {
        Plate.buildGuide('pin', peg);
        Plate.note(e, '이 축에서 돌릴 막대 선택');
        return;
      }
      return DriveEditor.draw(a ?? p, a ? snap(p, false, e.altKey) : null, toolList.motors.defaults, false, e);
    }
    if (tool === 'pulley') {
      const w = { id: transfer, r: transfer ? A.get(level, transfer).r : 0.75 };
      mount(level, w, p, e.altKey, e);
      Plate.buildGuide('pulley', w);
      Plate.alignment(guides);
      Plate.note(e, !w.hub ? '고정 도르래' : (w.hub.rod != null ? Connections.label(w.hub) : '공 ' + w.hub) + '에 달기');
      return;
    }
    if (tool === 'pin') {
      const hit = DriveEditor.near(p, e);
      if (hit) {
        Plate.buildGuide('pin', hit.pin);
        Plate.note(e, (hit.board ? '판을 막대로 전환 · ' : '회전축 달기 · ') + round(hit.t * 100) + '%', false, hit.pin);
        return;
      }
      const why = DriveEditor.curved(p, e.pointerType === 'touch', e.altKey);
      if (why) {
        Plate.clearGuide();
        Plate.note(e, why, true);
        return;
      }
    }
    if (tool === 'ball') {
      const q = { id: transfer };
      const note = positionBall(q, p, e, e.altKey);
      Plate.buildGuide('ball', q);
      Plate.alignment(guides);
      Plate.note(e, note, false, q.mount && q);
      return;
    }
    let q = tool === 'pair' ? snap(p, false, e.altKey) : anchor(p, e, tool, a);
    const weight = a && newWeight(tool, q);
    if (weight) q = snap(p, true, e.altKey, null, a);
    const length = Plate.buildGuide(tool === 'pair' ? 'pulley' : tool, weight ? { ...q, m: 1 } : q, a, via);
    Plate.alignment(guides);
    let note = '';
    if (linkTool(tool)) note = (weight ? '새 추 1 kg' : Connections.label(q)) +
      (length != null && q.kind !== 'wheel' ? ' · ' + decimal(length) + ' m' : '');
    if (tool === 'rod' && a) {
      const link = (isBall(a) || isBall(q)) && a.rod == null && q.rod == null;
      note = (link ? '연결봉 ' : '막대 ') + decimal(delta(a, q)) + ' m';
      const bearing = !e.altKey && DriveEditor.bearingBetween(a, q);
      if (bearing) note += ' · 축 위치 ' + round(100 * bearing.t) + '%';
    }
    if (tool === 'rod' && q.rod != null) note = Connections.label(q) + '에 연결축';
    Plate.note(e, note, false, q.rod != null && q);
  }
  function begin(p, e, hit) {
    const id = hit?.closest('[data-part]')?.dataset.part ?? nearest(p, e);
    const o = id && A.get(level, id);
    if (tool) {
      if (tool === 'copy') return { action: 'copy' };
      if (tool === 'reroute') return { action: 'reroute' };
      if (tool === 'joint' || tool === 'unhook') return { action: 'rehang' };
      if (tool === 'motor') return { action: 'motor', peg: pending ?? level.pins.find((q) => q.id === id) };
      if (tool === 'ball' || tool === 'pin' || tool === 'pair' || tool === 'pulley' || tool === 'gear')
        return { action: 'place', id };
      const first = anchor(p, e);
      const via = [...route];
      if (first.kind === 'wheel' && !via.some((w) => w.id === first.id)) via.push(first);
      return { action: 'link', via, first, start: pending ?? (first.kind !== 'wheel' ? first : null), last: p };
    }
    if (!o) return null;
    if (linkTool(o.kind)) return { action: 'knot', id, key: hit?.closest('[data-knot]')?.dataset.knot };
    if (hit?.closest('[data-handle="launch"]')) {
      const gain = launchLength(o.v) / Math.max(0.25, delta(p, o));
      return { action: 'velocity', id, gain };
    }
    if (hit?.closest('[data-rod-axis]')) return { action: 'axis', id };
    return { action: 'move', id };
  }
  function change(g, p, e, commitNow) {
    guides = [];
    const { action, id, start, via, first, key } = g.part;
    const k = tool, keep = repeat || e.shiftKey;
    const again = () => {
      if (keep && !tool) {
        arm(k);
        repeat = !e.shiftKey;
        panel();
      }
    };
    if (action === 'copy') return placeCopy(p, e, commitNow);
    if (action === 'reroute') return reroute(wheelAt(p, e), e, commitNow);
    if (action === 'rehang') return rehang(p, e, commitNow);
    if (action === 'motor') {
      const { peg } = g.part;
      if (peg && !g.moved && !pending) {
        if (commitNow) fromPeg(peg, 'motor');
        return;
      }
      const end = g.moved || pending ? snap(p, false, e.altKey) : null;
      const land = end && DriveEditor.near(end, e) && !peg && !DriveEditor.near(g.origin, e);
      DriveEditor.draw(land ? end : peg ?? g.origin, land ? null : end, toolList.motors.defaults, commitNow, e);
      return;
    }
    if (action === 'place') {
      if (commitNow) {
        const position = e.altKey ? snap(p, k === 'ball', true) : p;
        const end = g.moved ? nearest(p, e) : id;
        if (k === 'pulley' && !transfer && id !== end && isBall(A.node(level, id)) && isBall(A.node(level, end))) {
          if (join(A.node(level, id), A.node(level, end))) again();
        } else if (place(k, position, end, e.altKey, e)) again();
      } else guide(p, e);
      return;
    }
    if (action === 'knot') {
      const j = A.get(level, id);
      if (!g.moved) {
        if (commitNow) {
          // The rethread handle covers the socket. Tapping selects the
          // actual part under it, while dragging still moves just the knot.
          if (key) {
            const owner = Rigging.owner(j[key]);
            return typeof owner === 'number' ? Editor.select([owner]) : choose(owner);
          }
          choose(id);
          Editor.notice('가운데를 끌어 함께 이동 · 빨간 끝을 끌어 다시 연결');
        }
        return;
      }
      if (!key) {
        const step = !e.altKey && $('#grid').getAttribute('aria-pressed') === 'true' ? 2 : 100;
        const shift = (value) => Math.round(value * step) / step;
        moveAssembly(id, shift(p.x - g.origin.x), shift(p.y - g.origin.y), e, commitNow);
        return;
      }
      const other = Rigging.point(level, run.world, j[key === 'a' ? 'b' : 'a']);
      const to = anchor(p, e, j.kind);
      if (to.kind === 'wheel') return reroute(to, e, commitNow, key);
      if (!commitNow) {
        Plate.drawMatter();
        const wheels = Rigging.via(level, run.world, j);
        Plate.buildGuide(j.kind, to, other, key === 'a' ? wheels.reverse() : wheels);
        Plate.note(e, Connections.label(to));
      } else alter((o, l) => { o[key] = Rigging.ref(addEnd(l, to)); });
      return;
    }
    if (action === 'link') {
      const end = anchor(p, e, k, start);
      if (k === 'rope' && g.moved) {
        // Also catch a wheel crossed between two sparse pointer events.
        const a = g.part.last, dx = p.x - a.x, dy = p.y - a.y;
        const hits = [];
        for (const w of Rigging.wheels(level, run.world)) {
          if (via.some((q) => q.id === w.id)) continue;
          const t = clamp(((w.x - a.x) * dx + (w.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
          if (delta(w, A.between(a, p, t)) <= w.r) hits.push({ w, t });
        }
        for (const { w } of hits.sort((a, b) => a.t - b.t)) via.push(w);
        g.part.last = p;
      }
      if (!commitNow) {
        guide(p, e, start, via);
        return;
      }
      if (end.kind === 'wheel' && !via.some((w) => w.id === end.id)) via.push(end);
      if ((!g.moved && !pending) || !start || end.kind === 'wheel') {
        if (!g.moved && first.kind === 'wheel' && route.some((w) => w.id === first.id))
          via.splice(via.findIndex((w) => w.id === first.id), 1);
        route = via;
        pending = start ?? (end.kind === 'wheel' ? null : end);
        prefer = null;
        panel();
        Plate.drawMatter();
        return;
      }
      const to = newWeight(k, end) ? snap(p, true, e.altKey, null, start) : end;
      if (join(start, to, via, e)) {
        const next = keep && k === 'strut' && A.node(level, get()?.b);
        again();
        if (next) {
          pending = { ...next };
          panel();
          Plate.drawMatter();
        }
      }
      else {
        route = via;
        pending = start;
        panel();
        Plate.drawMatter();
      }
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
      o.axis = DriveEditor.ratio(...A.ends(next, o), p, e);
      caption = round(o.axis * 100) + '%';
    } else {
      const dx = p.x - g.origin.x,
        dy = p.y - g.origin.y;
      if (o.kind === 'gear') {
        Object.assign(o, gearPosition(o, { x: o.x + dx, y: o.y + dy }, e.altKey));
        Hinges.positionLoads(next, run.world);
        const mate = Gears.pairs(next).find((pair) => pair.includes(o))?.find((g) => g !== o);
        caption = mate ? Connections.name(mate.id) + '에 맞물리기' : Connections.name(o.id);
      } else if (o.kind === 'wheel') {
        const w = Rigging.center(level, run.world, A.get(level, id));
        mount(next, o, { x: w.x + dx, y: w.y + dy }, e.altKey, e);
        caption = !o.hub ? '고정 도르래' : o.hub.rod != null ? Connections.label(o.hub) : '공 ' + o.hub + '에 달기';
      } else if (!o.kind) {
        const to = { x: o.x + dx, y: o.y + dy };
        if (isBall(o)) caption = positionBall(o, to, e, e.altKey, next);
        else {
          // A peg that already holds a thread must keep its identity and load.
          const hit = !e.altKey && !A.attached(level, id).length && DriveEditor.near(to, e);
          if (hit) {
            if (commitNow) return DriveEditor.attach(hit.id, hit.t, o);
            Object.assign(o, hit.pin);
            caption = '회전축 달기 · ' + round(hit.t * 100) + '%';
            Plate.buildGuide('pin', hit.pin);
          } else {
            Plate.guide();
            Object.assign(o, snap(to, false, e.altKey, o.id));
          }
        }
        caption ||= 'x ' + decimal(o.x) + ' m　y ' + decimal(height(next, o)) + ' m';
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
    Plate.alignment(guides);
    Plate.note(e, issue || caption, !!issue, !o.kind && !isBall(o) && o);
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
    const valid = b && !b.fixed && !b.mount && b.guide == null && !b.driveForce?.force &&
      !(b.charge && l.induction) && !A.attached(l, b.id).length && r >= Orbit.earth + Physics.radius;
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
    $('#fieldBounds').hidden = fields.fieldScope.value !== 'box';
    $('#slopeField').hidden = type !== 'slope';
    $('#heightField').hidden = type === 'plan' || type === 'floor';
    $('#heightName').textContent = type === 'slope' ? '빗면 높이' : '탁자 높이';
    $('#floorField').hidden = type === 'plan';
    $('#modelField').hidden = type === 'plan' || level.moon;
    $('#bodyYName').textContent = type === 'plan' ? '세로 위치' : '중심 높이';
    for (const item of form.querySelectorAll('input, select')) item.disabled = !!item.closest('[hidden]:not(dialog)');
    if (A.node(level, changing)?.mount) for (const key of ['v', 'angle', 'x', 'y']) fields[key].disabled = true;
    launchGuide();
  }
  function writeForm(l) {
    const b = A.node(l, changing);
    $('#particleSection').hidden = !b;
    $('#driveLabel').hidden = !b || !A.attached(l, b.id).some((link) => link.kind === 'rod');
    $('#massLegend').textContent = b ? '공 ' + b.id + (b.mount ? ' · ' + Connections.label(b.mount) : '') : '';
    const drive = b?.driveForce;
    $('#bodyForces').open = !!(drive?.force || b?.charge);
    fields.drivePower.value = drive?.force ?? 0;
    fields.driveHz.value = drive?.hz ?? 0;
    fields.driveAngle.value = drive?.angle ?? 0;
    fields.drivePhase.value = drive?.phase ?? 0;
    fields.charge.value = b?.charge ?? 0;
    fields.induction.value = l.induction ?? 0;
    const area = l.fieldBox;
    fields.fieldScope.value = area ? 'box' : 'all';
    fields.fieldX.value = area?.x ?? round((b?.x ?? 0) - 3);
    fields.fieldY.value = area ? height(l, area) : b ? round(height(l, b) - 1.5) : 0;
    fields.fieldWidth.value = area?.width ?? 6;
    fields.fieldHeight.value = area?.height ?? 3;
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
      l.induction = val('induction');
      l.fieldBox = fields.fieldScope.value === 'box' ? {
        x: val('fieldX'), y: groundY(l, val('fieldY')), width: val('fieldWidth'), height: val('fieldHeight'),
      } : null;
      if (val('charge')) b.charge = val('charge');
      else delete b.charge;
      if (val('drivePower')) b.driveForce = {
        force: val('drivePower'), hz: val('driveHz'), angle: val('driveAngle'), phase: val('drivePhase'),
      };
      else delete b.driveForce;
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
        if (l.plan || p.mount) continue;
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
    HistoryPlot.clear();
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
          $('#shelf').close();
          loadPaper(A.fromQuestion(q));
        };
        list.append(button);
      }
    }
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
  $('#intoLab').onclick = () => {
    const no = level.no, draft = { run, answer: mine };
    copyExam();
    Workspace.returnLink(no + '번으로 돌아가기', () => Atlas.pick(no, draft));
  };
  $('#plainLab').onclick = () => {
    $('#shelf').close();
    loadPaper(blankLevel());
  };
  $('#emptyPaper').onclick = () => $('#plainLab').click();
  $('#originalLab').onclick = () => {
    $('#shelf').close();
    loadPaper(A.terrestrial());
  };
  $('#practice').onclick = () => open();
  $('#labParams').onclick = settings;
  $('#resetLab').onclick = () => {
    const l = A.terrestrial();
    if (changing) l.balls[0].id = changing;
    writeForm(l);
  };
  $('#labPlay').onclick = submit;
  function watch(id, manual = false, center = manual) {
    if (manual && !A.node(level, id)) {
      probe = id;
      $('#watchBall').value = id;
      manualWatch = true;
      drawFrame(false);
      return;
    }
    if ((!manual && manualWatch) || (watched === id && !manual)) return;
    probe = null;
    watched = id;
    $('#watchBall').value = id;
    if (manual) {
      manualWatch = true;
      if (center) PaperView.follow();
      drawFrame(false);
    }
  }
  $('#watchBall').onchange = (e) => watch(e.target.value, true);
  fields.fieldScope.onchange = terrainFields;
  fields.terrain.onchange = () => {
    const plan = fields.terrain.value === 'plan';
    // The side view labels y relative to the ground. Keep the field and
    // the ball in the same world coordinates when switching views.
    if (plan !== $('#floorField').hidden) {
      const offset = plan ? -Physics.radius : Physics.radius;
      for (const input of [fields.y, fields.fieldY])
        if (input.value) input.value = Number((input.valueAsNumber + offset).toFixed(6));
    }
    terrainFields();
  };
  form.oninput = launchGuide;
  form.onsubmit = apply;
  const buildTool = (kind) =>
    `<button type="button" data-build="${kind}" title="${hints[kind]}" aria-pressed="false"><svg viewBox="0 -2 48 34" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">${glyph[kind] ?? ''}</svg><span>${names[kind]}</span></button>`;
  tools.innerHTML = ['ball', 'rod', 'pin', 'motor', 'pulley', 'rope'].map(buildTool).join('');
  $('#linkTools').innerHTML = ['strut', 'spring', 'damper', 'gear'].map(buildTool).join('');
  const builders = document.querySelectorAll('[data-build]');
  for (const key of ['rod', 'pin', 'motor'])
    tools.querySelector('[data-build=' + key + '] svg').outerHTML = toolArt[key];
  for (const b of builders) {
    const k = b.dataset.build;
    const drawer = b.closest('#tray');
    b.onclick = (e) => { if (e.detail === 0) { Workspace.hideTools(); arm(k); } };
    let origin;
    function cancelDrop() {
      if (origin.activated && tool === k) Editor.select([]);
      drawer?.classList.remove('lifting');
      origin = null;
      Plate.clearGuide();
    }
    b.onpointerdown = (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      e.preventDefault();
      origin = { x: e.clientX, y: e.clientY, pointer: e.pointerId };
      b.setPointerCapture(e.pointerId);
    };
    b.onpointermove = (e) => {
      if (origin?.pointer !== e.pointerId) return;
      if (!origin.dragged) {
        if (delta(origin, { x: e.clientX, y: e.clientY }) < 6) return;
        origin.dragged = true;
        drawer?.classList.add('lifting');
        origin.activated = tool !== k;
        if (origin.activated) arm(k);
      }
      const p = Plate.pos(e);
      if (k === 'rod') DriveEditor.dropBar(p, e, false, snap(p, false, e.altKey));
      else guide(p, e);
    };
    b.onpointerup = (e) => {
      if (origin?.pointer !== e.pointerId) return;
      const onPaper = document.elementFromPoint(e.clientX, e.clientY)?.closest('#plate');
      Workspace.hideTools();
      if (!origin.dragged && delta(origin, { x: e.clientX, y: e.clientY }) < 6) arm(k);
      else if (!onPaper) return cancelDrop();
      else {
        if (tool !== k) arm(k);
        const p = Plate.pos(e);
        const part = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-part]')?.dataset.part;
        if (k === 'ball' || k === 'pin' || k === 'pulley' || k === 'gear') place(k, p, part ?? nearest(p, e), e.altKey, e);
        else if (k === 'rod') DriveEditor.dropBar(p, e, true, snap(p, false, e.altKey));
        else if (k === 'motor') {
          const peg = level.pins.find((q) => q.id === (part ?? nearest(p, e)));
          if (peg) fromPeg(peg, 'motor');
          else DriveEditor.draw(p, null, toolList.motors.defaults, true, e);
        } else {
          const a = anchor(p, e);
          if (a.kind === 'wheel') route = [a];
          else pending = a;
          panel();
          Plate.drawMatter();
        }
      }
      origin = null;
      Plate.clearGuide();
    };
    b.onlostpointercapture = b.onpointercancel = (e) => {
      if (origin?.pointer === e.pointerId) cancelDrop();
    };
  }
  return {
    open,
    park,
    copyExam,
    templates,
    readout,
    replot,
    clear,
    choose,
    arm,
    support,
    tieFrom,
    commit,
    rewind,
    begin,
    change,
    guide,
    place,
    placeSpan,
    remove,
    duplicate,
    copyGroup,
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
    get route() { return route; },
    get start() { return pending; },
    get prefer() { return prefer; },
    get first() {
      return pending?.id;
    },
    get watched() {
      return run.sim ? watched : level.observe;
    },
    get probe() { return probe; },
    get observed() { return manualWatch ? probe ?? watched : probe; },
  };
})();
