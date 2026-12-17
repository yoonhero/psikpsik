// Two-point, massless elements. The sockets are shared with the rope
// solver, including moving material points and off-centre shaft pins.
const Couplings = (() => {
  const names = { spring: '용수철', damper: '감쇠기', strut: '진자봉' };
  const has = (j) => !!j && Object.hasOwn(names, j.kind);
  const sockets = (j) => [Rigging.tag(j.a), Rigging.tag(j.b)].sort().join('|');
  const fixedSpans = (l) => new Set(l.links.filter((j) => j.kind === 'strut').map(sockets));
  const span = (l, world, j) => {
    const a = Rigging.point(l, world, j.a), b = Rigging.point(l, world, j.b);
    return a && b ? delta(a, b) : undefined;
  };
  function prepare(j, kind, length) {
    const { id, a, b } = j;
    for (const key of Object.keys(j)) delete j[key];
    Object.assign(j, { id, kind, a, b });
    if (kind === 'spring') Object.assign(j, { k: 40, rest: length });
    if (kind === 'damper') j.c = 2;
    if (kind === 'rope') j.slack = 0;
    return j;
  }
  function issue(l, world, j, pairs) {
    const length = span(l, world, j);
    if (!Number.isFinite(length)) return '양 끝을 공, 고정점, 막대나 기어에 이으세요.';
    if (length < 0.01) return '두 끝을 조금 더 떨어뜨려 주세요.';
    if (j.kind === 'spring' && (!(j.k > 0 && j.k <= 2000) || !(j.rest >= 0 && j.rest <= 1e5)))
      return '용수철의 탄성 계수와 자연 길이를 확인하세요.';
    if (j.kind === 'damper' && !(j.c >= 0 && j.c <= 2000)) return '감쇠 계수를 확인하세요.';
    // Several springs with different rest lengths or damping elements at
    // the same sockets are meaningful. A second rigid distance row is not.
    if (j.kind !== 'strut') return '';
    const key = j.kind + '/' + sockets(j);
    if (pairs.has(key)) return '두 점에 이미 ' + names[j.kind] + ' 연결이 있습니다.';
    pairs.add(key);
    return '';
  }

  // A rotating link traverses a chord in a discrete step. Constraining only
  // the instantaneous tangent makes the position solver throw away kinetic
  // energy at each step. Use the second-order change of the squared distance
  // to find the tiny inward component, including both rotating sockets.
  class Strut extends planck.DistanceJoint {
    solveVelocityConstraints(step) {
      const a = this.m_bodyA.c_velocity, b = this.m_bodyB.c_velocity;
      const u = this.m_u, ra = this.m_rA, rb = this.m_rB;
      const x = b.v.x - a.v.x + a.w * ra.y - b.w * rb.y;
      const y = b.v.y - a.v.y - a.w * ra.x + b.w * rb.x;
      const tangent = y * u.x - x * u.y;
      const rate = tangent / this.m_length;
      const bend = a.w * a.w * (u.x * ra.x + u.y * ra.y) - b.w * b.w * (u.x * rb.x + u.y * rb.y);
      // During a sudden impact outside the small-angle regime rely on the
      // underlying distance constraint and its exact position projection.
      const small = step.dt * Math.max(Math.abs(rate), Math.abs(a.w), Math.abs(b.w)) < 0.1;
      this.m_bias = small ? step.dt * 0.5 * (tangent * rate + bend) : 0;
      super.solveVelocityConstraints(step);
    }
    // The velocity of a chord is offset from the instantaneous tangent by
    // half a curvature step. At a meter boundary close that half impulse
    // now and subtract it from the next interval. The two terms telescope
    // across ticks, including changes in the number of substeps.
    centeredImpulse(impulse) {
      const boundary = this.m_mass * this.m_bias;
      const centered = impulse + boundary - (this.previousBoundary ?? 0);
      this.previousBoundary = boundary;
      return centered;
    }
  }
  // Positive force pulls the ends together. Integrate stiffness symplectically
  // at the beginning of each substep. Solve the viscous term implicitly in
  // Planck's contact iterations, so a stiff dashpot cannot reverse motion.
  // lambda = h * [k * (length - rest) + c * J v(new)]
  // v(new) = v(free) - M^-1 J^T lambda. Only axial relative velocity matters.
  class Element extends planck.Joint {
    constructor(a, b, j) {
      super({ collideConnected: true }, a.body, b.body);
      this.m_type = 'lab-' + j.kind;
      this.a = a;
      this.b = b;
      this.j = j;
      this.x = 1;
      this.y = 0;
    }
    initVelocityConstraints(step) {
      const a = this.a.body, b = this.b.body;
      const u = Tension.anchor(this.a), v = Tension.anchor(this.b);
      const x = v.x - u.x, y = v.y - u.y;
      const len = Math.sqrt(x * x + y * y);
      if (len > 1e-10) {
        this.x = x / len;
        this.y = y / len;
      }
      this.ra = a.isStatic() ? 0 : u.rx * this.y - u.ry * this.x;
      this.rb = b.isStatic() ? 0 : v.rx * this.y - v.ry * this.x;
      if (this.j.kind === 'spring') {
        this.pull(this.impulse = step.dt * this.j.k * (len - this.j.rest));
        return;
      }
      const inv = a.m_invMass + b.m_invMass + a.m_invI * this.ra ** 2 + b.m_invI * this.rb ** 2;
      this.hc = step.dt * this.j.c;
      this.factor = 1 / (1 + this.hc * inv);
      this.impulse = 0;
    }
    pull(f) {
      const a = this.a.body, b = this.b.body;
      const u = a.c_velocity, v = b.c_velocity;
      u.v.x += f * a.m_invMass * this.x;
      u.v.y += f * a.m_invMass * this.y;
      u.w += f * a.m_invI * this.ra;
      v.v.x -= f * b.m_invMass * this.x;
      v.v.y -= f * b.m_invMass * this.y;
      v.w -= f * b.m_invI * this.rb;
    }
    solveVelocityConstraints() {
      if (!this.hc) return;
      const a = this.a.body.c_velocity, b = this.b.body.c_velocity;
      const rate = (b.v.x - a.v.x) * this.x + (b.v.y - a.v.y) * this.y + b.w * this.rb - a.w * this.ra;
      const f = (this.hc * rate - this.impulse) * this.factor;
      this.impulse += f;
      this.pull(f);
    }
    solvePositionConstraints() { return true; }
  }
  function create(engine, l, world, state, end) {
    const fixed = fixedSpans(l);
    const elements = l.links.filter(has).map((j) => ({ j, length: span(l, world, j), fixed: fixed.has(sockets(j)) }));
    if (!elements.length) return;
    function sync() {
      for (const e of elements) {
        e.impulse = 0;
        if (e.a && e.b) continue;
        const a = e.a = end(e.j.a), b = e.b = end(e.j.b);
        if (!a || !b || a.body === b.body || (a.body.isStatic() && b.body.isStatic())) continue;
        // A parallel strut eliminates the dashpot's only degree of freedom.
        // A preloaded spring on the same sockets still exerts its axial load.
        if (e.fixed && e.j.kind === 'damper') continue;
        // A strut has two freely turning ends, unlike a rigid welded frame.
        e.joint = engine.createJoint(e.j.kind === 'strut' ? new Strut({
          collideConnected: true, localAnchorA: a.offset, localAnchorB: b.offset, length: e.length,
        }, a.body, b.body) : new Element(a, b, e.j));
      }
    }
    function drop(body) {
      for (const e of elements) {
        if (e.a?.body !== body && e.b?.body !== body) continue;
        if (e.joint) engine.destroyJoint(e.joint);
        e.a = e.b = e.joint = null;
      }
    }
    function collect() {
      for (const e of elements)
        if (e.joint && e.j.kind === 'strut') e.impulse -= e.joint.m_impulse;
    }
    function read(dt) {
      const values = {};
      for (const { j, a, b, impulse, fixed, joint } of elements) {
        if (!a || !b) continue;
        const p = a.body.getWorldPoint(a.offset), q = b.body.getWorldPoint(b.offset);
        const va = a.body.getLinearVelocityFromLocalPoint(a.offset);
        const vb = b.body.getLinearVelocityFromLocalPoint(b.offset);
        const length = delta(p, q);
        const rate = fixed || length < 1e-10 ? 0 : ((vb.x - va.x) * (q.x - p.x) + (vb.y - va.y) * (q.y - p.y)) / length;
        const force = j.kind === 'spring' ? j.k * (length - j.rest) : j.kind === 'damper' ? j.c * rate :
          joint ? joint.centeredImpulse(impulse) / dt : 0;
        values[j.id] = { length, rate, force };
      }
      state.axial = values;
    }
    return { sync, drop, collect, read };
  }
  return { names, has, span, sockets, fixedSpans, prepare, issue, create };
})();
