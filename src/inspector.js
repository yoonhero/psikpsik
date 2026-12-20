const toolList = {
  fans: {
    name: '선풍기',
    art: 'fan',
    tip: '끌어서 풍향과 세기 조절',
    help: '방향과 풍속을 끌어서 정합니다. 판이 바람을 막습니다.',
    field: 'power',
    label: '풍속',
    min: 0,
    max: 32,
    step: 0.5,
    unit: 'm/s',
    defaults: { angle: 0, power: 14, width: 1.4 },
  },
  springs: {
    name: '용수철',
    art: 'spring',
    tip: '밑판에서 끝판까지 드래그',
    help: '고정할 곳에서 끝판까지 끕니다.',
    field: 'k',
    label: '탄성 계수',
    min: 20,
    max: 600,
    step: 5,
    unit: 'N/m',
    defaults: { angle: 90, length: 2, k: 240 },
  },
  lines: {
    name: '고무판',
    art: 'pad',
    tip: '고정할 두 끝을 이어 그리기',
    help: '두 점을 이어 고정된 판을 그립니다. ◇를 끌면 휩니다.',
    field: 'e',
    label: '반발 계수',
    min: 0,
    max: 1,
    step: 0.01,
    defaults: Objects.lineDefaults,
  },
  rods: {
    name: '막대',
    art: 'rod',
    tip: '막대를 끌어 놓거나 두 끝을 이어 그리기',
    help: '끌어 놓으면 4 m 막대가 생깁니다. 직접 그리면 원하는 길이로 만들 수 있습니다.',
    field: 'mass',
    label: '질량',
    min: 0.2, max: 10, step: 0.1, unit: 'kg',
  },
  axis: {
    name: '회전축',
    art: 'pin',
    tip: '막대에서 고정할 지점에 놓기',
    help: '막대의 한 점을 고정합니다. 축은 밀어서 옮기고, 막대를 끌어 각도를 바꿉니다.',
  },
  motors: {
    name: '모터',
    art: 'motor',
    tip: '회전축에 놓아 모터로 돌리기',
    help: '회전축에 모터를 달면 막대가 돌아갑니다. 목표 속도가 음수면 시계 방향입니다.',
    field: 'spin',
    label: '목표 속도',
    min: -720,
    max: 720,
    step: 5,
    unit: '°/s',
    defaults: { spin: 120, torque: 24 },
  },
  magnets: {
    name: '자석',
    art: 'magnet',
    tip: '당기거나 밀려면 극을 바꾸세요',
    help: '길게 끌수록 강해집니다. 거리가 멀수록 힘이 약해집니다.',
    field: 'force',
    label: '1 m에서',
    min: 1,
    max: 90,
    step: 1,
    unit: 'N',
    defaults: { force: 36 },
  },
  paint: {
    name: '사포',
    art: 'rough',
    tip: '면을 따라 긋거나 판을 누르세요',
    help: '빗면이나 바닥에 긋고, 원운동은 궤도에 칠합니다.',
    field: 'strength',
    label: '마찰 계수',
    min: 0,
    max: 1.5,
    step: 0.01,
    defaults: { strength: 0.35 },
  },
  sand: {
    name: '모래',
    art: 'sand',
    tip: '모래를 칠하고 중력과 바람으로 움직이기',
    help: '재생하면 알갱이가 떨어집니다. 고정하면 공을 감속시킵니다.',
    field: 'strength',
    label: '밀도',
    min: 1,
    max: 100,
    step: 1,
    unit: '%',
    defaults: { strength: 0.55, size: 0.96, fixed: false },
  },
  kick: {
    name: '튕기기',
    art: 'hand',
    tip: '어디서든 그은 방향으로 공을 튕깁니다. 길게 그을수록 세집니다.',
    help: '화살표 끝은 방향과 세기, ◆는 시점입니다.',
    defaults: {},
  },
  erase: {
    name: '지우개',
    art: 'erase',
    tip: '지울 부분을 문지르세요. 장치는 한 번에 지워집니다.',
    help: '선을 문지르거나 장치를 누릅니다.',
  },
};
const coatings = {
  ...toolList.lines,
  name: '지면 고무',
  tip: '지면 위를 드래그',
  field: 'strength',
  defaults: { strength: 0.8 },
};
const frictionPatch = {
  ...toolList.paint,
  tip: '지나는 곳을 칠하면 마찰이 생깁니다.',
  defaults: { strength: 0.35, size: 0.7 },
};
const config = (key) =>
  key === 'patches'
    ? frictionPatch
    : key === 'pads'
      ? coatings
      : Objects.stripKey(key)
        ? toolList.paint
        : toolList[key];
const controlsFor = (key, o) => (key === 'lines' && o?.kind === 'rod' ? toolList.rods : config(key));
const Inspector = (() => {
  const tray = $('#tray'),
    power = $('#power'),
    amount = $('#powerValue');
  const types = Object.values(toolList);
  for (const t of types) {
    const button = document.createElement('button');
    button.dataset.tool = t.art;
    button.title = t.tip;
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = toolArt[t.art] + '<span>' + t.name + '</span>';
    if (['spring', 'magnet', 'rough', 'sand', 'erase'].includes(t.art)) $('#materials').append(button);
    else if (t.art === 'hand') $('#trayMore').before(button);
    else $('#materials').before(button);
  }
  $('#helpTools').innerHTML = types
    .map((t) => `<div>${toolArt[t.art]}<span><b>${t.name}</b>${t.help}</span></div>`)
    .join('');
  const detail = $('#detail'),
    details = $('#details');
  const strength = $('#strength'), control = $('#deviceControl');
  let detailID, detailOnly = false;
  // The compact row disappears on a phone while the detail sheet is
  // open. Keep the same input, units and undo behavior in both views.
  function placeControl() {
    if (detailOnly || (!details.hidden && level.free && !strength.hidden)) {
      if (strength.parentElement !== control) control.append(strength);
    } else if (strength.parentElement === control) $('#hint').after(strength);
  }
  function syncInput(el, value) {
    if (document.activeElement !== el && el.value !== String(value)) el.value = value;
  }
  function range(el, v, min, max, step) {
    if (+el.min !== min || +el.max !== max || +el.step !== step) Object.assign(el, { min, max, step });
    if (+el.value !== v) el.value = v;
    el.style.setProperty('--fill', (100 * (v - min)) / (max - min) + '%');
  }
  function history() {
    $('#undo').disabled = !Lab.hasPoints && !run.undo.length;
    $('#redo').disabled = !Lab.redoPoint && (Lab.hasPoints || !run.redo.length);
  }
  function fields(key, o, placed) {
    const rows = [];
    const add = (name, label, value, min, max, step, unit) =>
      rows.push({ name, label, value: round(value), min, max, step, unit });
    if (key === 'lines' && placed) {
      const [a, b] = Objects.ends(o);
      add('length', '양 끝 거리', delta(a, b), o.kind === 'rod' ? 0.5 : 0.14, 45, 0.01, 'm');
      add('angle', '각도', degree(b.x - a.x, b.y - a.y), 0, 360, 1, '°');
      if (o.kind !== 'rod') add('bend', '굽힘', o.bend || 0, -180, 180, 1, '°');
    }
    if (key === 'motors') {
      add('torque', '최대 토크', o.torque, 0.1, 240, 0.1, 'N·m');
      if (placed && typeof o.target === 'number') {
        const rod = run.world.lines.find((l) => l.id === o.target);
        add('pivot', '축 위치', rod.pivot * 100, 0, 100, 1, '%');
      }
    }
    if (key === 'lines' && o.kind === 'rod') {
      if (o.pivot != null) add('pivot', '축 위치', o.pivot * 100, 0, 100, 1, '%');
      if (o.parent != null) add('seat', Connections.name(o.parent) + '에 연결', o.seat * 100, 0, 100, 1, '%');
      add('e', '반발', o.e, 0, 1, 0.01, '');
    }
    if (Objects.solid(key)) add('mu', '마찰', o.mu ?? 0, 0, 1.5, 0.01, '');
    if (key === 'fans' || key === 'springs') add('angle', '각도', o.angle, 0, 360, 1, '°');
    if (key === 'fans') {
      add('width', '송풍구 폭', o.width, 0.5, 4, 0.1, 'm');
    }
    if (key === 'springs') add('length', '길이', o.length, 0.7, 6, 0.01, 'm');
    if (Objects.brush(key)) add('size', '굵기', o.size, 0.2, 3, 0.1, 'm');
    if (Objects.stripKey(key) && placed) {
      const [lo, hi] = Objects.stripBounds(key);
      const limit = Orbit.system(level, Physics.radius) ? Orbit.maxCoordinate : 1e6;
      add('from', '시작', o.a / 10, Math.max(-limit, lo / 10), Math.min(limit, hi / 10 - 0.1), 0.1, 'm');
      add('length', '길이', (o.b - o.a) / 10, 0.1, Math.min(500, (hi - lo) / 10), 0.1, 'm');
    }
    if (placed && o.parent == null && ['fans', 'magnets', 'springs', 'lines'].includes(key)) {
      const a = key === 'lines' ? { x: o.x1, y: o.y1 } : o;
      const globe = Orbit.system(level, Physics.radius);
      const limit = globe ? Orbit.maxCoordinate : 1e6;
      add('x', '가로', a.x, -limit, limit, 0.01, 'm');
      add(
        'y',
        level.plan || run.sim?.sky ? '세로' : '높이',
        a.y + (level.plan ? 0 : Physics.radius),
        level.plan || run.sim?.sky || globe ? -limit : 0,
        limit,
        0.01,
        'm',
      );
    }
    return rows;
  }
  function extraList(key, placed, count, o) {
    const extra = [];
    if (placed && (Objects.keys.includes(key) || count > 1)) extra.push(['copy', '복제', 'copy']);
    if (key === 'motors') {
      if (!placed) extra.push(['reverse', '방향 반전', 'mirror']);
      if (placed && (typeof o.target === 'number' || (level.free && !run.sim)))
        extra.push(['shaft', Gears.get(level, o.target) ? '기어 선택' : '막대 선택', 'edit']);
    }
    if (key === 'lines' && o?.kind === 'rod' && count === 1) {
      if (level.free && !run.sim) extra.push(['keepLength', o.keepLength ? '길이 고정 풀기' : '길이 고정', 'edit']);
      if (level.free && !run.sim && run.world.lines.some((b) => b.kind === 'rod' && b.id !== o.id))
        extra.push(['joinBar', '다른 막대에 연결', 'edit']);
      if (o.parent == null) extra.push(['toBoard', '고무판으로 바꾸기', 'edit']);
      if (level.free && !run.sim && Rigging.cluster(level, run.world, o.id).size > 1)
        extra.push(['copyGroup', '장치째 복제', 'copy']);
      extra.push(['again', '새 막대 그리기', 'plus']);
      extra.push(['flip', '좌우 반전', 'mirror']);
      return extra;
    }
    if (key === 'lines' && placed && o?.kind !== 'rod' && count === 1) {
      extra.push(['chain', '이어 그리기', 'draw']);
      if (!o.bend) extra.push(['toRod', '막대로 바꾸기', 'edit']);
    }
    if (key === 'lines' && count <= 1 && level.n === 2 && !level.plan)
      extra.push(['coat', '지면에 칠하기', 'edit']);
    if (key === 'pads') extra.push(['line', '판 그리기', 'edit']);
    if (placed && count === 1 && Objects.keys.includes(key))
      extra.push(['again', '같은 도구 쓰기', 'plus']);
    if (placed && (Objects.keys.includes(key) || count > 1)) extra.push(['flip', '좌우 반전', 'mirror']);
    return extra;
  }
  function update({ key, o, placed, count, tip, stamping }) {
    const group = count > 1;
    const cfg = controlsFor(key, o);
    const id = [level.free, key, o?.id, o?.target, count, cfg?.field, o?.pivot != null, o?.parent, o?.keepLength, !!run.sim].join(':');
    if (id !== detailID) {
      close();
      detailID = id;
    }
    history();
    for (const button of tray.querySelectorAll('[data-tool]')) {
      if (button.dataset.tool === 'spring') {
        button.querySelector('span').textContent = level.free ? '발사대' : '용수철';
        button.title = '바닥이 고정된 용수철 발사대';
      }
      button.setAttribute('aria-pressed', !!cfg && button.dataset.tool === cfg.art);
    }
    $('#inspector').hidden = !key && !group && !stamping;
    if ($('#inspector').hidden) return;
    // A rod stays the same object with or without a bearing. Keep
    // material changes in Adjust and attachment actions on the paper.
    const line = key === 'lines' && !group && !stamping;
    const rod = line && o.kind === 'rod';
    detailOnly = placed && line && (rod || (level.free && !run.sim));
    const name = key === 'motors' && placed ? '모터' : cfg?.name;
    $('#selectionName').textContent = stamping
      ? '복제'
      : group
        ? count + '개 선택'
        : key === 'groundGrip'
          ? '지면 사포'
          : key === 'wallGrip'
            ? '벽 사포'
            : name;
    $('#hint').textContent = tip || (placed || group ? '' : cfg.tip);
    const adjustable = !!cfg?.field && !group && !stamping;
    strength.hidden = !adjustable;
    placeControl();
    if (adjustable) {
      const v =
        key === 'sand' ? Math.round(o.strength * 100) : key === 'motors' ? o.spin : Math.abs(o[cfg.field]);
      $('#powerName').textContent = cfg.label;
      amount.setAttribute('aria-label', cfg.label + ' 입력');
      range(power, v, cfg.min, cfg.max, cfg.step);
      // Keep the slider coarse while allowing a typed value between
      // stops. Sand coverage is expressed in whole percentage points.
      power.setAttribute('aria-valuetext', cfg.unit ? v + ' ' + cfg.unit : v);
      Object.assign(amount, { min: cfg.min, max: cfg.max, step: key === 'sand' ? 1 : 0.01 });
      syncInput(amount, cfg.step === 0.01 ? v.toFixed(2) : v);
      $('#powerUnit').textContent = cfg.unit || '';
    }
    const toggle = $('#toggle');
    const other =
      placed && level.n === 2 && (key === 'groundGrip' || key === 'pads')
        ? Objects.otherCoating(key, o, run.world)
        : null;
    let caption = '',
      title = '';
    if (key === 'kick') caption = '수치 입력';
    else if (key === 'sand' && o) {
      caption = o.fixed ? '고정 풀기' : '고정하기';
      title = o.fixed ? '움직이는 모래로 바꾸기' : '고정 저항층으로 바꾸기';
    } else if (other) caption = other.name + (other.id ? ' 선택' : ' 추가');
    else if (key === 'magnets') {
      caption = o.force > 0 ? '당김 ⇄' : '밀기 ⇄';
      title = o.force > 0 ? '밀어내기로 전환' : '끌어당기기로 전환';
    } else if (key === 'motors' && placed) caption = o.enabled ? '끄기' : '켜기';
    else if (key === 'fans' && placed) caption = o.power ? '끄기' : '켜기';
    else if (key === 'lines') {
      if (!placed && level.n === 2 && !level.plan && o.kind !== 'rod') caption = '지면 코팅';
      else if (placed && rod && o.pivot != null)
        caption = run.world.motors.some((m) => m.target === o.id) ? '모터 선택' : '모터 달기';
      else if (o?.bend) caption = '펴기';
    } else if (key === 'pads' && !placed) caption = '판 그리기';
    toggle.hidden = stamping || group || !caption;
    toggle.textContent = caption;
    toggle.title = title || caption;
    const axle = $('#lineAxis');
    axle.hidden = !placed || !rod;
    if (!axle.hidden) {
      const drive = run.world.motors.some((m) => m.target === o.id);
      axle.textContent = drive ? '축 떼기' : o.pivot == null ? '가운데 축' : '축 풀기';
      axle.title = drive ? '모터와 회전축 함께 떼기' : o.pivot == null ? '가운데에 회전축 달기' : '회전축 풀기';
      if (o.parent != null) axle.textContent = axle.title = '연결 풀기';
    }
    $('#lineTie').hidden = !placed || !line || !!o.bend || !level.free || !!run.sim;
    $('#motorOff').hidden = !placed || group || stamping || key !== 'motors';
    const reverse = $('#motorReverse');
    reverse.hidden = $('#motorOff').hidden;
    if (!reverse.hidden) {
      reverse.classList.toggle('clockwise', o.spin < 0);
      reverse.title = o.spin === 0 ? '목표 속도가 0입니다' : (o.spin < 0 ? '반시계' : '시계') + ' 방향으로 반전';
      reverse.disabled = o.spin === 0;
    }
    $('#remove').hidden = !placed || stamping || !$('#motorOff').hidden;
    const rows = group || stamping ? [] : fields(key, o, placed);
    const extras = stamping ? [] : extraList(key, placed, count, o);
    detail.hidden = !rows.length && !extras.length && !detailOnly;
    if (!details.hidden) {
      // Printed questions have their own built-in shafts, outside the lab's part list.
      const label = !level.free || !placed || group ? name :
        key === 'motors' ? '모터 ' + o.id + ' · ' + Connections.name(o.target) :
        line ? Connections.name(o.id) : o.id == null ? name : name + ' ' + o.id;
      $('#detailTitle').textContent = group ? '선택한 장치' : label;
      if (details.dataset.object !== id) {
        $('#fields').innerHTML = rows
          .map(
            (r) =>
              `<label>${r.label}<input type="number" data-field="${r.name}" min="${r.min}" max="${r.max}" step="${r.step}" aria-label="${r.label}" inputmode="decimal"><small>${r.unit}</small></label>`,
          )
          .join('');
        $('#extras').innerHTML = extras
          .map(([name, label]) => `<button data-action="${name}"><i></i>${label}</button>`)
          .join('');
        [...$('#extras').children].forEach((e, i) => icon(e.firstElementChild, extras[i][2]));
        details.dataset.object = id;
      }
      for (const row of rows) syncInput($('#fields [data-field="' + row.name + '"]'), row.value);
    }
  }
  function close() {
    details.hidden = true;
    placeControl();
    detail.setAttribute('aria-expanded', 'false');
    if ($('#partDetails')) {
      $('#partDetails').hidden = true;
      $('#partMore').setAttribute('aria-expanded', 'false');
    }
  }
  // Hold the drawing at its current size until the pointer is released.
  // A tap transfers the open editor, a drag returns to the compact row.
  function hold() {
    const region = $('#context');
    if (!level.free || run.sim || !region.querySelector('.adjustments:not([hidden])')) return;
    region.style.setProperty('--panel-height', region.getBoundingClientRect().height + 'px');
    region.classList.add('switching');
    return (tap) => {
      region.classList.remove('switching');
      region.style.removeProperty('--panel-height');
      if (!tap) return;
      if (!$('#partBar').hidden && $('#partMore')) $('#partMore').click();
      else if (!$('#inspector').hidden && !detail.hidden) detail.click();
    };
  }
  function disclose(button, panel) {
    const open = panel.hidden;
    Workspace.close();
    if (!open) return;
    const picked = $('#diagram [data-picked]')?.getBoundingClientRect();
    const rect = $('#diagram').getBoundingClientRect();
    panel.classList.toggle('left', !!picked && picked.x + picked.width / 2 > rect.x + rect.width * 0.54);
    panel.hidden = false;
    panel.scrollTop = 0;
    button.setAttribute('aria-expanded', 'true');
    if (panel === details) Editor.controls();
    if (button.matches(':focus-visible')) panel.querySelector('button').focus({ preventScroll: true });
  }
  detail.onclick = () => disclose(detail, details);
  $('#closeDetail').onclick = () => {
    close();
    detail.focus({ preventScroll: true });
  };
  $('#extras').onclick = (e) => {
    const action = e.target.closest('button')?.dataset.action;
    if (action) {
      close();
      Editor.command(action);
    }
  };
  $('#fields').onchange = (e) => {
    const el = e.target;
    if (!el.dataset.field) return;
    const value = +el.value;
    if (el.value !== '' && Number.isFinite(value))
      Editor.set(el.dataset.field, clamp(value, +el.min, +el.max));
    el.blur();
    Editor.controls();
  };
  for (const el of [amount, $('#fields')]) {
    el.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.target.blur();
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.target.value = '';
        e.target.blur();
        Editor.controls();
      }
    };
  }
  power.onpointerdown = () => Editor.beginInput();
  power.onkeydown = (e) => {
    if (!e.repeat && /^(Arrow|Home|End|Page)/.test(e.key)) Editor.beginInput();
  };
  power.oninput = () => Editor.power(+power.value);
  power.onpointerup = power.onpointercancel = power.onkeyup = power.onblur = () => Editor.endInput();
  amount.onchange = () => {
    if (amount.value !== '') {
      // Leaving the final frame for editing refreshes the inspector.
      // Read the user's number before that refresh restores the old spin.
      const value = clamp(+amount.value, +amount.min, +amount.max);
      Editor.beginInput();
      Editor.power(value);
      Editor.endInput();
    }
    amount.blur();
    Editor.controls();
  };
  $('#lineAxis').onclick = () => {
    const o = Editor.selected;
    if (o.pivot == null) DriveEditor.attach(o.id, 0.5);
    else Editor.command('lineMode', 'free');
  };
  $('#lineTie').onclick = () => Lab.tieFrom(Editor.selected);
  $('#motorReverse').onclick = () => Editor.command('reverse');
  $('#motorOff').onclick = () => DriveEditor.detach(Editor.selected);
  $('#toggle').onclick = () => Editor.command('toggle');
  $('#doneTool').onclick = () => Editor.deselect();
  $('#remove').onclick = () => Editor.command('remove');
  $('#undo').onclick = () => Editor.restore(true);
  $('#redo').onclick = () => Editor.restore(false);
  return { update, close, disclose, hold, history, range };
})();
