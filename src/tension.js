// A single massless, inextensible rope may run over several fixed ideal
// or moving pulleys. Its one inequality is the sum of free spans and contact arcs <= L.
// The derivative at each end is just the outward unit tangent: the change
// in the tangent point cancels the corresponding change in wrapped length.
// Solve inside Planck 1.5.1's joint iterations, alongside motors and contacts.
const Tension = (() => {
  const R = Rigging;
  function anchor(end) {
    const { body, offset } = end;
    if (body.isStatic()) return body.getWorldPoint(offset);
    const { c, a } = body.c_position;
    const local = body.m_sweep.localCenter;
    const x = offset.x - local.x, y = offset.y - local.y;
    const cos = Math.cos(a), sin = Math.sin(a);
    const rx = cos * x - sin * y, ry = sin * x + cos * y;
    return { x: c.x + rx, y: c.y + ry, rx, ry };
  }
  // A Planck island is built from pairwise links. Connect any additional
  // dynamic bodies to the same island without adding a second constraint.
  class Member extends planck.Joint {
    constructor(a, b) {
      super({ collideConnected: true }, a, b);
    }
    initVelocityConstraints() {}
    solveVelocityConstraints() {}
    solvePositionConstraints() { return true; }
  }
  function rims(c, read) {
    return c.hubs.length ? c.spec.wheels.map((w, i) => c.hubs[i] ? { ...w, ...read(c.hubs[i]) } : w) : c.spec.wheels;
  }
  class Cord extends planck.Joint {
    constructor(a, b, cord) {
      super({ collideConnected: true }, a, b);
      this.m_type = 'lab-rope';
      this.cord = cord;
      this.turns = cord.turns ?? cord.spec.initial.turns;
      this.impulse = 0;
    }
    geometry() {
      const c = this.cord;
      const a = anchor(c.a), b = anchor(c.b);
      const wheels = rims(c, anchor);
      const path = R.path(a, b, wheels, this.turns);
      this.turns = path.turns;
      const first = path.spans[0], last = path.spans.at(-1);
      // Sum contributions on the same body before computing effective mass.
      // At a moving pulley, tension acts along BOTH outgoing strands.
      this.rows = [];
      const add = (end, p, x, y) => {
        if (!end || end.body.isStatic()) return;
        const body = end.body;
        let r = this.rows.find((r) => r.body === body);
        if (!r) this.rows.push(r = { body, x: 0, y: 0, spin: 0 });
        r.x += x;
        r.y += y;
        r.spin += p.rx * y - p.ry * x;
      };
      add(c.a, a, -first.u, -first.v);
      add(c.b, b, last.u, last.v);
      for (const [i, k] of path.active.entries()) {
        const u = path.spans[i], v = path.spans[i + 1];
        add(c.hubs[k], wheels[k], u.u - v.u, u.v - v.v);
      }
      let inverse = 0;
      for (const r of this.rows)
        inverse += r.body.m_invMass * (r.x * r.x + r.y * r.y) + r.body.m_invI * r.spin * r.spin;
      this.mass = inverse > 1e-12 ? 1 / inverse : 0;
      this.gap = c.spec.length - path.length;
    }
    pull(impulse) {
      for (const { body, x, y, spin } of this.rows) {
        const v = body.c_velocity;
        v.v.x -= impulse * body.m_invMass * x;
        v.v.y -= impulse * body.m_invMass * y;
        v.w -= impulse * body.m_invI * spin;
      }
    }
    initVelocityConstraints(step) {
      this.geometry();
      this.impulse = step.warmStarting && this.mass ? this.impulse * step.dtRatio : 0;
      this.pull(this.impulse);
    }
    solveVelocityConstraints(step) {
      let rate = -Math.max(0, this.gap) * step.inv_dt;
      for (const { body, x, y, spin } of this.rows) {
        const { v, w } = body.c_velocity;
        rate += v.x * x + v.y * y + w * spin;
      }
      const before = this.impulse;
      this.impulse = Math.max(0, before + this.mass * rate);
      this.pull(this.impulse - before);
    }
    solvePositionConstraints() {
      this.geometry();
      if (this.gap >= 0) return true;
      const fix = this.mass * Math.min(0.2, -this.gap);
      for (const { body, x, y, spin } of this.rows) {
        const p = body.c_position;
        p.c.x -= fix * body.m_invMass * x;
        p.c.y -= fix * body.m_invMass * y;
        p.a -= fix * body.m_invI * spin;
      }
      return -this.gap < planck.Settings.linearSlop;
    }
  }

  function create(engine, terrain, l, world, set, devices, state) {
    const cords = l.links.filter((j) => j.kind === 'rope').map((j) => {
      const spec = R.design(l, world, j);
      return { j, spec, impulse: 0, travel: Array(spec.wheels.length).fill(0) };
    });
    const mounted = (l.wheels ?? []).filter((w) => w.hub).map((w) => ({ w }));
    const axial = Couplings.create(engine, l, world, state, end);
    if (!cords.length && !mounted.length && !axial) return null;
    function end(ref) {
      if (typeof ref === 'string') return set.byId.get(ref);
      if (ref.gear) {
        const { g, body } = set.gears.get(ref.gear);
        return { body, offset: Gears.offset(g, ref) };
      }
      if (typeof ref.rod === 'number') {
        const dev = devices.lines.get(ref.rod);
        if (!dev || dev.bend) return;
        const offset = dev.kind === 'rod'
          ? new planck.Vec2((2 * ref.t - 1) * dev.half, 0)
          : R.point(l, world, ref);
        return { body: dev.base, offset };
      }
      const bar = set.rods.find((o) => o.joint.id === ref.rod);
      const { midpoint, tilt, half, base } = bar, x = (2 * ref.t - 1) * half;
      return { body: base, offset: new planck.Vec2(midpoint.x + Math.cos(tilt) * x, midpoint.y + Math.sin(tilt) * x) };
    }
    // A live edit can replace just one participant. Remove every associated
    // graph edge before destroying it, even if the main constraint happens
    // to connect two bodies that will remain in the drawing.
    function drop(body) {
      axial?.drop(body);
      for (const c of cords) {
        if (!c.members?.some((e) => e?.body === body)) continue;
        c.turns = c.joint?.turns;
        for (const j of c.joints) engine.destroyJoint(j);
        c.members = c.joint = null;
      }
      for (const item of mounted) if (item.body === body) item.body = null;
    }
    function sync() {
      axial?.sync();
      for (const item of mounted) {
        if (item.body) continue;
        const anchor = end(item.w.hub);
        if (!anchor) continue;
        item.body = anchor.body;
        // Ideal, massless sheave on the chosen body's axle. The rim is a
        // real collision surface but adds no mass or moment of inertia.
        item.body.createFixture(new planck.Circle(anchor.offset, item.w.r), {
          filterCategoryBits: 4, filterMaskBits: 7, friction: 0, userData: 'wheel',
        });
      }
      for (const c of cords) {
        c.impulse = 0;
        if (c.members) continue;
        c.a = end(c.j.a);
        c.b = end(c.j.b);
        c.hubs = c.spec.wheels.map((w) => w.hub ? end(w.hub) : null);
        if (!c.a || !c.b || c.spec.wheels.some((w, i) => w.hub && !c.hubs[i])) continue;
        c.members = [c.a, c.b, ...c.hubs];
        c.joints = [];
        const bodies = [...new Set(c.members.filter((e) => e?.body.isDynamic()).map((e) => e.body))];
        if (!bodies.length || (c.a.body === c.b.body && !c.spec.wheels.length)) continue;
        c.joint = engine.createJoint(new Cord(bodies[0], bodies[1] ?? terrain, c));
        c.joints.push(c.joint);
        for (const body of bodies.slice(2))
          c.joints.push(engine.createJoint(new Member(bodies[0], body)));
      }
    }
    function collect() {
      axial?.collect();
      for (const c of cords) if (c.joint) c.impulse += c.joint.impulse;
    }
    function read(dt) {
      axial?.read(dt);
      if (!cords.length) return;
      const readings = {};
      for (const c of cords) {
        if (!c.members) continue;
        const position = (e) => e.body.getWorldPoint(e.offset);
        const velocity = (e) => e.body.getLinearVelocityFromLocalPoint(e.offset);
        const along = (v, span) => v.x * span.u + v.y * span.v;
        const path = R.path(position(c.a), position(c.b), rims(c, position), c.joint?.turns);
        const { length } = c.spec;
        const slack = Math.max(0, length - path.length);
        if (path.active.length && slack < 1e-5) {
          let flow = along(velocity(c.a), path.spans[0]);
          for (const [i, k] of path.active.entries()) {
            const v = c.hubs[k] && velocity(c.hubs[k]);
            const relative = v ? flow - along(v, path.spans[i]) : flow;
            c.travel[k] += dt * relative;
            flow = v ? relative + along(v, path.spans[i + 1]) : relative;
          }
        }
        readings[c.j.id] = { length, slack, tension: c.impulse / dt, turns: path.turns, travel: c.travel.slice() };
      }
      // Poses share immutable readings while the player scrubs the timeline.
      state.cords = readings;
    }
    return { sync, collect, read, drop };
  }
  return { create, anchor };
})();
