// Both drawing and numeric editing write the same material point and pulley
// references. Drafts stay outside the experiment until the single commit.
const Connections = (() => {
  const A = Assembly, R = Rigging;
  const sheet = $('#threadSheet'), form = $('#threadForm');
  const kinds = (selected) => Object.entries({ rope: '실', ...Couplings.names })
    .map(([value, label]) => `<option value="${value}"${selected === value ? ' selected' : ''}>${label}</option>`).join('');
  const wheelName = (w) => 'P' + w.id.slice(1);
  function name(id) {
    if (typeof id === 'number') {
      const rod = run.world.lines.find((o) => o.id === id);
      return (rod?.kind === 'rod' ? '막대 ' : '판 ') + id;
    }
    if (id.startsWith('g')) return (Gears.get(level, id)?.rack ? '구름바퀴 ' : '기어 ') + id.slice(1);
    if (id.startsWith('j')) {
      const j = A.get(level, id);
      if (j?.kind === 'rod') return '연결봉 ' + name(j.a) + '–' + name(j.b);
      return (Couplings.names[j?.kind] ?? '실') + ' ' + id.slice(1);
    }
    if (id.startsWith('p')) return 'O' + id.slice(1);
    return id;
  }
  function label(p) {
    if (p.gear) return name(p.gear) + '(' + round(p.t * 100) + '%, ' + round(p.angle) + '°)';
    if (p.kind === 'gear') return name(p.id);
    if (p.rod != null) return name(p.rod) + '(' + round(p.t * 100) + '%)';
    if (p.kind === 'wheel') return '도르래 ' + wheelName(p);
    if (p.id) return (p.m ? '공 ' : '고정점 ') + name(p.id);
    return '새 고정점';
  }
  function caption(j) {
    const end = (ref) => typeof ref === 'string' ? name(ref) : label(ref);
    return [end(j.a), ...(j.via ?? []).map(wheelName), end(j.b)].join(' → ');
  }
  let edit, route, options;
  function choice(key) {
    const option = options.find((o) => o.key === $('#tie' + key).value);
    if (!option) return;
    const t = $('#tieAt' + key).valueAsNumber / 100;
    if (option.gear) return { gear: option.gear, t, angle: $('#tieAngle' + key).valueAsNumber };
    return option.rod != null ? { rod: option.rod, t } : option.point;
  }
  function draft(fixed = $('#tieMode').value === 'fixed') {
    const next = structuredClone(level);
    const kind = $('#tieKind').value;
    const end = (p) => p.id || p.rod != null || p.gear ? p : A.pin(next, p.x, p.y);
    const a = choice('A'), b = choice('B');
    if (!a || !b) return { error: '먼저 공이나 막대, 고정점을 놓으세요.' };
    let j;
    if (edit) {
      j = A.get(next, edit);
      j.a = R.ref(end(a));
      j.b = R.ref(end(b));
      if (j.kind !== kind) Couplings.prepare(j, kind, Couplings.span(next, run.world, j));
      if (kind === 'rope') j.via = structuredClone(route);
      A.freeGuides(next);
    } else j = A.connect(next, kind, end(a), end(b), route, run.world);
    if (kind !== 'rope') return { next, j, error: A.issue(next, run.world) };
    const value = $('#tieSlack').valueAsNumber;
    j.slack = fixed ? 0 : value;
    if (fixed) j.fixedLength = value;
    else delete j.fixedLength;
    return { next, j, error: A.issue(next, run.world) };
  }
  function preview() {
    let hasBar = false, hasGear = false;
    for (const key of ['A', 'B']) {
      const p = choice(key), bar = p?.rod != null, gear = !!p?.gear;
      const f = $('#tieAt' + key), angle = $('#tieAngle' + key);
      f.disabled = f.parentElement.hidden = !bar && !gear;
      f.parentElement.querySelector('span').textContent = gear ? '반경' : '위치';
      angle.disabled = angle.parentElement.hidden = !gear;
      if (bar) hasBar = true;
      if (gear) hasGear = true;
    }
    $('#threadNote').hidden = !hasBar && !hasGear;
    $('#threadNote').textContent = (hasBar ? '막대의 시작점이 0%, 끝이 100%입니다. ' : '') +
      (hasGear ? '기어 중심은 0%, 가장자리는 100%입니다. 오른쪽에서 반시계로 각도를 잽니다.' : '');
    const kind = $('#tieKind').value, rope = kind === 'rope';
    $('#threadVia').hidden = !rope || !level.wheels.length;
    $('#tieSlack').parentElement.hidden = $('#tieSlack').disabled = !rope;
    // Blur can fire change between pointerdown and pointerup on the submit
    // button. Replacing its text node then cancels the click in WebKit.
    const submit = form.querySelector('.solid');
    const title = edit ? '변경 적용' : rope ? '실 묶기' : Couplings.names[kind] + ' 연결';
    if (submit.textContent !== title) submit.textContent = title;
    const { next, j, error } = draft();
    $('#threadError').textContent = error;
    submit.disabled = !!error;
    if (!rope) {
      $('#threadLength').textContent = error ? '' : '두 점 사이 ' + decimal(Couplings.span(next, run.world, j)) + ' m';
      $('#lengthNote').textContent = kind === 'spring' ?
        '두 끝을 밀고 당깁니다. 자연 길이와 탄성 계수는 연결한 뒤 조정할 수 있습니다.' :
        kind === 'damper' ? '늘거나 줄어드는 속도에 비례해 저항합니다.' :
          '길이가 일정하고 양끝에서 자유롭게 회전합니다.';
      return;
    }
    const fixed = $('#tieMode').value === 'fixed';
    const spec = !error && R.design(next, run.world, j);
    $('#threadLength').textContent = error ? '' : (fixed ? '여유 ' + decimal(spec.slack) : '전체 ' + decimal(spec.length)) + ' m';
    $('#lengthNote').textContent = fixed ? '장치를 옮겨도 실의 전체 길이를 유지합니다.' :
      '배치를 바꾸면 실 길이가 맞춰집니다. 여유가 0이면 팽팽합니다.';
  }
  function renderVia() {
    $('#threadVia').hidden = !level.wheels.length;
    const choices = $('#viaChoices'), order = $('#viaOrder');
    choices.replaceChildren();
    order.replaceChildren();
    for (const w of level.wheels) {
      const i = route.findIndex((q) => w.id === q.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wordButton';
      btn.textContent = wheelName(w) + '　r ' + decimal(w.r) + ' m';
      btn.setAttribute('aria-pressed', i >= 0);
      btn.onclick = () => {
        if (i >= 0) route.splice(i, 1);
        else route.push({ id: w.id });
        renderVia();
        preview();
      };
      choices.append(btn);
    }
    for (const [i, w] of route.entries()) {
      const label = document.createElement('label');
      const side = document.createElement('select');
      side.append(new Option('자동', '0'), new Option('시계 방향', '-1'), new Option('반시계 방향', '1'));
      side.value = w.side ?? 0;
      side.onchange = () => {
        if (+side.value) w.side = +side.value;
        else delete w.side;
      };
      label.append((i + 1) + '. ' + wheelName(w), side);
      order.append(label);
    }
  }
  function open(rope, first, wheels = []) {
    edit = rope?.id;
    $('#tieKind').innerHTML = kinds(rope?.kind || Lab.tool);
    route = rope ? structuredClone(rope.via ?? []) : wheels.map(({ id }) => ({ id }));
    options = [...level.balls, ...level.pins].map((p) => ({ key: p.id, title: label(p), point: p }));
    const bars = [...run.world.lines.filter((o) => !o.bend), ...level.links.filter((j) => j.kind === 'rod')];
    for (const o of bars) options.push({ key: String(o.id), title: name(o.id), rod: o.id });
    for (const g of level.gears) options.push({ key: g.id, title: name(g.id), gear: g.id });
    if (first && !first.id && first.rod == null && !first.gear)
      options.push({ key: 'new', title: '방금 찍은 고정점', point: first });
    const set = (key, end, fallback) => {
      const select = $('#tie' + key);
      select.replaceChildren(...options.map((o) => new Option(o.title, o.key)));
      const wanted = end?.gear ?? end?.rod ?? end?.id ?? end;
      select.value = wanted != null && typeof wanted !== 'object' ? String(wanted)
        : end ? 'new' : fallback ?? '';
      $('#tieAt' + key).value = +((end?.t ?? (key === 'A' ? 0 : 1)) * 100).toPrecision(12);
      $('#tieAngle' + key).value = end?.gear ? end.angle : 0;
    };
    set('A', rope?.a ?? first ?? Lab.prefer, options[0]?.key);
    set('B', rope?.b, options.find((o) => o.key !== $('#tieA').value)?.key ?? options[0]?.key);
    $('#tieMode').value = rope?.fixedLength != null ? 'fixed' : 'slack';
    $('#tieSlack').value = rope?.fixedLength ?? rope?.slack ?? 0;
    sheet.querySelector('h2').textContent = edit ? name(edit) + ' 연결 편집' : '두 점 연결';
    renderVia();
    preview();
    sheet.showModal();
  }
  form.oninput = form.onchange = preview;
  $('#tieMode').onchange = () => {
    const fixed = $('#tieMode').value === 'fixed';
    const { next, j } = draft(!fixed);
    const previous = j && R.design(next, run.world, j);
    const value = fixed ? previous?.length : previous?.slack;
    // Keep a taut path taut when switching modes, even for irrational arc lengths.
    if (Number.isFinite(value)) $('#tieSlack').value = +value.toPrecision(14);
  };
  $('#threadCancel').onclick = () => sheet.close();
  form.onsubmit = (e) => {
    e.preventDefault();
    const { next, j, error } = draft();
    const issue = error || Physics.layoutError(next, run.world);
    if (issue) {
      $('#threadError').textContent = issue;
      return;
    }
    sheet.close();
    if (edit) Inspector.close();
    Lab.commit(next, j.id);
  };
  return { open, label, name, caption, kinds };
})();
