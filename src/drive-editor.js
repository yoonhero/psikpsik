// The bearing belongs to the bar. A drive is an optional load on that bearing.
const DriveEditor = (() => {
  function near(p, e, { fixed = true, accept } = {}) {
    const touch = e?.pointerType === 'touch';
    let answer = null,
      best = e?.coordinates ? 1e-6 : clamp((touch ? 20 : 13) / Plate.ppm, 0.18, 0.9);
    const test = (id, a, b, board = false) => {
      if (accept && !accept(id)) return;
      const length = delta(a, b);
      if (!length) return;
      let t = clamp(((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length ** 2, 0, 1);
      const mark = Math.round(t * 4) / 4;
      if (!e?.altKey && Math.abs(t - mark) < Math.min(0.07, (touch ? 10 : 6) / Plate.ppm / length)) t = mark;
      if (!e?.coordinates) t = Math.round(t * 10000) / 10000;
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
      const t = (x * (peg.x - a.x) + y * (peg.y - a.y)) / d2;
      if (t <= 0 || t >= 1 || Assembly.attached(level, peg.id).length) continue;
      if (delta(peg, Assembly.between(a, b, t)) > tolerance) continue;
      if (answer) return;
      answer = { peg, t };
    }
    return answer;
  }
  function install(id, t, settings, create, power = true, peg) {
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
      usePeg(peg);
    } else if (typeof id === 'number') {
      const i = w.lines.findIndex((o) => o.id === id && (o.kind === 'rod' || (level.free && !o.bend)));
      if (i < 0) return false;
      rod = w.lines[i];
      if (!power || rod.pivot == null) {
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
      if (!power) return false;
    } else {
      const j = Assembly.get(l, id);
      if (j?.kind !== 'rod') return false;
      const group = Motors.frames(l).find((g) => g.links.includes(j));
      if (!group || group.fixed) {
        Editor.notice('고정점이 둘이라 돌 수 없습니다.', true);
        return false;
      }
      if (!group.pivot || !power) {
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
    if (power) {
      const m = Motors.drive(run.nextId++, id, settings.spin, settings.torque);
      w.motors.push(m);
      id = m.id;
    }
    run.remember(before);
    run.change();
    if (!power && typeof id === 'string') Lab.choose(id);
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
    Editor.select([m.id]);
    return true;
  }
  function move(m, p, e, commit) {
    const l = Assembly.design(level);
    if (typeof m.target === 'string') {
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
    const hit = near(start, e, { fixed: level.free });
    const gear = level.free && level.gears.find((g) => delta(start, Motors.bearing(level, run.world, g.id, run.sim)) < Gears.radius(g));
    if (gear && !hit) {
      if (commit) return install(gear.id, 0, settings);
      Plate.guide(Motors.bearing(level, run.world, gear.id, run.sim), 'snap');
      Plate.note(e, '기어 중심에 모터 달기');
      return;
    }
    if (hit) {
      if (commit) return install(hit.id, hit.t, settings);
      const axis = Motors.bearing(Assembly.design(level), run.world, hit.id, run.sim);
      Plate.guide(axis ?? hit.pin, 'snap');
      Plate.note(e, axis ? '기존 축에 모터 달기' : (hit.board ? '판을 막대로 바꾸고 ' : '') + '축과 모터 달기 · ' + round(hit.t * 100) + '%');
      return;
    }
    if (level.free && !run.sim && end) {
      const target = run.bodyAt(end, Math.max(0.53, 14 / Plate.ppm));
      if (target) return crank(start, target, settings, commit, e);
      const source = run.bodyAt(start, Math.max(0.53, 14 / Plate.ppm));
      if (source) return crank(end, source, settings, commit, e);
    }
    if (level.free && !end) {
      const why = curved(start, e?.pointerType === 'touch', e?.altKey);
      if (why) {
        if (commit) Editor.notice(why, true);
        else if (e) Plate.note(e, why, true);
        return false;
      }
      if (commit) Editor.notice('막대나 축을 누르세요. 새 막대는 축에서부터 끌어 그립니다.');
      else if (e) Plate.note(e, '막대 위를 누르거나 축에서 끌기');
      return false;
    }
    const b = end ?? { x: round(start.x + 2.5), y: start.y };
    const arm = Hinges.bar(run.nextId, start, b);
    arm.pivot = 0;
    if (commit) return install(arm.id, 0, settings, arm, true, start);
    const issue = Editor.placementIssue([{ key: 'lines', item: arm }]);
    Plate.ghost([{ key: 'lines', item: arm }], !!issue);
    Plate.guide(start, 'snap');
    if (e) Plate.note(e, issue || '막대 ' + decimal(delta(start, b)) + ' m', !!issue);
  }
  function bar(a, b, pivot, e = {}) {
    let o = Hinges.bar(run.nextId, a, b);
    const bearing = pivot == null && (e.coordinates || !e.altKey) &&
      bearingBetween(a, b, e.coordinates ? 1e-6 : undefined);
    if (bearing) {
      pivot = bearing.t;
      o = Hinges.anchor(o, pivot, bearing.peg);
    }
    if (pivot != null) o.pivot = pivot;
    const issue = Editor.placementIssue([{ key: 'lines', item: o }]);
    if (issue) {
      Editor.notice(issue, true);
      return false;
    }
    run.remember(run.snapshot());
    if (pivot != null) usePeg(bearing?.peg ?? (pivot === 0 ? a : b));
    run.nextId++;
    run.world.lines.push(o);
    Editor.select([o.id]);
    return true;
  }
  function detach(m) {
    const target = m.target;
    Editor.command('remove');
    if (typeof target === 'number') Editor.select([target]);
    else if (!run.sim && level.free) Lab.choose(target);
    Editor.notice('모터를 뗐습니다. 축은 그대로 남습니다.');
  }
  return { install, draw, bar, near, curved, bearingBetween, move, detach };
})();
