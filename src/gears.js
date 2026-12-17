// Flat, ideal external gears on stationary bearings. A single tooth pitch
// sets the pitch radii. The faces are behind the working plane; only the
// mesh and chosen crank pins transmit forces to the rest of the drawing.
const Gears = (() => {
  const radius = (g) => g.teeth / 12;
  const inertia = (g) => 0.5 * g.mass * radius(g) ** 2;
  const get = (l, id) => l.gears?.find((g) => g.id === id);
  function add(l, x, y, teeth = 18, mass = 2) {
    const g = { id: Assembly.fresh(l, 'gear'), kind: 'gear', x, y, teeth, mass };
    (l.gears ??= []).push(g);
    return g;
  }
  function offset(g, ref, turn = 0) {
    const a = ref.angle * Math.PI / 180 + turn, r = ref.t * radius(g);
    return { x: r * Math.cos(a), y: r * Math.sin(a) };
  }
  function point(l, ref, state) {
    const g = get(l, ref.gear);
    if (!g || !(ref.t >= 0 && ref.t <= 1) || !Number.isFinite(ref.angle)) return;
    const pose = state?.gears?.[g.id], d = offset(g, ref, pose?.turn);
    return { x: g.x + (pose?.travel ?? 0) + d.x, y: g.y + d.y };
  }
  function pin(g, p) {
    const angle = Math.atan2(p.y - g.y, p.x - g.x) * 180 / Math.PI;
    const t = clamp(delta(g, p) / radius(g), 0, 1);
    return { gear: g.id, t: round(t), angle: round((angle + 360) % 360) };
  }
  const gap = (a, b) => delta(a, b) - radius(a) - radius(b);
  function pairs(l) {
    const pairs = [];
    for (const [i, a] of (l.gears ?? []).entries())
      for (let k = 0; k < i; k++) {
        const b = l.gears[k];
        if (!a.rack && !b.rack && Math.abs(gap(a, b)) < 1e-7) pairs.push([a, b]);
      }
    return pairs;
  }
  function snap(l, g, p, tolerance, mate) {
    let parent = mate;
    if (!mate) {
      for (const other of l.gears ?? []) {
        if (other.id === g.id || other.rack || g.rack) continue;
        const d = Math.abs(gap({ ...g, x: p.x, y: p.y }, other));
        if (d < tolerance) { parent = other; tolerance = d; }
      }
    }
    if (!parent) return { x: p.x, y: p.y };
    let angle = Math.atan2(p.y - parent.y, p.x - parent.x);
    const nearest = Math.round(angle * 2 / Math.PI) * Math.PI / 2;
    if (Math.abs(nearest - angle) < 0.07) angle = nearest;
    const d = radius(g) + radius(parent);
    return { x: parent.x + d * Math.cos(angle), y: parent.y + d * Math.sin(angle) };
  }
  // Change the pitch radius without breaking a train. Hold a powered shaft
  // in place if there is one. In an open train the directions between all
  // adjacent axes stay unchanged, including the branches beyond the edit.
  function resize(l, gear, teeth, motors = []) {
    if (gear.teeth === teeth) return true;
    const mesh = pairs(l);
    const graph = new Map(l.gears.map((g) => [g, []]));
    for (const [a, b] of mesh) {
      graph.get(a).push(b);
      graph.get(b).push(a);
    }
    const train = new Set([gear]);
    for (const a of train) for (const b of graph.get(a)) train.add(b);
    const root = [...train].find((g) => motors.some((m) => m.target === g.id)) ?? graph.get(gear)[0] ?? gear;
    const nodes = new Map([[root, { x: root.x, y: root.y }]]);
    const size = (g) => g === gear ? radius({ teeth }) : radius(g);
    for (const [a, p] of nodes) for (const b of graph.get(a)) {
      if (nodes.has(b)) continue;
      const scale = (size(a) + size(b)) / delta(a, b);
      nodes.set(b, { x: p.x + scale * (b.x - a.x), y: p.y + scale * (b.y - a.y) });
    }
    // A closed loop also has contacts outside the spanning tree. Project
    // those distances together, keeping the original layout if it cannot fit.
    const contacts = mesh.filter(([a]) => train.has(a));
    if (contacts.length >= nodes.size) {
      for (let i = 0; i < 100; i++) {
        let residual = 0;
        for (const [a, b] of contacts) {
          const p = nodes.get(a), q = nodes.get(b), d = delta(p, q);
          if (d < 1e-8) return false;
          const error = d - size(a) - size(b);
          residual = Math.max(residual, Math.abs(error));
          const k = error / d * (a === root || b === root ? 1 : 0.5);
          const dx = (q.x - p.x) * k, dy = (q.y - p.y) * k;
          if (a !== root) { p.x += dx; p.y += dy; }
          if (b !== root) { q.x -= dx; q.y -= dy; }
        }
        if (residual < 1e-9) break;
      }
      if (contacts.some(([a, b]) => Math.abs(delta(nodes.get(a), nodes.get(b)) - size(a) - size(b)) > 1e-7)) return false;
    }
    gear.teeth = teeth;
    for (const [g, p] of nodes) Object.assign(g, p);
    return true;
  }
  // Set the decorative tooth phase once per train, without changing any
  // crank's starting angle. Opposite faces show one root for each tooth.
  function phases(l) {
    const mesh = pairs(l), turns = new Map();
    function visit(a, sign, phase) {
      const prior = turns.get(a.id);
      if (prior) return prior.sign === sign;
      turns.set(a.id, { sign, phase });
      for (const pair of mesh) {
        if (!pair.includes(a)) continue;
        const b = pair[0] === a ? pair[1] : pair[0];
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        const next = angle + Math.PI - (Math.PI - (angle - phase) * a.teeth) / b.teeth;
        if (!visit(b, -sign, next)) return false;
      }
      return true;
    }
    for (const g of l.gears ?? []) if (!turns.has(g.id) && !visit(g, 1, 0)) return;
    return turns;
  }
  function issue(l) {
    if (!l.gears?.length) return '';
    for (const [i, a] of l.gears.entries()) {
      if (!Number.isInteger(a.teeth) || a.teeth < 8 || a.teeth > 72 || !(a.mass >= 0.1 && a.mass <= 50) ||
          !Number.isFinite(a.x + a.y)) return '기어의 잇수와 질량, 위치를 확인하세요.';
      if (!l.plan && a.y - radius(a) < -Physics.radius - 1e-7) return '기어를 지면 위에 놓으세요.';
      for (let k = 0; k < i; k++)
        if (!a.rack && !l.gears[k].rack && gap(a, l.gears[k]) < -1e-7)
          return '기어가 겹칩니다. 두 테두리가 닿게 놓으세요.';
    }
    if (!phases(l)) return '기어가 서로 역방향으로 물려 돌아갈 수 없습니다.';
    return '';
  }
  // A captured rolling wheel on a horizontal rack. The guide supplies the
  // vertical reaction. No slip at the pitch line gives x - x0 + Rθ = 0.
  class Rack extends planck.Joint {
    constructor(terrain, body, g) {
      super({ collideConnected: true }, terrain, body);
      this.m_type = 'lab-rack';
      this.body = body;
      this.g = g;
      this.r = radius(g);
      this.mass = 1 / (body.m_invMass + this.r ** 2 * body.m_invI);
      this.motor = false;
    }
    enableMotor(on) { this.motor = on; }
    isMotorEnabled() { return this.motor; }
    setMaxMotorTorque(torque) { this.torque = torque; }
    setMotorSpeed(speed) { this.speed = speed; }
    getMotorTorque(hz) { return this.impulse * hz; }
    getJointSpeed() { return this.body.getAngularVelocity(); }
    getJointAngle() { return this.body.getAngle(); }
    initVelocityConstraints() { this.impulse = 0; }
    solveVelocityConstraints(step) {
      const b = this.body, v = b.c_velocity;
      if (this.motor) {
        const limit = this.torque * step.dt, old = this.impulse;
        this.impulse = clamp(old + (this.speed - v.w) / b.m_invI, -limit, limit);
        v.w += (this.impulse - old) * b.m_invI;
      }
      const j = -this.mass * (v.v.x + this.r * v.w);
      v.v.x += b.m_invMass * j;
      v.v.y = 0;
      v.w += b.m_invI * j * this.r;
    }
    solvePositionConstraints() {
      const b = this.body, p = b.c_position;
      const error = p.c.x - this.g.x + this.r * p.a, j = -this.mass * error;
      const vertical = p.c.y - this.g.y;
      p.c.x += b.m_invMass * j;
      p.c.y = this.g.y;
      p.a += b.m_invI * j * this.r;
      return Math.max(Math.abs(error), Math.abs(vertical)) < planck.Settings.linearSlop;
    }
  }
  function create(engine, terrain, l, state) {
    const gears = new Map();
    for (const g of l.gears ?? []) {
      const center = new planck.Vec2(g.x, g.y);
      const body = engine.createDynamicBody({ position: center, gravityScale: 0 });
      body.setMassData({ mass: g.mass, I: inertia(g), center: new planck.Vec2() });
      const joint = engine.createJoint(g.rack ? new Rack(terrain, body, g)
        : new planck.RevoluteJoint({ collideConnected: true }, terrain, body, center));
      gears.set(g.id, { g, body, joint });
    }
    for (const [a, b] of pairs(l)) {
      const left = gears.get(a.id), right = gears.get(b.id);
      // Planck constrains angle1 + ratio * angle2 to its initial value.
      engine.createJoint(new planck.GearJoint({
        joint1: left.joint, joint2: right.joint, ratio: b.teeth / a.teeth,
      }, left.body, right.body));
    }
    function read() {
      const values = {};
      for (const [id, { body, g }] of gears)
        values[id] = { turn: body.getAngle(), speed: body.getAngularVelocity(), travel: body.getPosition().x - g.x };
      state.gears = values;
    }
    if (gears.size) read();
    return { gears, read };
  }
  return { radius, inertia, get, add, point, offset, pin, pairs, snap, resize, phases, issue, create };
})();
