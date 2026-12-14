// Mounting and removing a motor never turns a rubber reflector into a rod.
// A motor can also be dropped onto the axle of an existing rigid frame.
const DriveEditor = (() => {
  function near(p) {
    let answer = null,
      best = clamp(15 / Plate.ppm, 0.23, 0.75);
    const test = (id, a, b) => {
      const t = Motors.ratio(a, b, p);
      const pin = Assembly.between(a, b, t);
      const d = delta(p, pin);
      if (d < best) {
        answer = { id, t, pin };
        best = d;
      }
    };
    for (const o of run.world.lines)
      if (o.kind === 'rod') test(o.id, ...Objects.ends(Physics.pose(o, run.sim)));
    const l = Assembly.design(level);
    for (const j of l.links)
      if (j.kind === 'rod') test(j.id, ...Assembly.ends(l, j).map((q) => run.at(q.id) ?? q));
    return answer;
  }
  function install(id, t, settings, create, power = true) {
    prepareEdit();
    const w = run.world,
      l = Assembly.design(level);
    const existing = Motors.mounted(l, w, id);
    if (power && existing) {
      Editor.select([existing.id]);
      return true;
    }
    const before = run.snapshot();
    let rod;
    if (create) {
      const issue = Editor.placementIssue([{ key: 'lines', item: create }]);
      if (issue) {
        Editor.notice(issue, true);
        return false;
      }
      rod = create;
      rod.id = run.nextId++;
      w.lines.push(rod);
      id = rod.id;
    } else if (typeof id === 'number') {
      const i = w.lines.findIndex((o) => o.id === id && o.kind === 'rod');
      if (i < 0) return false;
      rod = w.lines[i];
      if (!power || rod.pivot == null) {
        const next = { ...Physics.pose(rod, run.sim), pivot: t };
        const issue = Editor.placementIssue([{ key: 'lines', item: next }]);
        if (issue) {
          Editor.notice(issue, true);
          return false;
        }
        w.lines[i] = next;
      }
    } else {
      const j = Assembly.get(l, id);
      if (j?.kind !== 'rod') return false;
      const group = Motors.frames(l).find((g) => g.links.includes(j));
      if (!group || group.fixed) {
        Editor.notice('고정점이 둘이라 돌 수 없습니다.', true);
        return false;
      }
      if (!group.pivot) {
        if (run.sim || !level.free) {
          Editor.notice('배치 화면에서 이 막대에 먼저 축을 찍으세요.', true);
          return false;
        }
        j.axis = t;
      }
    }
    if (power) {
      const m = Motors.drive(run.nextId++, id, settings.spin, settings.torque);
      w.motors.push(m);
      id = m.id;
    }
    run.remember(before);
    run.change();
    Editor.select([id]);
    if (run.sim) {
      updateTransport();
      prepareBranch();
    }
    return true;
  }
  // Dragging from an empty mounting point to a mass makes one rigid
  // crank, including the actual point mass in its moment of inertia.
  function crank(shaft, id, settings, commit, e) {
    const l = structuredClone(level);
    const b = Assembly.node(l, id);
    if (!b || !b.m) return;
    const bearing = Assembly.pin(l, shaft.x, shaft.y);
    const link = Assembly.connect(l, 'rod', bearing, b);
    let issue = Physics.layoutError(l, run.world);
    if (!issue && Motors.frames(l).find((g) => g.links.includes(link))?.fixed)
      issue = '고정점이 둘이라 돌 수 없습니다.';
    if (!commit) {
      Plate.buildGuide('rod', b, shaft);
      Plate.note(e, issue || '공 ' + b.id + ' · ' + decimal(delta(shaft, b)) + ' m', !!issue);
      return;
    }
    if (issue) {
      Editor.notice(issue, true);
      return false;
    }
    run.remember(run.snapshot());
    Object.assign(level, l);
    const m = Motors.drive(run.nextId++, link.id, settings.spin, settings.torque);
    run.world.motors.push(m);
    Editor.select([m.id]);
    return true;
  }
  function move(m, p, e, commit) {
    const l = Assembly.design(level);
    if (typeof m.target === 'string') {
      if (run.sim || !level.free) {
        if (commit) Editor.notice('문항에 표시된 회전축은 고정되어 있습니다.');
        return;
      }
      const group = Motors.frames(l).find((g) => g.links.some((j) => j.id === m.target));
      const link = group.links.find((j) => j.axis != null);
      const next = structuredClone(l);
      let to = p;
      if (link) {
        const [a, b] = Assembly.ends(l, link);
        const t = Motors.ratio(a, b, p);
        to = Assembly.between(a, b, t);
        Assembly.get(next, link.id).axis = t;
      } else {
        const pin = group.pivot;
        if (!pin?.id || !Assembly.isPin(pin)) return;
        Object.assign(Assembly.get(next, pin.id), to);
      }
      if (!commit) {
        Plate.guide(to, 'snap');
        return;
      }
      const issue = Physics.layoutError(next, run.world);
      if (issue) {
        Editor.notice(issue, true);
        return;
      }
      run.remember(run.snapshot());
      Object.assign(level, next);
      Editor.select([m.id]);
      return;
    }
    const rod = run.world.lines.find((o) => o.id === m.target);
    if (!rod) return;
    const [a, b] = Objects.ends(Physics.pose(rod, run.sim));
    const t = typeof p === 'number' ? p : Motors.ratio(a, b, p);
    if (!commit) {
      Plate.guide(Assembly.between(a, b, t), 'snap');
      Plate.note(e, '축 위치 ' + Math.round(t * 100) + '%');
    } else if (rod.pivot !== t && install(rod.id, t, null, null, false)) Editor.select([m.id]);
  }
  function draw(start, end, settings, commit, e) {
    const hit = near(start);
    if (hit) {
      if (commit) return install(hit.id, hit.t, settings);
      const axis = Motors.bearing(Assembly.design(level), run.world, hit.id);
      Plate.guide(axis ?? hit.pin, 'snap');
      Plate.note(e, axis ? '회전축에 연결' : '여기에 모터 연결');
      return;
    }
    if (level.free && !run.sim && end) {
      const target = run.bodyAt(end, Math.max(0.53, 14 / Plate.ppm));
      if (target) return crank(start, target, settings, commit, e);
      const source = run.bodyAt(start, Math.max(0.53, 14 / Plate.ppm));
      if (source) return crank(end, source, settings, commit, e);
    }
    const b = end ?? { x: round(start.x + 2.5), y: start.y };
    const arm = Motors.bar(run.nextId, start, b);
    arm.pivot = 0;
    if (commit) return install(arm.id, 0, settings, arm);
    const issue = Editor.placementIssue([{ key: 'lines', item: arm }]);
    Plate.ghost([{ key: 'lines', item: arm }], !!issue);
    Plate.guide(start, 'snap');
    if (e) Plate.note(e, issue || '막대 ' + decimal(delta(start, b)) + ' m', !!issue);
  }
  function bar(a, b) {
    const o = Motors.bar(run.nextId, a, b);
    const issue = Editor.placementIssue([{ key: 'lines', item: o }]);
    if (issue) {
      Editor.notice(issue, true);
      return;
    }
    run.remember(run.snapshot());
    run.nextId++;
    run.world.lines.push(o);
    Editor.select([o.id]);
  }
  function axle(p) {
    const q = near(p);
    if (q && typeof q.id === 'number') return install(q.id, q.t, null, null, false);
    return false;
  }
  return { install, draw, bar, axle, move };
})();
