// An exam is converted to a new, editable set of matter and constraints.
// A ball's name is its stable reference in links, timed impulses and saved drawings.
const Assembly = (() => {
  const ball = (id, x, y, m = 1, v = 0, angle = 0) => ({ id, x, y, m, v, angle, fixed: false, drive: 0 });
  function paper(options = {}) {
    const level = {
      free: true,
      kind: 'lab',
      source: 0,
      moon: false,
      span: 16,
      n: 2,
      observe: 'A',
      h: 4,
      g: 10,
      groundE: 0.8,
      restitution: 1,
      plan: false,
      normalG: 10,
      flat: true,
      withMoon: false,
      slope: 0,
      peak: null,
      balls: [ball('A', -6, 4, 1, 6)],
      pins: [],
      wheels: [],
      gears: [],
      induction: 0,
      fieldBox: null,
      joined: false,
      links: [],
      ...options,
    };
    // Anchor the planet when the drawing is created. Editing, adding or
    // deleting a ball later must not translate the rest of the experiment.
    level.earthX ??= level.balls[0]?.x ?? 0;
    if (!level.flat && !level.plan && !level.moon && level.g > 0) level.g = Orbit.earthG;
    return level;
  }
  const terrestrial = (options = {}) => paper({ flat: false, normalG: 9.81, ...options });
  function fromQuestion(q) {
    const p = q.spawn ?? { x: -6, y: q.h },
      a = ball('A', p.x, p.y, q.m, q.v, q.angle);
    const l = paper({
      source: q.no ?? 0,
      h: q.h,
      g: q.g ?? 10,
      groundE: q.groundE ?? 1,
      observe: q.observe ?? 'A',
      span: q.span,
      balls: [a],
      plan: !!q.pivot && q.g === 0,
      slope: q.slope ?? 0,
    });
    if (q.second) l.balls.push(ball('B', q.second.x, q.second.y, q.second.m));
    if (q.slope) {
      const { x, y } = Mechanics.slope(q, Physics.radius);
      l.peak = { x, y };
    }
    if (q.wheel) l.links.push({ id: 'j1', kind: 'pulley', a: 'A', b: 'B', height: q.wheel.y });
    if (q.pivot) {
      if (q.second) {
        const t = (q.pivot.x - q.second.x) / (a.x - q.second.x);
        l.links.push({ id: 'j1', kind: 'rod', a: 'B', b: 'A', axis: t });
        a.drive = q.force;
      } else {
        l.pins.push({ id: 'p1', ...q.pivot });
        l.links.push({ id: 'j1', kind: 'rod', a: 'p1', b: 'A', width: q.kind === 'orbit' ? 0.08 : 0.12 });
      }
    }
    return l;
  }
  const design = (q) => (q.balls ? q : fromQuestion(q));
  const node = (l, id) => l.balls.find((b) => b.id === id) ?? l.pins.find((p) => p.id === id);
  const get = (l, id) => node(l, id) ?? l.links.find((j) => j.id === id) ??
    l.wheels?.find((w) => w.id === id) ?? Gears.get(l, id);
  const isPin = (p) => p.id.startsWith('p');
  const attached = (l, id) => l.links.filter((j) => j.a === id || j.b === id ||
    Rigging.owner(j.a) === id || Rigging.owner(j.b) === id || j.via?.some((w) => w.id === id));
  const ends = (l, j) => [node(l, j.a), node(l, j.b)];
  function fresh(l, type) {
    if (type === 'ball') {
      let n = 0,
        id;
      do {
        let i = n++;
        id = '';
        do {
          id = String.fromCharCode(65 + (i % 26)) + id;
          i = Math.floor(i / 26) - 1;
        } while (i >= 0);
      } while (node(l, id));
      return id;
    }
    const prefix = type === 'pin' ? 'p' : type === 'wheel' ? 'w' : type === 'gear' ? 'g' : 'j';
    let n = 1;
    while (get(l, prefix + n)) n++;
    return prefix + n;
  }
  function addBall(l, x, y, m = 1) {
    const b = ball(fresh(l, 'ball'), x, y, m);
    l.balls.push(b);
    if (l.balls.length === 1) l.observe = b.id;
    return b;
  }
  function pin(l, x, y) {
    const p = { id: fresh(l, 'pin'), x, y };
    l.pins.push(p);
    return p;
  }
  function addWheel(l, x, y, r = 0.75) {
    const w = { id: fresh(l, 'wheel'), kind: 'wheel', x, y, r };
    (l.wheels ??= []).push(w);
    return w;
  }
  // Original exam pulleys include two vertical guides. Keep them on the
  // original problem, but release both guides if the player joins another
  // mechanism to either mass. Preserve the wheel and the original link ID.
  function unguide(l, j) {
    const { x, y, r } = wheel(l, j);
    const w = addWheel(l, x, y, r);
    delete j.height;
    Object.assign(j, { kind: 'rope', via: [{ id: w.id }], slack: 0 });
    return w;
  }
  function freeGuides(l) {
    for (const j of l.links)
      if (j.kind === 'pulley' && ends(l, j).some((p) => p &&
        (p.fixed || p.mount || p.guide != null || attached(l, p.id).length > 1 || l.wheels?.some((w) => w.hub === p.id))))
        unguide(l, j);
  }
  function connect(l, kind, a, b, via = [], world = {}) {
    const j = { id: fresh(l, 'link'), kind, a: Rigging.ref(a), b: Rigging.ref(b) };
    if (Couplings.has(j)) Couplings.prepare(j, kind, Couplings.span(l, world, j));
    if (kind === 'rope') {
      j.slack = 0;
      if (via.length) j.via = via.map(({ id, side }) => side ? { id, side } : { id });
    }
    if (kind === 'pulley') {
      const r = Math.abs(a.x - b.x) / 2;
      j.height = round(Math.max(a.y, b.y) + Math.max(3, Math.sqrt(0.86 * r + 0.43 ** 2) + 1));
    }
    l.links.push(j);
    freeGuides(l);
    return j;
  }
  // A pin carrying just one thread can become a bob. Never tear down a
  // shared support or repurpose a load already used by another mechanism.
  function endThread(l, id) {
    if (!l.pins.some((p) => p.id === id) || l.wheels?.some((w) => w.hub === id)) return;
    const links = attached(l, id);
    if (links.length === 1 && links[0].kind === 'rope') return links[0];
  }
  const freeLoad = (l, b) => !b || (!b.mount && !b.fixed && !attached(l, b.id).length &&
    !l.wheels?.some((w) => w.hub === b.id));
  function tieLoad(l, id, b) {
    const j = endThread(l, id);
    if (!j || !l.balls.includes(b) || !freeLoad(l, b)) return false;
    const p = node(l, id);
    Object.assign(b, { x: p.x, y: p.y });
    j[j.a === id ? 'a' : 'b'] = b.id;
    l.pins = l.pins.filter((q) => q !== p);
    return true;
  }
  function remove(l, id) {
    l.balls = l.balls.filter((b) => b.id !== id);
    l.pins = l.pins.filter((p) => p.id !== id);
    if (l.gears) l.gears = l.gears.filter((o) => o.id !== id);
    for (const b of l.balls) if (b.mount?.gear === id) delete b.mount;
    const deleted = new Set([id, ...attached(l, id).map((j) => j.id)]);
    for (const w of l.wheels ?? [])
      if (deleted.has(Rigging.owner(w.hub))) deleted.add(w.id);
    if (l.wheels) l.wheels = l.wheels.filter((w) => !deleted.has(w.id));
    l.links = l.links.filter((j) => !deleted.has(j.id) && !deleted.has(j.a?.rod) && !deleted.has(j.b?.rod));
    l.links = l.links.filter((j) => !j.via?.some((w) => deleted.has(w.id)));
    if (l.observe === id) l.observe = l.balls[0]?.id;
    for (const b of l.balls) if (b.drive && !attached(l, b.id).some((j) => j.kind === 'rod')) b.drive = 0;
  }
  const between = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  function wheel(l, j) {
    const [a, b] = ends(l, j);
    return { x: (a.x + b.x) / 2, y: j.height, r: Math.abs(a.x - b.x) / 2 };
  }
  function wheels(l, world = {}) {
    return [...Rigging.wheels(l, world), ...l.links.filter((j) => j.kind === 'pulley').map((j) => wheel(l, j))];
  }
  function bar(a, b, width = 0.12) {
    const mid = between(a, b, 0.5),
      half = delta(a, b) / 2,
      angle = Math.atan2(b.y - a.y, b.x - a.x);
    return {
      mid,
      half,
      angle,
      width,
      shape: () => new planck.Box(half, width / 2, new planck.Vec2(mid.x, mid.y), angle),
    };
  }
  // Rods meeting at a mass form one rigid frame. Rods meeting only at a
  // pivot can rotate independently. A second distinct support fixes the frame.
  function groups(l) {
    const rods = l.links.filter((j) => j.kind === 'rod');
    const remaining = new Set(l.balls);
    const result = [];
    while (remaining.size) {
      const balls = [remaining.values().next().value],
        links = new Set(),
        supports = [];
      remaining.delete(balls[0]);
      for (const b of balls) {
        if (b.fixed) supports.push(b);
        for (const j of rods) {
          if (links.has(j) || (j.a !== b.id && j.b !== b.id)) continue;
          links.add(j);
          const other = node(l, j.a === b.id ? j.b : j.a);
          if (isPin(other)) supports.push(other);
          else if (remaining.delete(other)) balls.push(other);
          if (j.axis != null) supports.push(between(...ends(l, j), j.axis));
        }
      }
      const mass = balls.reduce((sum, b) => sum + b.m, 0);
      const weighted = (k) => balls.reduce((sum, b) => sum + b.m * b[k], 0) / mass;
      const pivot = supports[0],
        center = pivot ?? { x: weighted('x'), y: weighted('y') };
      const fixed =
        supports.some((p) => delta(p, center) > 1e-6) ||
        (!!pivot && balls.every((b) => delta(b, pivot) < 1e-6));
      const inertia = balls.reduce((sum, b) => sum + b.m * delta(center, b) ** 2, 0);
      result.push({ balls, links: [...links], center, mass, pivot, fixed, inertia });
    }
    return result;
  }
  // Return a specific reason before constructing an impossible joint.
  function issue(l, world = {}) {
    const pairs = new Set();
    const gears = Gears.issue(l);
    if (gears) return gears;
    if (l.induction != null && !(Math.abs(l.induction) <= 10)) return '자기장의 세기를 확인하세요.';
    const box = l.fieldBox;
    if (box && (!Number.isFinite(box.x + box.y + box.width + box.height) || box.width <= 0 || box.height <= 0))
      return '자기장 영역의 위치와 크기를 확인하세요.';
    for (const b of l.balls) {
      if (b.restitution != null && !(Number.isFinite(b.restitution) && b.restitution >= 0 && b.restitution <= 1))
        return '공의 반발 계수는 0부터 1까지입니다.';
      if (b.charge != null && !(Math.abs(b.charge) <= 10)) return '전하량을 확인하세요.';
      const f = b.driveForce;
      if (f && (!(f.force >= 0 && f.force <= 200) || !(f.hz >= 0 && f.hz <= 50) || !Number.isFinite(f.angle + f.phase)))
        return '외력의 크기와 주기, 방향을 확인하세요.';
      if (b.guide != null && !Number.isFinite(b.guide)) return '가이드 방향을 확인하세요.';
      if (!b.mount) continue;
      if (b.mount.gear) {
        const pin = Gears.point(l, b.mount);
        if (!pin || delta(b, pin) > 1e-6) return '공 ' + b.id + '의 기어 위치를 확인하세요.';
        continue;
      }
      const { rod, t } = b.mount;
      const support = world.lines?.find((o) => o.id === rod && !o.bend);
      if (!support || !Number.isFinite(t) || t < 0 || t > 1 || delta(b, Hinges.at(support, t)) > 1e-6)
        return '공 ' + b.id + '를 달 막대와 위치를 확인하세요.';
    }
    for (const w of l.wheels ?? []) {
      if (!(w.r > 0) || ![w.r, w.x, w.y].every(Number.isFinite)) return '도르래의 위치와 반지름을 확인하세요.';
      if (w.hub && !Rigging.point(l, world, w.hub)) return '도르래 중심을 연결할 물체를 확인하세요.';
    }
    for (const j of l.links) {
      if (Couplings.has(j)) {
        const reason = Couplings.issue(l, world, j, pairs);
        if (reason) return reason;
        continue;
      }
      if (j.kind === 'rope') {
        const reason = Rigging.issue(l, world, j, pairs);
        if (reason) return reason;
        continue;
      }
      const [a, b] = ends(l, j);
      if (!a || !b || a === b) return '서로 다른 두 점을 이으세요.';
      if (isPin(a) && isPin(b)) return '한쪽 끝은 공에 연결하세요.';
      const key = [a.id, b.id].sort().join('/');
      if (pairs.has(key)) return '이미 연결된 두 점입니다.';
      pairs.add(key);
      if (delta(a, b) < 0.5) return '두 점을 조금 더 떨어뜨려 주세요.';
      if (j.kind === 'pulley') {
        if (l.plan) return '도르래는 옆에서 보는 실험에서 쓸 수 있습니다.';
        if (isPin(a) || isPin(b) || a.fixed || b.fixed) return '움직일 수 있는 두 공을 고르세요.';
        const w = wheel(l, j);
        if (w.r < 0.48) return '두 추의 가로 간격을 넓혀 주세요.';
        if (Math.max(a.y, b.y) > w.y - Math.sqrt((w.r + Physics.radius) ** 2 - w.r ** 2) + 1e-6)
          return '추가 도르래에 닿습니다. 도르래를 높이세요.';
      }
    }
    return '';
  }
  return {
    flatSpeedLimit: 250,
    hasMachine: (l) => !!(l.free && (l.gears?.length || l.links.some(Couplings.has))),
    frameAll: (l) => l.joined || Assembly.hasMachine(l),
    ball,
    paper,
    terrestrial,
    fromQuestion,
    design,
    node,
    get,
    isPin,
    attached,
    endThread,
    freeLoad,
    tieLoad,
    ends,
    fresh,
    addBall,
    pin,
    addWheel,
    unguide,
    freeGuides,
    connect,
    remove,
    between,
    wheel,
    wheels,
    bar,
    groups,
    issue,
  };
})();
