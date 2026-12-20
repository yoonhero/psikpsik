// The selected ball owns its launch, charge and prescribed force. The
// environment owns the gravitational and magnetic fields on the paper.
const BallSettings = (() => {
  const drive = { drivePower: 'force', driveHz: 'hz', driveAngle: 'angle', drivePhase: 'phase' };
  function tabs(b, globe) {
    return `<div id="ballPages" role="group" aria-label="공 설정">
        <button type="button" data-page="motion" aria-pressed="true">위치와 운동</button>
        ${!b.fixed ? '<button type="button" data-page="loads" aria-pressed="false">힘과 전하</button>' : ''}
        <button type="button" data-page="astro" aria-pressed="false">${globe ? '궤도와 중력' : '중력 붕괴'}</button>
      </div>`;
  }
  function fields(b, field, position, mass, limit) {
    const free = !b.mount && !b.fixed;
    const globe = Orbit.system(level, Physics.radius);
    const force = b.driveForce ?? {};
    let motion = '';
    if (b.mount) {
      motion = mass + field('loadRatio', Connections.name(Rigging.owner(b.mount)), round(b.mount.t * 100), '%', 0, 100);
      if (b.mount.gear) motion += field('loadAngle', '각도', b.mount.angle, '°', -360, 360);
    } else {
      if (!free) motion += mass;
      motion += field('partX', '가로 위치', Number(b.x.toFixed(6)), 'm', -limit, limit) +
        field('partY', level.plan ? '세로 위치' : '중심 높이', Number(position.toFixed(6)), 'm',
          level.plan || globe ? -limit : Physics.radius, limit);
      if (free) {
        motion += field('bodySpeed', '출발 속력', Number(b.v.toFixed(6)), 'm/s', 0, globe ? Orbit.maxSpeed : Assembly.flatSpeedLimit) +
          field('bodyAngle', '방향', Number(b.angle.toFixed(6)), '°', -360, 360);
        motion += '<label>직선 가이드<select id="bodyGuide"><option value="">없음</option>' +
          '<option value="0">가로</option><option value="90">세로</option><option value="angle">각도 지정</option></select></label>';
        if (b.guide != null && ![0, 90].includes(b.guide)) motion += field('guideAngle', '가이드 각도', b.guide, '°', -360, 360);
      }
    }
    motion += field('ballRestitution', '반발 계수', b.restitution ?? level.restitution, '', 0, 1, 0.01);
    const linked = Assembly.attached(level, b.id).some((j) => j.kind === 'rod');
    const loads = field('drivePower', '힘의 진폭', force.force ?? 0, 'N', 0, 200) +
      field('driveAngle', '힘의 방향', force.angle ?? 0, '°', -360, 360) +
      field('driveHz', '진동수', force.hz ?? 0, 'Hz', 0, 50) +
      field('drivePhase', '초기 위상', force.phase ?? 0, '°', -360, 360) +
      field('charge', '전하', b.charge ?? 0, 'C', -10, 10) +
      (linked ? field('bodyDrive', '접선력', b.drive ?? 0, 'N', -60, 60) : '');
    return `<div data-section="motion">
        <div class="partFields">${motion}</div>
        <p>${free ? '오른쪽 0°, 위 90°. ' : ''}공끼리 부딪히면 두 반발 계수 중 작은 값을 씁니다.</p>
      </div>
      ${b.fixed ? '' : `<div data-section="loads" hidden>
        <div class="partFields">${loads}</div>
        <p>F(t) = F₀ cos(2πft + φ) · 진동수 0이면 힘이 일정합니다. 자기장의 세기와 범위는 실험 환경에서 정합니다.</p>
      </div>`}
      <div data-section="astro" hidden>
        <div id="orbitGuide" hidden>
          <p id="orbitHint"></p>
          <div id="launchChoices">
            <button type="button" id="circularLaunch"></button>
            <button type="button" id="escapeLaunch"></button>
          </div>
        </div>
        <button type="button" id="collapseCompare" aria-haspopup="dialog">이 공의 블랙홀 형성 조건 보기</button>
      </div>`;
  }
  function set(b, id, value) {
    if (id === 'ballRestitution') b.restitution = value;
    if (id === 'bodyDrive') b.drive = value;
    if (id === 'charge') {
      if (value) b.charge = value;
      else delete b.charge;
    }
    if (Object.hasOwn(drive, id)) {
      // Frequency, direction and phase may be entered before the amplitude.
      b.driveForce ??= { force: 0, angle: 0, hz: 0, phase: 0 };
      b.driveForce[drive[id]] = value;
      if (!Object.values(b.driveForce).some(Boolean)) delete b.driveForce;
    }
  }
  function page(name) {
    for (const button of $('#ballPages').children)
      button.setAttribute('aria-pressed', button.dataset.page === name);
    for (const part of $('#partDetails').querySelectorAll('[data-section]'))
      part.hidden = part.dataset.section !== name;
    $('#partDetails').scrollTop = 0;
  }
  function render(b, alter) {
    for (const button of $('#ballPages').children) button.onclick = () => page(button.dataset.page);
    $('#collapseCompare').onclick = () => CollapseLab.open({
      kind: 'ball', id: b.id, mass: b.m, speed: b.fixed ? 0 : b.v, radius: Physics.radius,
    });
    const planet = Orbit.system(level, Physics.radius);
    $('#orbitGuide').hidden = !planet;
    if (!planet) return;
    const dx = b.x - planet.cx, dy = b.y - planet.cy;
    const r = Math.hypot(dx, dy);
    const valid = !b.fixed && !b.mount && b.guide == null && !b.driveForce?.force &&
      !(b.charge && level.induction) && !Assembly.attached(level, b.id).length && r >= Orbit.earth + Physics.radius;
    const onDesk = valid && level.h && b.x >= -8 && b.x <= 0 && Math.abs(b.y - level.h) < 1e-6;
    $('#launchChoices').hidden = !valid;
    $('#orbitHint').textContent = '공 ' + b.id + ' 고도 ' + Flight.length(r - Orbit.earth) +
      (level.withMoon ? ' · 지구 중력만 고려한 속력입니다.' : '') +
      (!valid ? ' · 궤도 속력은 구속이나 외력이 없는 공에 적용할 수 있습니다.' :
        onDesk ? ' · 원궤도를 누르면 탁자에 닿지 않게 공을 1 cm 올립니다.' :
        level.h || level.slope ? ' · 지형이 궤도를 가로막을 수 있습니다.' : '');
    if (!valid) return;
    function offer(id, label, speed, angle, formula, lift = 0) {
      const button = $(id);
      button.textContent = label + ' ≈ ' + Flight.speed(speed);
      button.title = formula + ' ≈ ' + decimal(speed) + ' m/s · 반올림 전 속력과 방향을 적용합니다.';
      button.onclick = () => {
        alter((ball) => {
          ball.v = speed;
          ball.angle = (angle + 360) % 360;
          ball.y += lift;
        });
        page('motion');
      };
    }
    // Clear the table's normal force and recompute the orbital radius.
    const lift = onDesk ? 0.01 : 0;
    const circular = Orbit.speeds(planet.mu, Math.hypot(dx, dy + lift)).circular;
    const tangent = Math.atan2(dy + lift, dx) * 180 / Math.PI - 90;
    offer('#circularLaunch', '원궤도', circular, tangent, '√(GM/r)', lift);
    offer('#escapeLaunch', '수직 탈출', Orbit.speeds(planet.mu, r).escape, Math.atan2(dy, dx) * 180 / Math.PI, '√(2GM/r)');
  }
  return { tabs, fields, set, page, render };
})();
