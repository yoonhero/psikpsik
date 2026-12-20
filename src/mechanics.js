// Dimensions shared by the ink, hit test and the rigid-body solver.
// Points are expressed in metres. y=0 is the centre of a ball on the floor.
const Mechanics = (() => {
  const { Vec2, Circle, RevoluteJoint, PrismaticJoint, PulleyJoint, Polygon } = planck;

  function slope(q, radius) {
    const a = (q.slope * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a);
    const x = q.peak?.x ?? q.spawn.x - radius * s - 1.4 * c,
      y = q.peak?.y ?? q.spawn.y - radius * c + 1.4 * s;
    const length = (y + radius) / s;
    return {
      x,
      y,
      c,
      s,
      length,
      end: x + c * length,
      along: (p) => (p.x - x) * c - (p.y - y) * s,
      above: (p) => (p.x - x) * s + (p.y - y) * c,
      shape: () => new Polygon([new Vec2(x, y), new Vec2(x, -radius), new Vec2(x + c * length, -radius)]),
    };
  }
  const arm = (p, o) => Math.hypot(p.x - o.x, p.y - o.y);
  // Constrain one material point to a line. Leave the axial displacement
  // and any rotation of its parent frame completely unconstrained.
  class Guide extends planck.Joint {
    constructor(terrain, item, x, y) {
      super({ collideConnected: true }, terrain, item.body);
      this.m_type = 'lab-guide';
      this.item = item;
      this.x = -y;
      this.y = x;
      const p = item.center();
      this.origin = this.x * p.x + this.y * p.y;
    }
    geometry() {
      const p = Tension.anchor(this.item), b = this.item.body;
      this.r = p.rx * this.y - p.ry * this.x;
      this.mass = 1 / (b.m_invMass + b.m_invI * this.r ** 2);
      return this.x * p.x + this.y * p.y - this.origin;
    }
    initVelocityConstraints() { this.geometry(); }
    solveVelocityConstraints() {
      const b = this.item.body, s = b.c_velocity;
      const j = -this.mass * (this.x * s.v.x + this.y * s.v.y + this.r * s.w);
      s.v.x += b.m_invMass * j * this.x;
      s.v.y += b.m_invMass * j * this.y;
      s.w += b.m_invI * j * this.r;
    }
    solvePositionConstraints() {
      const b = this.item.body, p = b.c_position;
      const error = this.geometry(), j = -this.mass * error;
      p.c.x += b.m_invMass * j * this.x;
      p.c.y += b.m_invMass * j * this.y;
      p.a += b.m_invI * j * this.r;
      return Math.abs(error) < planck.Settings.linearSlop;
    }
  }
  // Separate solution on paper. No devices, integration or recorded answer indices.
  function ideal(q) {
    const { m, v, h, n = 1, kind, g = 10, duration: t, second: b, pivot: o } = q;
    const fall = Math.sqrt((2 * h) / g);
    switch (kind) {
      case 'collision':
        return (2 * m * v) / (m + b.m);
      case 'transfer':
        return ((2 * m * v) / (m + b.m)) * fall;
      case 'pulley':
        return (Math.abs(m - b.m) * g * t * t) / (2 * (m + b.m));
      case 'orbit':
        return (3.14 * arm(q.spawn, o)) / v;
      case 'torque': {
        const r = arm(q.spawn, o);
        return (q.force * r * t) / (m * r * r + b.m * arm(b, o) ** 2);
      }
      case 'incline':
        return Math.round(g * t * Math.sin((q.slope * Math.PI) / 180) * 100) / 100;
      case 'pendulum':
        return Math.sqrt(2 * g * arm(q.spawn, o));
      case 'time':
        return 6 / v + fall * (2 * n - 1);
      case 'range':
        return v * fall * (2 * n - 1);
    }
  }

  // Fixed-axis harmonic excitation. The optional magnetic field is uniform,
  // perpendicular to the page (+B towards the reader). It does no work.
  const amplitude = (drive, t) =>
    drive.force * Math.cos(2 * Math.PI * drive.hz * t + drive.phase * Math.PI / 180);
  const inside = (box, p) => !box || (p.x >= box.x && p.x <= box.x + box.width &&
    p.y >= box.y && p.y <= box.y + box.height);
  function induction(l, p) {
    return l.induction && inside(l.fieldBox, p) ? l.induction : 0;
  }
  // Fraction of the free-flight segment inside a rectangular uniform field.
  // Clip entry and exit separately so even a strip crossed within one
  // substep has the right exposure. Positions are the centres of charge.
  function exposure(box, p, v, h) {
    if (!box) return 1;
    let start = 0, end = 1;
    for (const axis of ['x', 'y']) {
      const span = axis === 'x' ? box.width : box.height;
      const a = box[axis] - p[axis], b = a + span, d = v[axis] * h;
      if (!d) {
        if (a > 0 || b < 0) return 0;
        continue;
      }
      start = Math.max(start, (d > 0 ? a : b) / d);
      end = Math.min(end, (d > 0 ? b : a) / d);
      if (end <= start) return 0;
    }
    return end - start;
  }
  // Instantaneous applied loads for the arrows and meters. A guide may
  // supply a balancing reaction. Only loads() integrates the motion.
  function loadVector(l, b, p, t, out) {
    if (b?.driveForce?.force) {
      const f = amplitude(b.driveForce, t);
      const [x, y] = Physics.axis(b.driveForce.angle);
      out.fx += f * x;
      out.fy += f * y;
      out.drive = true;
    }
    const qB = b?.charge * induction(l, p);
    if (qB) {
      out.fx += qB * p.vy;
      out.fy -= qB * p.vx;
      out.magnetic = true;
    }
    return out;
  }
  function loads(l, byId) {
    const active = [];
    let rate = 0;
    for (const b of l.balls) {
      const qB = (b.charge || 0) * (l.induction || 0), drive = b.driveForce;
      if (!qB && !drive?.force) continue;
      const item = byId.get(b.id);
      if (item.body.isStatic()) continue;
      const [x, y] = Physics.axis(drive?.angle ?? 0);
      // The component perpendicular to an ideal slide is a support reaction.
      active.push({ item, drive, x, y, qB: b.guide == null ? qB : 0 });
      rate = Math.max(rate, Math.abs(qB) / b.m, (drive?.hz || 0) * 2 * Math.PI);
    }
    if (!active.length) return;
    function apply(t, h) {
      for (const { item, drive, x, y, qB } of active) {
        const body = item.body, p = item.center();
        if (drive?.force) {
          const force = amplitude(drive, t + h / 2);
          body.applyForce(new Vec2(force * x, force * y), p, true);
        }
        if (!qB) continue;
        // Implicit midpoint applied to the point velocity v, including spin.
        // K maps a point impulse to the velocity change there. Solve the 2x2
        // system J = h q B (v + KJ / 2) × z, rather than injecting energy
        // by applying a transverse force at the start-of-step velocity.
        const c = body.getWorldCenter(), rx = p.x - c.x, ry = p.y - c.y;
        const m = body.m_invMass, i = body.m_invI, v = item.velocity();
        const xx = m + i * ry * ry, yy = m + i * rx * rx, xy = -i * rx * ry;
        const a = 0.5 * h * qB * exposure(l.fieldBox, p, v, h);
        if (!a) continue;
        const f = 2 * a / (1 + a * a * (xx * yy - xy * xy));
        body.applyLinearImpulse(new Vec2(f * ((1 + a * xy) * v.y - a * yy * v.x),
          -f * ((1 - a * xy) * v.x + a * xx * v.y)), p, true);
      }
    }
    return { apply, rate };
  }
  function assemble(engine, terrain, q, l, state, radius) {
    const subjects = [],
      rods = [],
      frames = [],
      byId = new Map(),
      fixtures = new Map();
    const poses = [state, ...state.others];
    const { gears, read: readGears } = Gears.create(engine, terrain, l, state);
    const local = (point, c) => new Vec2(point.x - c.x, point.y - c.y);
    for (const group of Assembly.groups(l)) {
      const { center, mass, inertia, pivot, fixed, balls, links } = group;
      const pin = new Vec2(center.x, center.y);
      const options = { position: pin, fixedRotation: !links.length, gravityScale: pivot ? 0 : 1 };
      const body = fixed ? engine.createBody(options) : engine.createDynamicBody(options);
      const hinge =
        !fixed && pivot
          ? engine.createJoint(new RevoluteJoint({ collideConnected: true }, terrain, body, pin))
          : null;
      const resistance = hinge
        ? engine.createJoint(new planck.FrictionJoint({ collideConnected: true }, terrain, body, pin))
        : null;
      const frame = { body, hinge, resistance, links, center, brake: 0 };
      if (hinge) frames.push(frame);
      let px = 0,
        py = 0,
        L = 0;
      for (const b of balls) {
        const p = poses.find((s) => s.id === b.id);
        const offset = local(b, center);
        px += b.m * p.vx;
        py += b.m * p.vy;
        L += b.m * (offset.x * p.vy - offset.y * p.vx);
        const fixture = body.createFixture(new Circle(offset, radius), {
          userData: 'ball',
          density: links.length ? 0 : b.m / (Math.PI * radius * radius),
          friction: 0,
          filterCategoryBits: 1,
          filterMaskBits: 7,
        });
        const position = () => (links.length ? body.getWorldPoint(offset) : body.getPosition());
        const velocity = () =>
          links.length ? body.getLinearVelocityFromLocalPoint(offset) : body.getLinearVelocity();
        function read() {
          const x = position(),
            v = velocity();
          p.x = x.x;
          p.y = x.y;
          p.vx = v.x;
          p.vy = v.y;
          if (links.length) {
            p.omega = body.getAngularVelocity();
            if (q.free) p.frameTurn = body.getAngle();
          }
        }
        const item = {
          id: b.id,
          p,
          m: b.m,
          body,
          fixture,
          offset,
          frame,
          center: position,
          velocity,
          read,
          drive: b.drive,
          restitution: b.restitution ?? l.restitution,
        };
        if (l.plan && !fixed && !hinge) {
          item.friction = engine.createJoint(
            new planck.FrictionJoint({ collideConnected: true }, terrain, body, b),
          );
        }
        byId.set(b.id, item);
        fixtures.set(fixture, item);
      }
      for (const j of links) {
        const [a, b] = Assembly.ends(l, j);
        const shape = Assembly.bar(local(a, center), local(b, center), j.width);
        const fixture = body.createFixture(shape.shape(), {
          userData: 'rod',
          filterCategoryBits: 4,
          filterMaskBits: 7,
          friction: 0,
        });
        const item = {
          rod: true,
          joint: j,
          fixture,
          base: body,
          half: shape.half,
          midpoint: shape.mid,
          tilt: shape.angle,
          center: () => body.getWorldPoint(shape.mid),
          velocity: () => body.getLinearVelocityFromLocalPoint(shape.mid),
        };
        fixtures.set(fixture, item);
        rods.push(item);
      }
      if (!fixed) {
        // Resolve arbitrary initial velocity vectors into translation and spin.
        // A pin removes the translational degree of freedom.
        if (links.length) body.setMassData({ mass, I: inertia, center: new Vec2() });
        if (!pivot) body.setLinearVelocity(new Vec2(px / mass, py / mass));
        if (inertia) body.setAngularVelocity(L / inertia);
      }
      if (links.length && balls.includes(l.balls[0])) {
        state.turn = 0;
        state.angularSpeed = body.getAngularVelocity();
        state.inertia = inertia;
      }
    }
    for (const b of l.balls) {
      const item = byId.get(b.id);
      subjects.push(item);
      if (item.body.isStatic()) continue;
      if (b.guide != null) {
        // A frictionless slider constrains only the centre of this mass,
        // even when a frame swings about it. No axial suspension or motor.
        const [x, y] = Physics.axis(b.guide);
        engine.createJoint(new Guide(terrain, item, x, y));
        if (!item.frame.links.length) {
          const speed = item.p.vx * x + item.p.vy * y;
          item.body.setLinearVelocity(new Vec2(speed * x, speed * y));
        }
      }
      if (b.mount?.gear) {
        const { g, body } = gears.get(b.mount.gear);
        engine.createJoint(new RevoluteJoint({
          localAnchorA: Gears.offset(g, b.mount), localAnchorB: item.offset, collideConnected: false,
        }, body, item.body));
      }
    }
    for (const item of subjects) item.read();
    for (const p of l.pins) byId.set(p.id, { body: terrain, offset: new Vec2(p.x, p.y) });
    for (const j of l.links) {
      const a = byId.get(j.a),
        b = byId.get(j.b);
      if (j.kind === 'pulley') {
        const w = Assembly.wheel(l, j),
          gap = Math.sqrt((w.r + radius) ** 2 - w.r ** 2);
        for (const item of [a, b]) {
          // The vertical guide ends at the local surface, not the tangent
          // through the first ball. Outside the globe the other weight
          // reaching the wheel is the only limit on downward travel.
          let lower = -item.p.y;
          if (state.planet) {
            const y = Orbit.surface(state.planet, item.p.x, radius);
            const other = item === a ? b : a;
            lower = y <= item.p.y + 1e-9 && Number.isFinite(y)
              ? y - item.p.y
              : other.p.y - (w.y - gap);
          }
          engine.createJoint(
            new PrismaticJoint(
              {
                enableLimit: true,
                collideConnected: true,
                lowerTranslation: lower,
                upperTranslation: w.y - item.p.y - gap,
              },
              terrain,
              item.body,
              item.center(),
              new Vec2(0, 1),
            ),
          );
        }
        engine.createJoint(
          new PulleyJoint(
            {},
            a.body,
            b.body,
            new Vec2(a.p.x, w.y),
            new Vec2(b.p.x, w.y),
            a.center(),
            b.center(),
            1,
          ),
        );
      }
    }
    function drive(item, mu) {
      const { p, m, body, frame, offset, friction } = item;
      if (frame.hinge && !state.planet && !l.plan && l.g) body.applyForce(new Vec2(0, -m * l.g), item.center(), true);
      if (item.drive) {
        const c = body.getPosition(),
          r = Math.hypot(offset.x, offset.y);
        if (r)
          body.applyForce(
            new Vec2((item.drive * (c.y - p.y)) / r, (item.drive * (p.x - c.x)) / r),
            item.center(),
            true,
          );
      }
      const limit = mu * m * (l.normalG ?? 10);
      if (frame.hinge && limit) frame.brake += limit * Math.hypot(offset.x, offset.y);
      if (friction) friction.setMaxForce(limit);
    }
    function brake() {
      for (const f of frames) {
        f.resistance.setMaxTorque(f.brake);
        f.brake = 0;
      }
    }
    const [a, b] = subjects;
    const rotor = state.inertia !== undefined ? a.body : null;

    function measure(dt) {
      if (rotor) {
        const previous = state.turn;
        const now = (state.turn = rotor.getAngle());
        state.angularSpeed = rotor.getAngularVelocity();
        if (q.free) return;
        const goal =
          q.kind === 'orbit'
            ? Math.PI
            : q.kind === 'pendulum'
              ? now >= 0
                ? Math.PI / 2
                : (3 * Math.PI) / 2
              : Infinity;
        if (Math.abs(now) >= goal) {
          state.t -= (dt * (Math.abs(now) - goal)) / Math.abs(now - previous);
          state.value = q.kind === 'orbit' ? state.t : Math.hypot(state.vx, state.vy);
          state.done = true;
        }
      }
      if (!q.duration || state.t < q.duration - 1e-9) return;
      state.t = q.duration;
      if (q.kind === 'collision') state.value = Math.hypot(b.p.vx, b.p.vy);
      if (q.kind === 'pulley') state.value = Math.abs(state.y - q.spawn.y);
      if (q.kind === 'torque') state.value = Math.abs(state.angularSpeed);
      if (q.kind === 'incline') state.value = Math.hypot(state.vx, state.vy);
      state.done = true;
    }
    return { a, b, rods, frames, subjects, byId, fixtures, drive, brake, measure, gears, readGears,
      excitation: loads(l, byId) };
  }
  return { slope, ideal, assemble, amplitude, loadVector, induction };
})();
