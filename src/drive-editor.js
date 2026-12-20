// The bearing belongs to the bar. A drive is an optional load on that bearing.
const DriveEditor = (() => {
  // All insertion and sliding gestures share the same projection and
  // detents. Coordinate entry keeps the exact fraction, Alt disables snap.
  function ratio(a, b, p, e) {
    const length = delta(a, b);
    if (!length) return 0;
    const t = clamp(((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length ** 2, 0, 1);
    if (e?.coordinates) return t;
    const mark = Math.round(t * 4) / 4;
    const reach = (e?.pointerType === 'touch' ? 10 : 6) / Plate.ppm;
    if (!e?.altKey && Math.abs(t - mark) < Math.min(0.07, reach / length)) return mark;
    return Math.round(t * 10000) / 10000;
  }
  function near(p, e, { fixed = true, accept } = {}) {
    const touch = e?.pointerType === 'touch';
    let answer = null,
      best = e?.coordinates ? 1e-6 : clamp((touch ? 20 : 13) / Plate.ppm, 0.18, 0.9);
    const test = (id, a, b, board = false) => {
      if (accept && !accept(id)) return;
      if (!delta(a, b)) return;
      const t = ratio(a, b, p, e);
      const pin = Assembly.between(a, b, t);
      const d = delta(p, pin);
      if (d < best) {
        answer = { id, t, pin, board };
        best = d;
      }
    };
    // The moving joint is drawn above the arm carrying it. When the two
    // locations coincide the joint receives a motor dropped on its hub.
    for (const o of run.world.lines.slice().reverse())
      if (o.kind === 'rod' || (fixed && !o.bend))
        test(o.id, ...Objects.ends(Physics.pose(o, run.sim)), o.kind !== 'rod');
    const l = Assembly.design(level);
    for (const j of l.links)
      if (j.kind === 'rod') test(j.id, ...Assembly.ends(l, j).map((q) => run.at(q.id) ?? q));
    return answer;
  }
  function curved(p, touch, exact) {
    const pad = exact ? 0 : Math.min(0.35, (touch ? 12 : 6) / Plate.ppm);
    return run.world.lines.some((o) => o.bend && Physics.overlaps(level, 'lines', o, p, pad))
      ? '휘어진 판은 먼저 펴세요.' : '';
  }
  // An unused peg becomes the bearing when a rod is drawn from it. Keep
  // pegs which also support another mechanism as independent ground anchors.
  function usePeg(peg) {
    if (peg?.id && Assembly.isPin(peg) && !Assembly.attached(level, peg.id).length)
      Assembly.remove(level, peg.id);
  }
  // A previously drawn, unused peg also works between the tips. Only
  // snap to a unique support, so crossing a row of pegs is unambiguous.
  function bearingBetween(a, b, tolerance = Math.min(0.14, 5 / Plate.ppm)) {
    if (a.id || b.id || a.rod != null || b.rod != null) return;
    const x = b.x - a.x, y = b.y - a.y, d2 = x * x + y * y;
    if (d2 < 0.25) return;
    let answer;
    for (const peg of level.pins) {
      if (Assembly.attached(level, peg.id).length) continue;
      const t = clamp((x * (peg.x - a.x) + y * (peg.y - a.y)) / d2, 0, 1);
      if (delta(peg, Assembly.between(a, b, t)) > tolerance) continue;
      if (answer) return;
      answer = { peg, t };
    }
    return answer;
  }
  function onPeg(o, e, reach) {
    if (!level.free || run.sim || o.kind !== 'rod' || o.pivot != null || (e.altKey && !e.coordinates)) return;
    const support = bearingBetween(...Objects.ends(o), e.coordinates ? 1e-6 : reach);
    if (!support) return;
    const { t, peg } = support;
    return { peg, item: { ...Hinges.anchor(o, t, peg), pivot: t } };
  }
  // The exam and a running experiment can accept an axle on a
  // player-drawn bar, but cannot acquire new ground nodes mid-run.
  function pinOnBar(p, e, commit) {
    const hit = near(p, e, { accept: (id) => typeof id === 'number' });
    if (!hit) {
      if (commit) Editor.notice('회전축을 놓을 막대를 고르세요.');
      else {
        Plate.buildGuide('pin', p);
        Plate.note(e, '막대 위에 놓으세요.');
      }
      return false;
    }
    if (commit) return attach(hit.id, hit.t);
    Plate.buildGuide('pin', hit.pin);
    Plate.note(e, (hit.board ? '판을 막대로 전환 · ' : '회전축 달기 · ') + round(hit.t * 100) + '%', false, hit.pin);
  }
  function attach(id, t, peg) {
    return install(id, { t, peg });
  }
  function power(id, settings, t) {
    return install(id, { settings, t });
  }
  // Power uses the existing bearing. A confirmed axis + motor on a bare
  // rod is a single edit, including validation and undo.
  function install(id, { t, peg, settings, create }) {
    prepareEdit();
    const driven = !!settings,
      w = run.world,
      l = Assembly.design(level);
    const bearing = !create && Motors.bearing(l, w, id, run.sim);
    const addPivot = driven && !bearing && t != null && level.free && !run.sim && !create;
    if (driven && !create && !bearing && !addPivot) {
      Editor.notice('막대에 회전축을 먼저 놓으세요.');
      return false;
    }
    const existing = driven && !create && Motors.mounted(l, w, id);
    if (existing) {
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
      const i = w.lines.findIndex((o) => o.id === id && (o.kind === 'rod' || !o.bend));
      if (i < 0) return false;
      rod = w.lines[i];
      if (!driven || addPivot) {
        const next = { ...Objects.withLineMode(Physics.pose(rod, run.sim), 'pivot'), pivot: t };
        const group = [{ key: 'lines', item: next }];
        const edits = run.sim ? group : Hinges.edit(w.lines, group);
        const issue = Editor.placementIssue(edits);
        if (issue) {
          Editor.notice(issue, true);
          return false;
        }
        for (const { item } of edits) w.lines[w.lines.findIndex((o) => o.id === item.id)] = item;
      }
    } else if (Gears.get(l, id)) {
      if (!driven) return false;
    } else {
      const j = Assembly.get(l, id);
      if (j?.kind !== 'rod') return false;
      const group = Motors.frames(l).find((g) => g.links.includes(j));
      if (!group || group.fixed) {
        Editor.notice('고정점이 둘이라 돌 수 없습니다.', true);
        return false;
      }
      if (!driven || addPivot) {
        if (run.sim || !level.free) {
          Editor.notice('배치 화면에서 이 막대에 먼저 축을 찍으세요.', true);
          return false;
        }
        if (group.pivot && j.axis == null) {
          Editor.notice('이미 축이 있습니다. 기존 축을 끌어 옮기세요.');
          return false;
        }
        j.axis = t;
      }
    }
    if (peg) usePeg(peg);
    if (driven) {
      const m = Motors.drive(run.nextId++, id, settings.spin, settings.torque);
      w.motors.push(m);
      id = m.id;
    }
    run.remember(before);
    run.change();
    if (driven || !bearing) fitSound(driven ? 'motor' : 'pin');
    if (!driven && typeof id === 'string') Lab.choose(id);
    else Editor.select([id]);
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
    const bearing = l.pins.find((p) => p.id === shaft.id) ?? Assembly.pin(l, shaft.x, shaft.y);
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
    fitSound('motor');
    Editor.select([m.id]);
    return true;
  }
  function move(m, p, e, commit) {
    const l = Assembly.design(level);
    if (Gears.get(l, m.target)) {
      if (commit) Editor.notice('모터가 기어 중심에 달려 있습니다. 테두리를 끌어 기어를 옮기세요.');
      return;
    }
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
      const t = ratio(a, b, p, e);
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
  }
  // The *bearing*, not the nearest edge under the pointer, owns the
  // motor. Prefer an actual hub at a crossing; dropping on its arm is
  // also fine. A powered hinge still moves with the supporting arm.
  function outlet(p, e) {
    const l = Assembly.design(level), w = run.world;
    const reach = e?.coordinates ? 1e-6 : clamp((e?.pointerType === 'touch' ? 22 : 14) / Plate.ppm, 0.18, 0.9);
    let best = Infinity, result;
    const consider = (id, radius) => {
      const axis = Motors.bearing(l, w, id, run.sim);
      if (!axis) return;
      const d = delta(axis, p);
      if (d <= radius && d < best - 1e-8) {
        best = d;
        result = { id, axis };
      }
    };
    for (const o of w.lines.slice().reverse()) if (o.pivot != null) consider(o.id, reach);
    for (const j of l.links) if (j.kind === 'rod') consider(j.id, reach);
    for (const g of l.gears ?? []) consider(g.id, Gears.radius(g));
    if (result) return result;
    const hit = near(p, e, { fixed: false });
    return hit && { ...hit, axis: Motors.bearing(l, w, hit.id, run.sim) };
  }
  function draw(start, end, settings, commit, e) {
    const hit = outlet(start, e);
    if (hit?.axis) {
      if (commit) return power(hit.id, settings);
      const m = Motors.mounted(Assembly.design(level), run.world, hit.id);
      Plate.buildGuide('motor', hit.axis);
      Plate.note(e, m ? '모터 선택' : '모터 달기', false, hit.axis);
      return;
    }
    if (!hit && level.free && !run.sim && end && start.id) {
      // An explicit stroke from a peg can build a crank in one motion.
      const target = run.bodyAt(end, Math.max(0.53, 14 / Plate.ppm));
      if (target) return crank(start, target, settings, commit, e);
      const arm = Hinges.bar(run.nextId, start, end);
      arm.pivot = 0;
      if (commit) return install(arm.id, { peg: start, settings, create: arm });
      const issue = Editor.placementIssue([{ key: 'lines', item: arm }]);
      Plate.ghost([{ key: 'lines', item: arm }], !!issue);
      Plate.buildGuide('motor', start);
      Plate.note(e, issue || '모터와 막대 ' + decimal(delta(start, end)) + ' m', !!issue);
      return;
    }
    if (hit && level.free && !run.sim && !e?.coordinates) {
      if (commit) Lab.offerMotor(hit);
      else {
        Plate.buildGuide('pin', hit.pin);
        Plate.note(e, '회전축 필요 · ' + round(hit.t * 100) + '%', false, hit.pin);
      }
      return false;
    }
    const why = hit ? '먼저 막대에 회전축을 놓으세요.' : '모터를 회전축에 놓으세요.';
    if (commit) Editor.notice(why);
    else if (e) {
      Plate.buildGuide('power', start);
      Plate.note(e, why);
    }
    return false;
  }
  // A tray drag always carries a whole bar. A stroke on paper still
  // defines both ends and retains its exact dimensions at any zoom.
  function dropBar(p, e, commit, center = p) {
    const { left, right, top } = Plate.camera.bounds;
    const lo = Plate.worldPoint({ x: left, y: top });
    const hi = Plate.worldPoint({ x: right, y: top });
    const margin = 14 / Plate.ppm;
    const length = Math.max(0.5, Math.min(4, hi.x - lo.x - 2 * margin));
    const x = clamp(center.x, lo.x + margin + length / 2, hi.x - margin - length / 2);
    const y = level.plan ? center.y : Math.max(0, center.y);
    const mount = level.free && !run.sim && !e.altKey &&
      near(p, e, { fixed: false, accept: (id) => typeof id === 'number' });
    let a = { x: x - length / 2, y }, b = { x: x + length / 2, y };
    if (mount) {
      // Start a new link perpendicular to the parent, on the side
      // with room. A separate stroke can give it any initial angle.
      const parent = run.world.lines.find((o) => o.id === mount.id);
      const dx = parent.x2 - parent.x1, dy = parent.y2 - parent.y1;
      const s = length / Math.hypot(dx, dy);
      a = { ...mount.pin, rod: mount.id, t: mount.t };
      const ends = [-1, 1].map((k) => ({ x: a.x - k * dy * s, y: a.y + k * dx * s }));
      b = ends.find((q) => (level.plan || q.y >= 0) && Plate.visible(q)) ?? ends.find((q) => q.y >= 0) ?? ends[0];
    }
    return bar(a, b, undefined, e, commit, Math.min(0.5, 12 / Plate.ppm));
  }
  function bar(a, b, pivot, e = {}, commit = true, reach) {
    const base = Hinges.bar(run.nextId, a, b);
    if (pivot != null) base.pivot = pivot;
    const bearing = onPeg(base, e, reach);
    const o = bearing?.item ?? base;
    const group = [{ key: 'lines', item: o }];
    const issue = Editor.placementIssue(group);
    if (!commit) {
      Plate.ghost(group, !!issue);
      const note = o.parent != null ? '연결축 · ' : bearing ? '축에 고정 · ' : '';
      Plate.note(e, issue || note + '막대 ' + decimal(delta(a, b)) + ' m', !!issue);
      return;
    }
    if (issue) {
      Editor.notice(issue, true);
      return false;
    }
    prepareEdit();
    run.remember(run.snapshot());
    if (bearing) usePeg(bearing.peg);
    else if (pivot != null) usePeg(pivot === 0 ? a : b);
    run.nextId++;
    run.world.lines.push(o);
    run.change();
    fitSound(o.pivot == null ? 'rod' : 'pin');
    Editor.select([o.id]);
    if (run.sim) {
      updateTransport();
      prepareBranch();
    }
    return true;
  }
  function detach(m) {
    const target = m.target;
    Editor.command('remove');
    if (typeof target === 'number') Editor.select([target]);
    else if (!run.sim && level.free) Lab.choose(target);
    Editor.notice('모터를 뗐습니다. 축은 그대로 남습니다.');
  }
  return { attach, power, draw, bar, dropBar, onPeg, usePeg, pinOnBar, ratio, near, curved, bearingBetween, move, detach };
})();
