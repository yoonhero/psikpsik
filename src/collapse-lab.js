// This worksheet reads a snapshot of the lab. Its relativistic clocks never
// advance the contact solver, change a saved layout or start the ink cartoon.
const CollapseLab = (() => {
  const C = Collapse, dlg = $('#collapseDialog');
  const seek = $('#collapseSeek'), play = $('#collapsePlay');
  const mass = $('#collapseMass'), radius = $('#collapseRadius'), seed = $('#collapseSeed');
  const objects = $('#collapseObject'), modes = $('#collapseModes'), pressure = $('#collapsePressure');
  const system = [
    { name: '지구', mass: Orbit.earthMu / C.G, radius: Orbit.earth },
    { name: '달', mass: Orbit.moonMu / C.G, radius: Orbit.lunar },
    { name: '태양', mass: C.solarMass, radius: 695_700_000 },
    { name: '중성자별 예시', mass: 1.4 * C.solarMass, radius: 12000 },
  ];
  const presets = {
    dust: [3, 40], light: [1, 20], growth: [1, 50, 3], compare: [1, Physics.radius],
  };
  const introductions = {
    dust: '압력이 없는 균일한 별이 정지 상태에서 수축합니다. M☉는 태양 질량입니다.',
    support: '압력이 중력을 지탱할 수 있는지 계산합니다. 압력을 없애면 같은 크기에서 수축을 시작합니다.',
    copied: '같은 질량과 크기의 균일한 구를 가정합니다. 압력을 바꿔도 도판의 물체는 그대로입니다.',
    light: '모든 방향에서 모이는 빛을 얇은 구형 껍질로 가정합니다. E/c²는 빛의 에너지를 질량으로 환산한 값입니다.',
    growth: '기존 블랙홀이 빛을 흡수합니다. 기존 질량에 빛의 에너지를 질량으로 환산한 E/c²를 더합니다.',
    compare: '물체의 크기와 그 질량에 해당하는 슈바르츠실트 반지름을 비교합니다.',
  };
  let mode, samples, model, position, raf = 0, draft, copied, comparison, customInputs;
  const superscript = (s) => [...String(Number(s))].map((d) => d === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join('');
  function number(v, digits = 5) {
    if (!v) return '0';
    if (Math.abs(v) >= 1e6 || Math.abs(v) < 0.001) {
      const [n, e] = v.toExponential(digits - 1).split('e');
      return Number(n) + ' × 10' + superscript(e);
    }
    return v.toLocaleString('ko-KR', { maximumSignificantDigits: digits });
  }
  function length(m) {
    if (m >= 1000) return number(m / 1000) + ' km';
    if (m >= 0.1 || m < 1e-6) return number(m) + ' m';
    if (m >= 1e-3) return number(m * 1000) + ' mm';
    return number(m * 1e6) + ' μm';
  }
  function seconds(t) {
    if (t < 1e-9 || t >= 1) return number(t) + ' s';
    if (t >= 1e-3) return number(t * 1000) + ' ms';
    if (t >= 1e-6) return number(t * 1e6) + ' μs';
    return number(t * 1e9) + ' ns';
  }
  function fraction(x) {
    const s = number(x);
    return s === '1' && x !== 1 ? (x < 1 ? '1 미만' : '1 초과') : s;
  }
  function nameOf(o) {
    if (o.kind === 'ball') return '공 ' + o.id;
    if (o.kind === 'pair') return '두 공 ' + o.id;
    if (o.kind === 'rod') return '막대 ' + o.id;
    if (o.kind === 'sand') return '모래 ' + o.count + '개';
    return o.name;
  }
  function metrics(rows, phase, note) {
    const heading = $('#collapsePhase');
    if (heading.textContent !== phase) heading.textContent = phase;
    $('#collapseMetrics').innerHTML = rows.map(([key, value]) =>
      '<div><dt>' + key + '</dt><dd>' + value + '</dd></div>').join('');
    $('#collapseNote').textContent = note;
  }

  // Schematic cross sections in areal radius, never an image of the
  // apparent shadow. Hide subpixel rings instead of inflating tiny masses.
  const n = (x) => +x.toFixed(3);
  const ring = (r, style) => '<circle r="' + n(r) + '" ' + style + '/>';
  const shading = '<defs><pattern id="dustInk" width="7" height="7" patternUnits="userSpaceOnUse">' +
    '<circle r=".9" cx="2" cy="2"/><circle r=".9" cx="5.5" cy="5.5"/></pattern>' +
    '<pattern id="sampleInk" width="5" height="5" patternUnits="userSpaceOnUse">' +
    '<path d="M0 5 5 0" stroke="#aaa" stroke-width=".8"/></pattern></defs>';
  function draw(initial, rs, r, { phase, horizon = 0, marginal = 0, pressureRatio } = {}) {
    const check = mode === 'compare', light = mode === 'light' || mode === 'growth';
    const extent = phase ? Math.min(initial, Math.max(2 * rs, r + rs)) : Math.max(rs, r);
    const scaled = (v) => v / extent * 85;
    const R = scaled(r), ref = scaled(rs), hole = scaled(horizon);
    let art = shading + '<g transform="translate(138 105)">' +
      '<path d="M-119 0H119M0-101V101" stroke="#bdbdbd" stroke-dasharray="2 4"/>';
    if (pressureRatio) {
      const centre = pressureRatio(0);
      for (let i = 32; i > 0; i--) {
        const shade = Math.round(247 - 140 * Math.sqrt(pressureRatio((i - 0.5) / 32) / centre));
        art += ring(R * i / 32, 'fill="rgb(' + shade + ' ' + shade + ' ' + shade + ')"');
      }
    } else if (R >= 0.5 && !light)
      art += ring(R, 'fill="url(#' + (check ? 'sampleInk' : 'dustInk') + ')"');
    if (hole >= 0.5) art += ring(hole, 'fill="#181818"');
    if (scaled(marginal) > 1 && scaled(marginal) < hole - 1)
      art += ring(scaled(marginal), 'fill="none" stroke="white" stroke-dasharray="2 3"');
    const edge = R < hole - 0.5 ? '#fff' : '#111';
    if (R >= 0.5) {
      art += ring(R, 'fill="none" stroke="' + edge + '" stroke-width="' + (light ? 4 : 1.7) + '"');
      if (light && R > 3)
        art += ring(R, 'fill="none" stroke="' + (edge === '#fff' ? '#111' : '#fff') + '" stroke-width="1.5" stroke-dasharray="6 2"');
    }
    if (phase) {
      for (let i = 0; i < 8; i++) {
        const span = R < hole ? Math.min(hole - R, 17) : 17;
        if (span < 8) continue;
        art += '<path d="M' + n(R + span) + ' 0H' + n(R + 4) + 'l4 -3m-4 3 4 3" fill="none" stroke="' +
          edge + '" stroke-width="1.4" transform="rotate(' + (i * 45) + ')"/>';
      }
    }
    if (ref >= 0.5) {
      art += ring(ref, 'fill="none" stroke="var(--red)" stroke-width="1.9" stroke-dasharray="4 3"');
    }
    if (phase === 'birth') art += ring(2.2, 'fill="#111"');
    const label = ref < 0.5 ? 'rₛ는 점 하나보다 작습니다' : R < 0.5 ? '물체는 점 하나보다 작습니다'
      : pressureRatio ? '진할수록 압력이 높습니다' : extent < initial ? '단면 확대 ×' + number(initial / extent, 3) : '';
    const svg = $('#collapseFigure');
    svg.innerHTML = art + '</g><text x="138" y="215" font-size="12" fill="#555" text-anchor="middle">' + label + '</text>';
    svg.setAttribute('aria-label', '반지름 ' + length(r) + ', 기준 ' + length(rs) +
      (!check && horizon > 0 ? ', 사건의 지평선 ' + length(horizon) : ''));
  }

  function compare(source) {
    const { mass: m, radius: r } = source;
    const { rs, criticalMass, compactness: ratio } = C.scale(m, r);
    const phase = ratio < 1 ? '기준 반지름 밖' : ratio === 1 ? '기준 반지름과 일치' : '기준 반지름 안';
    let note = '질량과 크기만으로 실제 붕괴 여부를 정할 수 없습니다. 내부 압력과 회전, 수축 과정도 필요합니다.';
    if (source.kind === 'ball')
      note = (draft ? '입력한 속력 ' : '속력 ') + number(source.speed) + ' m/s. 공 전체의 이동 속력이 달라져도 공의 고유 질량과 기준 반지름은 같습니다.';
    if (source.kind === 'pair')
      note = '질량중심에서 본 운동 에너지 ' + number(source.kinetic) + ' J를 포함합니다. 두 공을 함께 감싸는 크기이며, 충돌에 의한 형성 판정은 할 수 없습니다.';
    if (source.kind === 'rod' || source.kind === 'sand')
      note = '정지 질량의 합과 물질을 감싸는 크기입니다. 실제 분포가 구형이 아니므로 크기만 비교합니다.';
    if (source.name === '지구')
      note = '지구의 질량이 그대로라면 반지름 약 8.87 mm가 기준입니다. 지표 탈출 속력 11.19 km/s는 지구를 떠나는 조건입니다.';
    metrics([
      ['질량', number(m) + ' kg'], ['비교 반지름 R', length(r)], ['슈바르츠실트 반지름', length(rs)],
      ['비율 rₛ / R', fraction(ratio)], ['이 크기의 기준 질량', number(criticalMass) + ' kg'],
    ], phase, note);
    draw(r, rs, r);
  }

  function balance(m, r) {
    const q = C.equilibrium(m, r);
    const pc = q.pressureRatio?.(0);
    const phase = !q.pressureRatio ? '균일한 구의 평형 불가' : '압력과 중력이 평형';
    const note = !q.pressureRatio
      ? '이 크기에서는 유한한 압력으로 평형을 유지할 수 없습니다. 실제 붕괴 여부는 별의 구조와 이후 운동에 달려 있습니다.'
      : pc > 1
        ? '중심 압력이 에너지 밀도를 넘습니다. 수학적으로는 평형이지만 실제 별에 적용하기 어렵습니다.'
        : '중심에서 가장 높은 압력이 표면에서 0까지 줄어듭니다. 이 평형이 계속되면 지평선은 생기지 않습니다.';
    metrics([
      [copied ? '구의 반지름 R' : '별의 반지름 R', length(r)], ['기준 반지름 rₛ', length(q.rs)],
      ['비율 rₛ / R', fraction(q.compactness)],
      ['중심 압력 / 에너지 밀도', pc == null ? '해 없음' : fraction(pc)],
      ['사건의 지평선', q.pressureRatio ? '없음' : '판정 불가'],
    ], phase, note);
    draw(r, q.rs, r, q);
  }

  // Stretch the last two intervals. Even if rs/c is much smaller than
  // the initial fall time, the slider lands exactly on each boundary.
  const crossing = 8000;
  const birthTick = () => model.birth === model.start ? 0 : 5000;
  function clock(tick) {
    const when = model.birth;
    if (tick === 0) return model.start;
    if (tick >= crossing) return model.end * ((tick - crossing) / (10000 - crossing));
    const hasBirth = when != null && when !== model.start;
    if (hasBirth && tick >= birthTick()) return when * ((crossing - tick) / (crossing - birthTick()));
    const stop = hasBirth ? when : 0;
    const left = 1 - tick / (hasBirth ? birthTick() : crossing);
    const span = stop - model.start, unit = model.rs / C.c;
    // Compress the distant part of long falls. Calculate the logarithm
    // as a difference to avoid overflow when the two scales are far apart.
    if (span > 20 * unit)
      return stop + unit - Math.exp(Math.log(unit) * (1 - left) + Math.log(span + unit) * left);
    return stop - span * left;
  }
  function show(tick) {
    position = tick;
    const p = model.at(clock(tick));
    const star = mode === 'dust';
    const surface = star ? (copied ? '구의 표면' : '별의 표면') : '빛의 껍질';
    const [phase, explanation] = {
      before: ['지평선 형성 전', '지금 중심에서 바깥으로 보낸 빛은 ' + surface + '을 지나 멀리까지 빠져나갈 수 있습니다.'],
      birth: ['중심에서 지평선 시작', '지금 중심을 떠나는 빛이 지평선을 따라갑니다. 이보다 늦게 떠난 빛은 탈출하지 못합니다.'],
      interior: ['안쪽에 지평선 형성', (model.birth == null ? '시작할 때 이미 지평선이 있습니다. ' : '') +
        surface + '이 아직 점선 밖에 있어도 지금 중심에서 보낸 빛은 탈출할 수 없습니다.'],
      growth: ['기존 지평선의 성장', '빛의 껍질이 점선에 닿기 전에도 사건의 지평선은 커집니다. 이때 한계 포획면은 원래 크기를 유지합니다.'],
      crossing: [surface + ' 통과', surface + '이 최종 슈바르츠실트 반지름에 도달했습니다. 여기서 바깥쪽으로 향한 빛은 이 반지름에 머뭅니다.'],
      inside: ['지평선 안쪽으로 수축', surface + '과 지평선 사이의 진공에서는 바깥으로 보낸 빛도 더 작은 반지름 쪽으로 향합니다.'],
    }[p.phase];
    const time = p.t < 0 ? seconds(-p.t) + ' 전' : p.t === 0 ? '지금' : seconds(p.t) + ' 후';
    metrics([
      [surface + ' R', length(p.radius)],
      ['최종 기준 반지름 rₛ', length(model.rs)],
      ['사건의 지평선', p.horizon ? length(p.horizon) : p.phase === 'birth' ? '중심' : '없음'],
      ['한계 포획면', p.marginal ? length(p.marginal) : '없음'],
      [star ? '표면 통과' : '껍질 통과', time],
    ], phase, explanation);
    draw(model.radius, model.rs, p.radius, p);
    seek.value = tick;
    seek.style.setProperty('--fill', tick / 100 + '%');
    const elapsed = seconds(p.t - model.start);
    $('#collapseClock').textContent = elapsed;
    seek.setAttribute('aria-valuetext', elapsed + ' 경과, ' + phase);
    if (!raf) icon(play, tick === 10000 ? 'replay' : 'play', tick === 10000 ? '다시 재생' : '수축 재생');
  }

  function pause() {
    cancelAnimationFrame(raf);
    raf = 0;
    icon(play, position === 10000 ? 'replay' : 'play', position === 10000 ? '다시 재생' : '수축 재생');
  }
  function move(tick) {
    pause();
    if (model) show(tick);
  }
  play.onclick = () => {
    if (raf) return pause();
    if (!model) return;
    if (position === 10000) show(0);
    let from = performance.now(), start = position;
    const stops = model.birth == null ? [crossing] : [birthTick(), crossing];
    const remaining = stops.filter((tick) => tick > start);
    function step(now) {
      if (!dlg.open || document.hidden || !model) return pause();
      if (now >= from) {
        let tick = Math.min(10000, start + Math.round((now - from) * 1.25));
        // Never skip a zero-duration event between two display frames.
        if (remaining.length && tick >= remaining[0]) {
          tick = start = remaining.shift();
          from = now + 800;
        }
        if (tick !== position) show(tick);
      }
      if (position === 10000) pause();
      else raf = requestAnimationFrame(step);
    }
    icon(play, 'pause', '수축 일시정지');
    raf = requestAnimationFrame(step);
  };
  seek.oninput = () => move(seek.valueAsNumber);
  $('#collapseStart').onclick = () => move(0);
  $('#collapseBirth').onclick = () => move(birthTick());
  $('#collapseCross').onclick = () => move(crossing);
  $('#collapseEnd').onclick = () => move(10000);
  dlg.onclose = pause;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && raf) pause();
  });

  function recalculate() {
    pause();
    model = null;
    const check = mode === 'compare', growth = mode === 'growth';
    const support = mode === 'dust' && pressure.value === 'support';
    const custom = check && objects.value === 'custom';
    const data = check && !custom ? samples[objects.value] : null;
    const error = $('#collapseError');
    $('#collapseIntro').textContent = introductions[copied ? 'copied' : support ? 'support' : mode];
    $('#collapseRadiusName').textContent = check || support ? '반지름' : '초기 반지름';
    $('#collapseControls').hidden = $('#collapseHorizonKey').hidden = check || support;
    $('#collapseMassLabel').hidden = $('#collapseRadiusLabel').hidden = !!data || copied;
    $('#collapseAdopt').hidden = true;
    $('#collapseResult').hidden = true;
    error.hidden = false;
    if (!data && (!mass.checkValidity() || !radius.checkValidity() || (growth && !seed.checkValidity()) ||
        mass.valueAsNumber <= 0 || radius.valueAsNumber <= 0 || (growth && seed.valueAsNumber <= 0))) {
      error.textContent = '질량과 반지름에 0보다 큰 수를 입력하세요.';
      return;
    }
    const m = mass.valueAsNumber, r = radius.valueAsNumber;
    if (custom) customInputs = [m, r];
    const initial = copied ? r : r * 1000, added = copied ? m : m * C.solarMass;
    try {
      if (check) {
        comparison = data ?? { mass: m, radius: r };
        compare(comparison);
        $('#collapseAdopt').hidden = false;
      } else if (support) balance(added, initial);
      else {
        const original = growth ? seed.valueAsNumber * C.solarMass : 0;
        const { rs } = C.scale(added + original, initial);
        if (initial <= rs) {
          const limit = copied ? number(rs, 8) + ' m' : number(rs / 1000, 8) + ' km';
          error.textContent = '통과 전부터 살펴볼 수 있게 초기 반지름을 ' + limit + '보다 크게 입력하세요.';
          return;
        }
        model = mode === 'dust' ? C.dust(added, initial) : C.shell(added, initial, original);
        $('#collapseBirth').hidden = model.birth == null;
        $('#collapseCross').textContent = mode === 'dust' ? '표면 통과' : '껍질 통과';
        $('#collapseTimeNote').textContent = (mode === 'dust' ? '표면의 고유 시간' : '지평선을 통과하는 좌표계의 시간') +
          '을 표시합니다. 주요 순간에는 잠시 멈춥니다.';
        show(0);
      }
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      error.textContent = '이 값은 계산할 수 있는 범위를 벗어납니다. 질량과 반지름의 단위를 확인하세요.';
      model = null;
      return;
    }
    $('#collapseResult').hidden = false;
    error.textContent = '';
    error.hidden = true;
  }
  function select(next, source) {
    mode = next;
    copied = !!source;
    const check = mode === 'compare';
    const custom = check && samples && objects.value === 'custom';
    const [m, r, s = 0] = (custom && customInputs) || presets[mode];
    mass.value = source?.mass ?? m;
    radius.value = source?.radius ?? r;
    seed.value = s;
    pressure.value = copied ? 'support' : 'none';
    $('#collapseSource').hidden = !copied;
    if (copied) {
      $('#collapseSource span').textContent = nameOf(source) ?? '직접 입력';
      $('#collapseSource b').textContent = number(source.mass) + ' kg · ' + length(source.radius);
    }
    for (const b of modes.children) b.setAttribute('aria-pressed', b.dataset.model === mode);
    if (check && !samples) {
      const list = draft ? [draft] : run.gravitySamples(Lab.selected ?? Lab.watched);
      samples = [...list, ...system];
      objects.replaceChildren(...samples.map((o, i) => new Option(nameOf(o), String(i))), new Option('직접 입력', 'custom'));
    }
    $('#collapseObjectLabel').hidden = !check;
    $('#collapseSeedLabel').hidden = mode !== 'growth';
    $('#collapsePressureLabel').hidden = mode !== 'dust';
    $('#collapseMassName').textContent = mode === 'dust' || check ? '질량' : '환산 질량 E/c²';
    $('#collapseMassUnit').textContent = check || copied ? 'kg' : 'M☉';
    $('#collapseRadiusUnit').textContent = check || copied ? 'm' : 'km';
    $('#collapseOutline').textContent = check ? '비교 크기' : copied ? '구의 표면' : mode === 'dust' ? '별의 표면' : '빛의 껍질';
    $('#collapseReset').textContent = check ? '처음 값' : '예제 복원';
    recalculate();
  }
  for (const b of modes.children) b.onclick = () => {
    if (mode !== b.dataset.model) select(b.dataset.model);
  };
  for (const f of [mass, radius, seed]) f.oninput = recalculate;
  objects.onchange = pressure.onchange = recalculate;
  $('#collapseAdopt').onclick = () => {
    select('dust', comparison);
    pressure.focus({ preventScroll: true });
  };
  $('#collapseReset').onclick = () => {
    if (mode === 'compare') objects.selectedIndex = 0;
    select(mode);
  };

  function open(input) {
    if (!level.free || run.inkSource) return;
    draft = input;
    samples = customInputs = null;
    $('#collapseTheory').open = false;
    select(draft ? 'compare' : 'dust');
    dlg.showModal();
    dlg.scrollTop = 0;
  }
  return { open };
})();
