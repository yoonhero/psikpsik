// A motor is a removable drive on a revolute joint. The joint belongs to
// the rod. Numeric targets name loose rods; string targets name frame links.
const Motors = (() => {
  const drive = (id, target, spin = 120, torque = 24) => ({ id, target, spin, torque, enabled: true });
  function ratio(a, b, p) {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const f = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy);
    return Math.abs(f - 0.5) < 0.035 ? 0.5 : round(clamp(f, 0, 1));
  }
  function frames(l) {
    return Assembly.groups(l).filter((g) => g.links.length);
  }
  function bearing(l, w, target, state) {
    if (typeof target === 'number') {
      const o = w.lines.find((o) => o.id === target && o.kind === 'rod');
      if (!o || o.pivot == null) return null;
      return Hinges.at(Physics.pose(o, state), o.pivot);
    }
    const gear = Gears.get(l, target);
    if (gear) return Gears.point(l, { gear: target, t: 0, angle: 0 }, state);
    const g = frames(l).find((g) => g.links.some((j) => j.id === target));
    return g && !g.fixed ? g.pivot : null;
  }
  function mounted(l, w, target) {
    const ids =
      typeof target === 'number' || Gears.get(l, target)
        ? [target]
        : (frames(l)
            .find((g) => g.links.some((j) => j.id === target))
            ?.links.map((j) => j.id) ?? []);
    return w.motors.find((m) => ids.includes(m.target));
  }
  function prune(l, w) {
    Hinges.prune(w);
    const occupied = new Set();
    const groups = frames(l);
    w.motors = w.motors.filter((m) => {
      const frame =
        typeof m.target === 'string' ? groups.find((g) => g.links.some((j) => j.id === m.target)) : null;
      const id = frame ?? m.target;
      if (occupied.has(id) || !bearing(l, w, m.target)) return false;
      occupied.add(id);
      return true;
    });
  }
  // The joint solver limits angular acceleration by the available torque.
  // Speed zero is a powered brake. Opening the switch removes that constraint.
  function configure(joint, m) {
    if (!joint) return;
    joint.enableMotor(!!m?.enabled);
    if (!m?.enabled) return;
    joint.setMaxMotorTorque(m.torque);
    joint.setMotorSpeed((m.spin * Math.PI) / 180);
  }
  function read(joint, step) {
    return {
      speed: joint.getJointSpeed(),
      turn: joint.getJointAngle(),
      torque: joint.isMotorEnabled() ? joint.getMotorTorque(1 / step) : 0,
    };
  }
  return { bar: Hinges.bar, drive, ratio, frames, bearing, mounted, prune, configure, read };
})();
