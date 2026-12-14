// A motor is a removable drive on a revolute joint. The joint belongs to
// the rod. Numeric targets name loose rods; string targets name frame links.
const Motors = (() => {
  const bar = (id, a, b) => ({
    id,
    kind: 'rod',
    x1: a.x,
    y1: a.y,
    x2: b.x,
    y2: b.y,
    mass: 1,
    mu: 0,
    e: 0.55,
  });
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
  function bearing(l, w, target) {
    if (typeof target === 'number') {
      const o = w.lines.find((o) => o.id === target && o.kind === 'rod');
      if (!o || o.pivot == null) return null;
      return Assembly.between(...Objects.ends(o), o.pivot);
    }
    const g = frames(l).find((g) => g.links.some((j) => j.id === target));
    return g && !g.fixed ? g.pivot : null;
  }
  function mounted(l, w, target) {
    const ids =
      typeof target === 'number'
        ? [target]
        : (frames(l)
            .find((g) => g.links.some((j) => j.id === target))
            ?.links.map((j) => j.id) ?? []);
    return w.motors.find((m) => ids.includes(m.target));
  }
  function prune(l, w) {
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
  return { bar, drive, ratio, frames, bearing, mounted, prune, configure, read };
})();
