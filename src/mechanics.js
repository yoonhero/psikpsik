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

  function assemble(engine, terrain, q, l, state, radius) {
    const subjects = [],
      rods = [],
      frames = [],
      byId = new Map(),
      fixtures = new Map();
    const poses = [state, ...state.others];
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
          if (links.length) p.omega = body.getAngularVelocity();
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
    for (const b of l.balls) subjects.push(byId.get(b.id));
    for (const item of subjects) item.read();
    for (const p of l.pins) byId.set(p.id, { body: terrain, offset: new Vec2(p.x, p.y) });
    for (const j of l.links) {
      const a = byId.get(j.a),
        b = byId.get(j.b);
      if (j.kind === 'rope' && a.body !== b.body && !(a.body.isStatic() && b.body.isStatic())) {
        const length = delta(...Assembly.ends(l, j)) + j.slack;
        engine.createJoint(
          new planck.RopeJoint({
            bodyA: a.body,
            bodyB: b.body,
            localAnchorA: a.offset,
            localAnchorB: b.offset,
            maxLength: length,
            collideConnected: true,
          }),
        );
      }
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
    return { a, b, rods, frames, subjects, byId, fixtures, drive, brake, measure };
  }
  return { slope, ideal, assemble };
})();
