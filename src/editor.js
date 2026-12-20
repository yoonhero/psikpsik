// Arming a tool creates a new object. Selecting an existing object never arms a tool.
const Editor = (() => {
  const svg = $('#diagram');
  const ids = new Set();
  let defaults, armed, chain, clipboard, gesture, before, input, pointer, timer;
  const keys = Objects.keys;
  const pose = ({ key, item }) => ({ key, item: key === 'lines' ? Physics.pose(item, run.sim) : item });
  const items = () =>
    Objects.list(run.world).concat(run.world.motors.map((item) => ({ key: 'motors', item })));
  const chosen = () => (ids.size ? items().filter(({ item }) => ids.has(item.id)) : []);
  const single = () => (ids.size === 1 ? chosen()[0] : undefined);
  const key = () => armed || single()?.key;
  const subject = () => (armed ? defaults[armed] : single()?.item);

  const gridOn = () => $('#grid').getAttribute('aria-pressed') === 'true';
  function outsideGround(x, y) {
    if (level.plan) return y;
    const globe = Orbit.system(level, Physics.radius);
    return globe ? Orbit.outsideY(globe, x, y) : Math.max(y, -Physics.radius);
  }
  function pin(p) {
    const x = round(p.x);
    return { x, y: outsideGround(x, round(p.y)) };
  }
  function start(reset = true) {
    if (reset) {
      defaults = Object.fromEntries(
        [...Object.keys(toolList), 'pads', 'patches'].map((k) => [k, { ...config(k).defaults }]),
      );
      clearSelection();
      gesture = before = input = null;
      clearTimeout(timer);
      $('#notice').hidden = true;
    }
    refresh();
  }
  function clearNotice() {
    clearTimeout(timer);
    $('#notice').hidden = true;
  }
  function notice(text, warn = false) {
    const el = $('#notice');
    el.textContent = text;
    el.classList.toggle('warn', warn);
    el.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => (el.hidden = true), 1800);
  }
  function controls() {
    const group = chosen();
    const k = armed || group[0]?.key;
    const o = armed ? defaults[k] : group[0]?.item;
    let tip = '';
    if (armed === 'kick' && level.free) tip = '튕길 공에서 원하는 방향으로 끌기';
    else if (armed === 'kick' && level.second) tip = 'A나 B에서 튕길 방향으로 끌기';
    else if (armed === 'paint' && (level.pivot || level.wheel)) tip = '고무판이나 용수철을 눌러 붙이기';
    else if (clipboard) tip = '복사한 장치를 놓을 곳을 누르세요.';
    else if (chain) tip = '다음 꼭짓점을 누르세요.';
    else if (group.length === 1 && !armed) {
      if (k === 'springs') tip = o.length.toFixed(2) + ' m　' + o.angle + '°';
      if (k === 'lines') {
        const [a, b] = Objects.ends(o);
        tip = o.bend
          ? '굽힘 ' + o.bend + '°'
          : delta(a, b).toFixed(2) + ' m' + (o.mu ? '　μ ' + o.mu.toFixed(2) : ' · ◇ 휘기');
      }
      if (k === 'lines' && o.kind === 'rod') {
        const length = delta(...Objects.ends(o)).toFixed(2) + ' m';
        tip = length + (o.pivot == null ? ' · 원하는 곳에 축을 놓으세요' : ' · 축 ' + Math.round(o.pivot * 100) + '% · 몸통을 끌어 회전');
      }
      if (k === 'motors')
        tip = !o.enabled ? '자유 회전' : o.spin > 0 ? '반시계 방향' : o.spin < 0 ? '시계 방향' : '제동';
      if (k === 'magnets') tip = o.force > 0 ? '당기는 힘' : '밀어내는 힘';
      if (k === 'fans') tip = o.angle + '°';
      if (Objects.stripKey(k)) tip = ((o.b - o.a) / 10).toFixed(1) + ' m';
    }
    Inspector.update({
      key: k,
      o,
      placed: group.length > 0,
      count: group.length,
      tip,
      stamping: !!clipboard,
    });
    if (!level.free && !run.sim) Contest.plan(k === 'lines' && o?.kind === 'rod' ? 'rods' : k);
    svg.dataset.mode = clipboard ? 'copy' : armed || 'pointer';
    $('#toolbox').classList.toggle('active', !!armed);
    const hand = $('#tray [data-tool=hand]');
    hand.disabled = !!level.free && !level.balls.length;
    if (level.free) $('#labPlay').disabled = !run.playable;
    $('#labQuick').hidden = !level.free || !!run.sim || level.moon || !!level.source || level.links.length ||
      level.wheels.length || level.gears.length || level.pins.length || level.balls.length > 1 || Objects.list(run.world).length || !!run.kick;
    if (!$('#labQuick').hidden) {
      $('#emptyPaper').hidden = !level.balls.length && !level.h && !level.slope;
      $('#firstHint').textContent = !level.balls.length
        ? '아래 부품을 종이 위로 끌어 놓으세요.'
        : level.balls[0].fixed || level.balls[0].mount || !level.balls[0].v ? '공을 눌러 조건을 바꿔 보세요.'
          : '빨간 화살표를 끌어 속도를 바꿔 보세요.';
    }
    hand.classList.toggle('kickSet', !!run.kick);
    hand.title = run.kick ? '튕기기 삭제 (' + Flight.clock(run.kickSeconds) + ')' : toolList.kick.tip;
    hand.setAttribute('aria-label', run.kick ? '튕기기 삭제' : '튕기기');
    hand.querySelector('span').textContent = run.kick ? '튕기기 삭제' : '튕기기';
  }
  function preview() {
    if (gesture?.type === 'kick') return;
    const k = run.editableKick;
    if (k) Plate.impulse(run.at(k.target), k.jx, k.jy, true);
    else Plate.impulse(null);
  }
  function eraseKick(remember = true) {
    if (!run.kick) return;
    if (run.sim) {
      cancelSeek();
      pauseAtCurrent();
    }
    clearSelection();
    const t = run.removeKick(remember);
    refresh();
    if (run.sim) seek(t);
    pencil();
  }
  function refresh() {
    Plate.sync(run.sim, ids);
    controls();
    preview();
  }
  function clearSelection() {
    ids.clear();
    Lab.clear();
    armed = chain = clipboard = null;
    Inspector.close();
    Plate.clearGuide();
  }
  function select(list) {
    clearSelection();
    for (const id of list) ids.add(id);
    refresh();
    if (level.free && run.sim) {
      const probe = Lab.deviceId(single()?.item);
      if (probe) Lab.watch(probe, true, false);
      else drawFrame(false);
    }
  }
  function toolActive(name) {
    if (armed !== 'lines') return armed === name;
    return name === (defaults.lines.kind === 'rod' ? 'rods' : 'lines');
  }
  function arm(name) {
    if (name === 'lines' || name === 'rods') {
      defaults.lines = Objects.withLineMode(defaults.lines, name === 'rods' ? 'free' : 'fixed');
      name = 'lines';
    }
    if (name === 'kick' && run.kick) {
      eraseKick();
      return;
    }
    if (Sky.visible) Sky.detail();
    clearSelection();
    armed = name;
    refresh();
    if (name === 'paint' || name === 'pads') Plate.guide({}, name === 'paint' ? 'surface' : 'floor');
  }
  function deselect() {
    if (gesture || Lab.dragging) {
      cancel();
      return true;
    }
    if (!ids.size && !armed && !clipboard && !Lab.selected && !Lab.tool && !Lab.observed) return false;
    select([]);
    return true;
  }
  function begin() {
    prepareEdit();
    before = run.snapshot();
  }
  function changed(collection) {
    if (before) {
      // A stroke is previewed in the live world. Commit its history
      // only on release, so cancellation cannot consume an older redo.
      if (gesture?.written) gesture.rollback ??= before;
      else run.remember(before);
      before = null;
    }
    if (!collection || collection === 'lines') {
      Motors.prune(Assembly.design(level), run.world);
      collection = undefined;
    }
    run.change(collection);
    refresh();
    if (run.sim) {
      updateTransport();
      prepareBranch();
    }
  }
  function restore(back) {
    if (gesture || Lab.dragging) return;
    if (Lab.restorePoint(back) || Lab.hasPoints) return;
    if (!(back ? run.undo : run.redo).length) return;
    cancelSeek();
    run.restore(back);
    before = null;
    clearSelection();
    if (run.sim) {
      pauseAtCurrent(true);
      prepareBranch();
    } else if (level.free) Lab.replot();
    else refresh();
  }
  function cancel() {
    if (Lab.dragging) return Lab.cancelDrop();
    if (!gesture) return;
    const rebuild = gesture.removedPart;
    gesture.releasePanel?.(false);
    if (gesture.type === 'tray') Workspace.hideTools();
    if (gesture.rollback) {
      run.recall(gesture.rollback);
      if (run.sim) pauseAtCurrent(true);
    }
    before = null;
    gesture = null;
    svg.classList.remove('dragging');
    Plate.clearGuide();
    if (rebuild) return Lab.replot();
    if (level.free && !run.sim) Plate.drawMatter();
    refresh();
  }
  // Painted intervals are half open. A split creates a new independently editable piece.
  function paint(key, old, a, b, strength, id) {
    const cells = { ...run.world[key] };
    if (old) for (let i = old.a; i < old.b; i++) delete cells[i];
    const [minimum, maximum] = Objects.stripBounds(key);
    const lo = clamp(Math.min(a, b), minimum, maximum - 1),
      hi = clamp(Math.max(a, b), lo + 1, maximum);
    for (let i = lo; i < hi; i++) {
      if (strength === null) delete cells[i];
      else cells[i] = { strength, id };
    }
    const seen = new Set();
    for (const part of Objects.strips(cells)) {
      if (seen.has(part.id)) {
        const next = run.nextId++;
        for (let j = part.a; j < part.b; j++) cells[j] = { strength: part.strength, id: next };
      }
      seen.add(part.id);
    }
    run.world[key] = cells;
  }
  function placementIssue(group, old = []) {
    let checkedLayout = false;
    if (level.free) {
      const parts = group.filter((e) => e.key === 'lines');
      const attached = (o) => o.id != null &&
        (Assembly.attached(level, o.id).length || level.wheels.some((w) => w.hub?.rod === o.id) ||
          o.parent != null || Hinges.joined(run.world.lines, o.id) || Hinges.loaded(level, o.id));
      for (const { item } of parts)
        if (item.bend && attached(item))
          return '이 판에 달린 물체나 연결축을 먼저 옮기세요.';
      if (!run.sim && parts.some(({ item }) => attached(item))) {
        const layout = { ...run.world };
        for (const key of ['lines', 'springs']) {
          const byID = new Map(layout[key].map((o) => [o.id, o]));
          for (const v of group) if (v.key === key) byID.set(v.item.id, v.item);
          layout[key] = [...byID.values()];
        }
        const issue = Physics.layoutError(Hinges.preview(level, layout), layout);
        if (issue) return issue;
        // A wheel carried by a moving family is no longer at its old
        // position. Use the complete candidate above for overlap checks.
        checkedLayout = true;
      }
      if (run.sim && parts.length) {
        const edits = new Map();
        for (const { item } of parts) {
          if (!attached(item)) continue;
          const original = run.world.lines.find((o) => o.id === item.id);
          if (!original) continue;
          const moved = ['x1', 'y1', 'x2', 'y2'].some((key) => Math.abs(original[key] - item[key]) > 1e-7);
          if (moved && Hinges.loaded(level, item.id))
            return '추를 단 막대의 위치와 길이는 배치 화면에서 바꿀 수 있습니다.';
          if (Hinges.joined(run.world.lines, item.id) && (moved || item.seat !== original.seat ||
              (item.parent != null && item.pivot !== original.pivot)))
            return '연결된 막대의 위치와 길이는 배치 화면에서 바꿀 수 있습니다.';
          if (moved) edits.set(item.id, item);
        }
        const issue = edits.size && Rigging.liveIssue(run, edits);
        if (issue) return issue;
      }
    }
    for (let i = 0; i < group.length; i++) {
      const { key: k, item: o } = group[i];
      if (!keys.includes(k)) continue;
      if (k === 'lines' && delta(...Objects.ends(o)) < (o.kind === 'rod' ? 0.5 : 0.14))
        return '끝점을 더 멀리 잡아 주세요.';
      if (Objects.points(group[i]).some((p) => Math.abs(p.y - outsideGround(p.x, p.y)) > 0.001))
        return '지면 아래에 놓을 수 없습니다.';
      if (!checkedLayout && !Objects.valid(k, o, run.sim ? old[i]?.item : null, run))
        return level.wheel
          ? '추나 도르래와 겹칩니다.'
          : level.pivot
            ? '공이나 막대와 겹칩니다.'
            : '공과 겹치거나 공을 가로지릅니다.';
    }
    if (
      !checkedLayout && group.some((e) => Objects.solid(e.key)) &&
      (group.some((e) => e.item.kind === 'rod') || run.world.lines.some((o) => o.kind === 'rod'))
    ) {
      const remaining = (k) => run.world[k].filter((o) => !group.some((e) => e.item.id === o.id));
      const lines = remaining('lines').map((o) => Physics.pose(o, run.sim));
      const springs = remaining('springs').map((s) => ({
        ...s,
        length: s.length - (run.sim?.compression[run.world.springs.indexOf(s)] || 0),
      }));
      for (const { item, key } of group)
        (key === 'lines' ? lines : key === 'springs' ? springs : []).push(item);
      if (!Physics.clearance(level, lines, springs, run.sim?.t)) return '막대가 다른 물체와 겹칩니다.';
    }
    return '';
  }
  function apply(group, add = false) {
    const used = new Set();
    for (const { key: k, item: o, drive } of group) {
      if (drive && add) {
        run.world.motors.push({ ...drive, id: run.nextId++, target: o.id });
        used.add('motors');
      }
      used.add(k);
      const array = run.world[k];
      if (add) array.push(o);
      else {
        const idx = array.findIndex((v) => v.id === o.id);
        if (idx >= 0) array[idx] = o;
      }
    }
    changed(used.size === 1 ? group[0].key : undefined);
  }
  function family(group) {
    if (run.sim || !level.free) return group;
    const ids = new Set(group.map((v) => v.item.id));
    const expanded = group.slice();
    for (const g of group) if (g.key === 'lines')
      for (const id of Hinges.family(run.world.lines, g.item.id)) {
        if (ids.has(id)) continue;
        expanded.push({ key: 'lines', item: run.world.lines.find((o) => o.id === id) });
        ids.add(id);
      }
    return expanded;
  }
  const align = (group) => run.sim ? group : Hinges.edit(run.world.lines, group);
  function move(group, dx, dy, flip = false) {
    group = family(group).map(pose);
    const next = align(Objects.transform(group, dx, dy, flip));
    const issue = placementIssue(next, group);
    if (issue) {
      notice(issue, true);
      return;
    }
    begin();
    if (flip) for (const m of run.world.motors) if (group.some((g) => g.item.id === m.target)) m.spin *= -1;
    apply(next);
  }
  function nudge(dx, dy) {
    if (level.free && !run.sim && Lab.selected) return Lab.nudge(dx, dy);
    const group = chosen();
    if (!gesture && group.length === 1 && Objects.stripKey(group[0].key)) {
      const { key: k, item } = group[0];
      const delta = k === 'wallGrip' ? dy : dx;
      if (!delta) return false;
      const [lo, hi] = Objects.stripBounds(k);
      const a = clamp(
        item.a + Math.sign(delta) * (Math.abs(delta) > 0.1 ? 5 : 1),
        lo,
        hi - (item.b - item.a),
      );
      if (a !== item.a) set('from', a / 10);
      return true;
    }
    if (!group.length || gesture || !group.every((e) => keys.includes(e.key))) return false;
    move(group, dx, dy);
    return true;
  }
  function remove() {
    if (!ids.size || gesture) {
      if (!gesture && run.editableKick) eraseKick();
      return;
    }
    begin();
    for (const k of [...keys, 'motors']) run.world[k] = run.world[k].filter((o) => !ids.has(o.id));
    for (const k of Objects.stripKeys)
      for (const [i, c] of Object.entries(run.world[k])) if (ids.has(c.id)) delete run.world[k][i];
    clearSelection();
    changed();
  }
  function clear() {
    if (!items().length && !run.retainedPaper) {
      eraseKick();
      return;
    }
    begin();
    for (const k of [...keys, 'motors']) run.world[k] = [];
    for (const k of Objects.stripKeys) run.world[k] = {};
    clearSelection();
    changed();
    eraseKick(false);
    notice('장치를 지웠습니다. 실행 취소로 복원할 수 있어요.');
  }
  function command(cmd, role) {
    if (level.free && !run.sim && Lab.selected && !gesture) {
      if (cmd === 'remove') return Lab.remove();
      if (cmd === 'copy') return Lab.duplicate();
    }
    if (gesture) return;
    const s = single(),
      group = chosen(),
      o = subject(),
      k = key();
    switch (cmd) {
      case 'reverse':
        if (k === 'motors') set('spin', -o.spin);
        break;
      case 'shaft':
        if (s && k === 'motors') typeof o.target === 'number' ? select([o.target]) : Lab.choose(o.target);
        break;
      case 'joinBar':
        return command('lineMode', 'joint');
      case 'toRod':
        return command('lineMode', 'free');
      case 'toBoard':
        return command('lineMode', 'fixed');
      case 'lineMode': {
        if (k !== 'lines' || !o) break;
        const mode = role;
        if (s && (mode === 'joint' || o.parent != null)) {
          if (run.sim) {
            notice('연결축은 배치 화면에서 바꿀 수 있습니다.');
            controls();
          } else Lab.support(o, mode);
          break;
        }
        if (mode === Objects.lineMode(o)) break;
        const next = Objects.withLineMode(s ? Physics.pose(o, run.sim) : o, mode);
        if (armed && next) {
          defaults.lines = next;
          chain = null;
          Plate.clearGuide();
          controls();
          break;
        }
        const issue = !next ? '휘어진 판은 먼저 펴세요.'
          : placementIssue([{ key: k, item: next }]);
        if (issue) {
          notice(issue, true);
          controls();
          break;
        }
        begin();
        apply([{ key: k, item: next }]);
        break;
      }
      case 'keepLength':
        if (s && k === 'lines' && o.kind === 'rod') {
          begin();
          apply([{ key: k, item: { ...o, keepLength: !o.keepLength } }]);
          notice(o.keepLength ? '끝을 끌어 길이도 바꿉니다.' : '끝을 끌면 길이는 그대로 두고 회전합니다.');
        }
        break;
      case 'copyGroup':
        if (level.free && !run.sim && s) Lab.copyGroup(o.id);
        break;
      case 'again':
        if (s?.key === 'lines') {
          const { e, mu, kind, mass, pivot } = s.item;
          defaults.lines = { e, mu, kind, mass, pivot };
        }
        if (s) arm(s.key === 'lines' && s.item.kind === 'rod' ? 'rods' : s.key);
        break;
      case 'chain':
        if (s?.key === 'lines') {
          arm('lines');
          chain = Objects.ends(s.item)[role === 'first' ? 0 : 1];
          defaults.lines = { mu: s.item.mu, e: s.item.e };
          Plate.guide(chain, 'snap');
          controls();
        }
        break;
      case 'coat':
        arm('pads');
        break;
      case 'line':
        defaults.lines = Objects.withLineMode(defaults.lines, 'fixed');
        arm('lines');
        break;
      case 'clear':
        clear();
        break;
      case 'remove':
        remove();
        break;
      case 'copy': {
        if (!group.length || group.some((e) => !keys.includes(e.key))) return false;
        clipboard = structuredClone(
          family(group).map((v) => {
            const o = pose(v);
            const m = run.world.motors.find((m) => m.target === v.item.id);
            if (m) o.drive = m;
            return o;
          }),
        );
        Inspector.close();
        controls();
        break;
      }
      case 'flip':
        if (clipboard) {
          clipboard = Objects.transform(clipboard, 0, 0, true);
          if (pointer) hover(pointer);
        } else if (group.length && group.every((e) => keys.includes(e.key))) move(group, 0, 0, true);
        break;
      case 'toggle':
        if (k === 'kick') {
          KickEntry.open();
          break;
        }
        if (s && (k === 'groundGrip' || k === 'pads')) {
          const layer = Objects.otherCoating(k, o, run.world);
          if (layer.id) {
            select([layer.id]);
            break;
          }
          begin();
          const id = run.nextId++;
          paint(layer.key, null, o.a, o.b, defaults[layer.key === 'pads' ? 'pads' : 'paint'].strength, id);
          clearSelection();
          ids.add(id);
          changed(layer.key);
          break;
        }
        if (k === 'sand') set('fixed', o.fixed ? 0 : 1);
        if (k === 'fans') set('power', o.power ? 0 : o.lastPower || 14);
        if (k === 'magnets') set('force', -o.force);
        if (k === 'motors' && s) {
          begin();
          apply([{ key: k, item: { ...o, enabled: !o.enabled } }]);
          fitSound(o.enabled ? 'off' : 'motor');
        }
        if (k === 'lines' && s) {
          if (o.kind === 'rod' && o.pivot != null) DriveEditor.power(o.id, defaults.motors);
          else if (o.bend) set('bend', 0);
        } else if (k === 'lines') arm('pads');
        else if (k === 'pads') command('line');
        break;
    }
    return true;
  }
  function beginInput() {
    if (!armed && single()) {
      begin();
      input = true;
    }
  }
  function endInput() {
    input = false;
    before = null;
  }
  function power(v) {
    const k = key();
    if (!k) return;
    const cfg = controlsFor(k, subject());
    // Range inputs already snap to their step. Numeric entry is precise.
    if (k === 'sand') v = Math.round(v) / 100;
    if (k === 'magnets') v *= Math.sign(subject().force);
    set(cfg.field, v);
  }
  function set(field, value) {
    let k = key(), o = subject();
    // The motor inspector exposes its arm's bearing. Edit the same
    // geometry as the arm inspector, without selecting a different part.
    if (k === 'motors' && field === 'pivot') {
      const target = o?.target;
      k = 'lines';
      o = run.world.lines.find((line) => line.id === target);
      if (o?.pivot == null) return;
    }
    const geometry = ['length', 'angle', 'x', 'y', 'pivot', 'seat', 'bend'].includes(field);
    if (geometry && k === 'lines' && o?.kind === 'rod') o = Physics.pose(o, run.sim);
    if (!o || !Number.isFinite(value)) return;
    const v = round(value);
    if (armed) {
      defaults[k][field] = field === 'pivot' ? v / 100 : v;
      controls();
      return;
    }
    if (Objects.stripKey(k)) {
      const [min, size] = Objects.stripBounds(k);
      const len = field === 'length' ? Math.round(v * 10) : o.b - o.a;
      const a = field === 'from' ? clamp(Math.round(v * 10), min, size - len) : o.a;
      if (!input) begin();
      paint(k, o, a, a + len, field === 'strength' ? v : o.strength, o.id);
      changed(k);
      return;
    }
    const next = { ...o };
    if (k === 'lines' && ['length', 'angle', 'x', 'y'].includes(field)) {
      const [a, b] = Objects.ends(o);
      if (field === 'x' || field === 'y') {
        Object.assign(
          next,
          Objects.transform(
            [{ key: k, item: o }],
            field === 'x' ? v - a.x : 0,
            field === 'y' ? v - (level.plan ? 0 : Physics.radius) - a.y : 0,
          )[0].item,
        );
      } else if (o.kind === 'rod') {
        const angle = field === 'angle' ? v * Math.PI / 180 : Math.atan2(b.y - a.y, b.x - a.x);
        Object.assign(next, Hinges.shape(o, angle, field === 'length' ? v : delta(a, b)));
      } else {
        const point = atAngle(
          a,
          field === 'angle' ? v : degree(b.x - a.x, b.y - a.y),
          field === 'length' ? v : delta(a, b),
        );
        next.x2 = point.x;
        next.y2 = point.y;
      }
    } else {
      if (field === 'power' && o.power) next.lastPower = o.power;
      next[field] =
        field === 'pivot' || field === 'seat'
          ? v / 100
          : field === 'y'
            ? round(v - (level.plan ? 0 : Physics.radius))
            : field === 'angle'
              ? v % 360
              : v;
      if (field === 'bend' && !v) delete next.bend;
    }
    // Entering a coordinate relocates the drawing directly. A continuous
    // pointer drag still checks the entire swept region against every ball.
    const updates = align([{ key: k, item: next }]);
    const issue = geometry && placementIssue(updates, field === 'x' || field === 'y' ? [] : [{ key: k, item: o }]);
    if (issue) {
      notice(issue, true);
      controls();
      return;
    }
    if (o[field] === next[field] && (!geometry || field === 'pivot' || field === 'seat')) return;
    if (!input) begin();
    apply(updates);
  }
  function raw(e) {
    return pin(Plate.pos(e));
  }
  function snap(p, e, k, exclude) {
    if (e.altKey) return p;
    if (k === 'lines') {
      let best = null,
        d = clamp(10 / Plate.ppm, 0.08, 0.38);
      for (const line of run.world.lines) {
        if (line.id === exclude || line.kind === 'rod') continue;
        for (const end of Objects.ends(line)) {
          const gap = delta(p, end);
          if (gap < d) {
            best = end;
            d = gap;
          }
        }
      }
      if (best) {
        Plate.guide(best, 'snap');
        return best;
      }
    }
    if (gridOn()) {
      const pitch = 0.5;
      const point = pin({
        x: Math.round(p.x / pitch) * pitch,
        y:
          Math.round((p.y + (level.plan ? 0 : Physics.radius)) / pitch) * pitch -
          (level.plan ? 0 : Physics.radius),
      });
      Plate.guide(point, 'point');
      return point;
    }
    Plate.guide();
    if (!level.plan && k === 'springs') {
      const globe = Orbit.system(level, Physics.radius);
      const table = level.h && p.x >= -8 && p.x < 0;
      const y = table ? level.h - Physics.radius : globe ? Orbit.surface(globe, p.x) : -Physics.radius;
      if (Math.abs(p.y - y) < 0.5) return { ...p, y };
    }
    return p;
  }
  function straight(a, p, e) {
    const dx = p.x - a.x,
      dy = p.y - a.y;
    const tolerance = (3 * Math.PI) / 180;
    if (!e.altKey && Math.abs(dy) < Math.abs(dx) * tolerance) p = { ...p, y: a.y };
    if (!e.altKey && Math.abs(dx) < Math.abs(dy) * tolerance) p = { ...p, x: a.x };
    return p;
  }
  function aim(o, p, e, isFan) {
    const d = delta(p, o),
      angle = degree(p.x - o.x, p.y - o.y);
    o.angle =
      !e.altKey && Math.abs(angle - Math.round(angle / 45) * 45) <= 3
        ? (Math.round(angle / 45) * 45) % 360
        : angle;
    if (isFan) o.power = clamp(Math.round(((d - 0.9) / 0.084) * 2) / 2, 0.5, 32);
    else o.length = clamp(round(d), 0.7, 6);
  }
  function create(k, origin, p, e, id) {
    const o = { ...defaults[k], id };
    if (k === 'lines') {
      let to = p ? straight(origin, p, e) : { x: origin.x + 2.4, y: origin.y };
      to = snap(to, e, 'lines');
      return { key: k, item: { ...o, x1: origin.x, y1: origin.y, x2: to.x, y2: to.y } };
    }
    Object.assign(o, origin);
    if (p) {
      if (k === 'magnets') o.force = Magnet.strength(delta(p, o), o.force);
      else if (k === 'fans' || k === 'springs') aim(o, p, e, k === 'fans');
    }
    return { key: k, item: o };
  }
  function handle(group, role, p, e, origin) {
    const { key: k, item: orig } = group[0],
      o = { ...orig };
    if (k === 'lines') {
      if (role === 'bend') {
        const dx = o.x2 - o.x1,
          dy = o.y2 - o.y1;
        const to = Plate.pos(e);
        const offset = (dx * (to.y - origin.y) - dy * (to.x - origin.x)) / (dx * dx + dy * dy);
        const sag = Math.tan(((o.bend || 0) * Math.PI) / 720) + 2 * offset;
        let angle = clamp(Math.round((720 * Math.atan(sag)) / Math.PI), -180, 180);
        const close = Math.round(angle / 45) * 45;
        if (!e.altKey && Math.abs(close - angle) <= 3) angle = close;
        if (angle) o.bend = angle;
        else delete o.bend;
        return [{ key: k, item: o }];
      }
      if (role === 'swing') {
        const pivot = Hinges.at(o, o.pivot);
        return [{ key: k, item: Hinges.swing(o, origin, straight(pivot, p, e)) }];
      }
      if (role === 'base') {
        const pivot = Hinges.at(o, o.pivot);
        const dest = snap({ x: pivot.x + p.x - origin.x, y: pivot.y + p.y - origin.y }, e, 'move');
        return [{ key: k, item: Hinges.anchor(o, o.pivot, dest) }];
      }
      if (role === 'pin') {
        if (o.parent != null) {
          const parent = run.world.lines.find((q) => q.id === o.parent);
          o.seat = DriveEditor.ratio(...Objects.ends(parent), p, e);
          return [{ key: k, item: o }];
        }
        o.pivot = DriveEditor.ratio(...Objects.ends(o), p, e);
        return [{ key: k, item: o }];
      }
      const first = role === 'first',
        i = first ? 1 : 2;
      const other = Objects.ends(o)[first ? 1 : 0],
        old = Objects.ends(o)[first ? 0 : 1];
      if (o.kind === 'rod') {
        const pin = o.pivot != null ? Hinges.at(o, o.pivot) : other;
        p = snap(straight(pin, p, e), e, k, o.id);
        return [{ key: k, item: Hinges.tip(o, p, first) }];
      }
      p = snap(straight(other, p, e), e, k, o.id);
      o['x' + i] = p.x;
      o['y' + i] = p.y;
      const next = [{ key: k, item: o }];
      if (!e.altKey)
        for (const l of run.world.lines) {
          if (l.id === o.id || l.kind === 'rod' || o.kind === 'rod') continue;
          const j = Objects.ends(l).findIndex((end) => delta(end, old) < 0.005) + 1;
          if (j) next.push({ key: k, item: { ...l, ['x' + j]: p.x, ['y' + j]: p.y } });
        }
      return next;
    }
    if (k === 'magnets') o.force = Magnet.strength(delta(p, o), o.force);
    else aim(o, snap(p, e, 'turn'), e, k === 'fans');
    return [{ key: k, item: o }];
  }
  function description({ key: k, item: o }) {
    if (k === 'lines') {
      const [a, b] = Objects.ends(o);
      return delta(a, b).toFixed(2) + ' m · ' + degree(b.x - a.x, b.y - a.y) + '°';
    }
    if (k === 'springs') return o.length.toFixed(2) + ' m · ' + o.angle + '°';
    if (k === 'magnets')
      return (o.force > 0 ? '당김' : '밀기') + ' · ' + '1 m에서 ' + Math.abs(o.force) + ' N';
    if (k === 'fans') return o.angle + '° · ' + o.power + ' m/s';
    return '';
  }
  function pasted(p, e) {
    const b = Objects.bounds(clipboard),
      a = snap(p, e, 'copy');
    const ids = new Map(clipboard.map((g, i) => [g.item.id, run.nextId + i]));
    const result = Objects.transform(clipboard, a.x - b.x, a.y - b.y);
    for (const g of result) {
      const o = g.item;
      o.id = ids.get(o.id);
      if (o.parent != null) {
        if (ids.has(o.parent)) o.parent = ids.get(o.parent);
        else g.item = Hinges.release(o);
      }
    }
    return Hinges.edit([], result);
  }
  function gestureObjects(g, p, e) {
    switch (g.type) {
      case 'tray': {
        const entry = create(g.key, snap(p, e, g.key), null, e, run.nextId);
        if (g.key === 'lines') entry.item = Objects.withLineMode(entry.item, 'fixed');
        return [entry];
      }
      case 'paste':
        return pasted(p, e);
      case 'new':
        return [create(g.key, g.origin, g.moved || g.chain ? p : null, e, run.nextId)];
      case 'handle':
        return handle(g.group, g.role, p, e, g.origin);
      case 'move': {
        const first = g.group[0],
          center = Objects.points(first)[0];
        const dest = snap(
          pin({ x: center.x + p.x - g.origin.x, y: center.y + p.y - g.origin.y }),
          e,
          first.key === 'springs' ? 'springs' : 'move',
        );
        return Objects.transform(g.group, dest.x - center.x, dest.y - center.y);
      }
    }
  }
  function outside(e) {
    const r = svg.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  }
  function arrange(g, p, e, commit = false) {
    if (g.type === 'tray' && outside(e)) {
      Plate.clearGuide();
      if (commit) deselectAfter();
      return;
    }
    const placed = gestureObjects(g, p, e);
    const peg = g.type === 'move' && placed.length === 1 && placed[0].key === 'lines' &&
      DriveEditor.onPeg(placed[0].item, e, Math.min(0.5, 12 / Plate.ppm));
    if (peg) placed[0].item = peg.item;
    const group = align(placed);
    if (g.chain && delta(...Objects.ends(group[0].item)) < 0.14) {
      if (commit) deselectAfter();
      return;
    }
    const add = ['new', 'tray', 'paste'].includes(g.type);
    const old = add
      ? []
      : group
          .map((v) => ({ key: v.key, item: run.world[v.key].find((o) => o.id === v.item.id) }))
          .map((v) => (v.item ? pose(v) : v));
    if (!add && old.some((v) => !v.item)) return;
    const issue = placementIssue(group, old),
      valid = !issue;
    const live = !add && group.length === 1 && ['fans', 'magnets'].includes(group[0].key);
    if (!commit) {
      if (live && valid) {
        if (!g.written) {
          begin();
          g.written = true;
        }
        apply(group);
      } else {
        Plate.ghost(group, !valid);
        if (level.free && !run.sim && !add && group.some((g) => g.key === 'lines')) {
          const lines = run.world.lines.map((o) => group.find((g) => g.item.id === o.id)?.item ?? o);
          Plate.drawMatter(level, { ...run.world, lines });
        }
        if (!add)
          for (const { item } of group) {
            const fade = (id) => svg.querySelector('[data-id="' + id + '"]')?.setAttribute('opacity', '.24');
            fade(item.id);
            const drive = run.world.motors.find((m) => m.target === item.id);
            if (drive) fade(drive.id);
          }
      }
      const text = peg ? '회전축 달기 · ' + round(peg.item.pivot * 100) + '%' :
        g.role === 'bend'
          ? '굽힘 ' + (group[0].item.bend || 0) + '°'
          : g.role === 'swing'
            ? '각도 ' + degree(group[0].item.x2 - group[0].item.x1, group[0].item.y2 - group[0].item.y1) + '°'
          : g.role === 'base' ? '회전축과 막대 옮기기'
          : g.role === 'pin'
            ? '축 위치 ' + Math.round((group[0].item.seat ?? group[0].item.pivot) * 100) + '%'
            : g.type === 'move' || g.type === 'paste'
              ? group.length > 1
                ? group.length + '개'
                : position(group[0])
              : description(group[0]);
      const arm = group[0].item;
      const focus = (g.role === 'pin' || peg) && Hinges.at(arm, arm.pivot);
      Plate.note(e, issue || text, !valid, focus);
      return;
    }
    if (!valid) {
      notice(issue, true);
      refresh();
      return;
    }
    if (live && g.written) return;
    begin();
    if (peg) DriveEditor.usePeg(peg.peg);
    if (add) run.nextId += group.length;
    const keepChain = g.chain && group[0].key === 'lines';
    if (keepChain) {
      chain = Objects.ends(group[0].item)[1];
    } else if (e.shiftKey && g.type === 'paste') {
      ids.clear();
      group.forEach((v) => ids.add(v.item.id));
    } else if (!e.shiftKey || g.type !== 'new') {
      if (add) {
        clearSelection();
        for (const { item } of group) ids.add(item.id);
      }
    }
    apply(group, add);
    if (peg) fitSound('pin');
    else if (add && group[0].key === 'lines') fitSound('rod');
    if (keepChain) Plate.guide(chain, 'snap');
  }
  function position(entry) {
    const p = Objects.points(entry)[0];
    return 'x ' + p.x.toFixed(2) + ' m　h ' + (p.y + Physics.radius).toFixed(2) + ' m';
  }
  function deselectAfter() {
    clearSelection();
    refresh();
  }
  function cell(k, p) {
    const distance =
      k === 'wallGrip'
        ? p.y + Physics.radius
        : k === 'paint'
          ? level.slope
            ? Mechanics.slope(level, Physics.radius).along(p)
            : p.x + 6
          : p.x;
    return clamp(Math.round(distance * 10), ...Objects.stripBounds(k));
  }
  function surface(k, p) {
    const margin = clamp(16 / Plate.ppm, 0.5, 0.95);
    const h = p.y + Physics.radius;
    if (level.plan || level.pivot || level.wheel) return null;
    if (k === 'paint' && level.slope) {
      const slope = Mechanics.slope(level, Physics.radius),
        u = slope.along(p);
      if (u >= -0.1 && u <= slope.length + 0.1 && Math.abs(slope.above(p)) < margin) return 'paint';
    }
    const globe = Orbit.system(level, Physics.radius);
    if (globe && p.y < globe.cy) return null;
    const gap = globe ? Math.hypot(p.x - globe.cx, p.y - globe.cy) - Orbit.earth : h;
    const floor = (!level.h || p.x >= -0.2 || p.x <= -7.8) && Math.abs(gap) <= margin;
    if (k === 'pads') return floor ? 'pads' : null;
    if (!level.h) return floor ? 'groundGrip' : null;
    const top = p.x >= -8.2 && p.x <= 0.2 && Math.abs(h - level.h) <= margin;
    if (
      Math.abs(p.x) <= margin &&
      h <= level.h + 0.15 &&
      (!top || Math.abs(p.x) < Math.abs(h - level.h)) &&
      (!floor || Math.abs(p.x) < h)
    )
      return 'wallGrip';
    return top ? 'paint' : floor ? 'groundGrip' : null;
  }
  function roughen(key, id) {
    begin();
    const o = run.world[key].find((item) => item.id === id);
    if (!o) return;
    o.mu = defaults[armed === 'patches' ? 'patches' : 'paint'].strength;
    clearSelection();
    ids.add(id);
    changed(key);
  }
  function stripDrag(g, p, e, commit = false) {
    const k = g.key,
      previous = g.group?.[0].item;
    let a = cell(k, g.origin),
      b = cell(k, p);
    const [lo, hi] = Objects.stripBounds(k);
    if (!previous && a === b) {
      a = clamp(a - 5, lo, hi - 10);
      b = a + 10;
    }
    if (previous) {
      if (g.role === 'first') {
        a = previous.b;
        b = Math.min(a - 1, b);
      } else if (g.role === 'second') {
        a = previous.a;
        b = Math.max(a + 1, b);
      } else {
        const len = previous.b - previous.a;
        a = clamp(previous.a + b - a, lo, hi - len);
        b = a + len;
      }
    }
    if (!g.written) {
      begin();
      g.original = run.world[k];
      g.written = true;
      g.id = previous?.id ?? run.nextId++;
    }
    run.world[k] = g.original;
    paint(k, previous, a, b, previous?.strength ?? defaults[k === 'pads' ? 'pads' : 'paint'].strength, g.id);
    if (commit) {
      clearSelection();
      ids.add(g.id);
    }
    changed(k);
    if (!commit) Plate.note(e, (Math.max(1, Math.abs(a - b)) / 10).toFixed(1) + ' m');
  }
  function paintStroke(g, p) {
    const k = g.key;
    if (!g.written) {
      begin();
      g.id = run.nextId++;
      g.written = true;
      run.world[k].push({ id: g.id, ...defaults[k], points: [[p.x, p.y]] });
      g.last = p;
      changed(k);
      return;
    }
    const d = delta(p, g.last);
    if (d < 0.05) return;
    const n = Math.ceil(d / 0.16),
      s = run.world[k].find((o) => o.id === g.id);
    if (!s) return;
    for (let i = 1; i <= n; i++)
      s.points.push([
        round(g.last.x + ((p.x - g.last.x) * i) / n),
        round(g.last.y + ((p.y - g.last.y) * i) / n),
      ]);
    g.last = p;
    changed(k);
  }
  function eraseAt(g, p, e) {
    const ink = document.elementFromPoint(e.clientX, e.clientY);
    const hit = ink?.closest('[data-rig]');
    if (level.free && !run.sim) {
      const part = ink?.closest('[data-part]')?.dataset.part;
      // The launch vector is a control, not the body. Erase a ball at
      // its real position even when its SVG defers hits to an armed tool.
      const ball = run.bodyAt(p, !hit && !part && e.pointerType === 'touch'
        ? Math.max(Physics.radius, 10 / Plate.ppm) : Physics.radius);
      const id = ball ?? (!ink?.closest('[data-velocity]') && part);
      if (id) {
        Lab.remove(id, g);
        return;
      }
    }
    const k = hit?.dataset.rig;
    const entry = hit && items().find((x) => x.item.id === +hit.dataset.id);
    const coat = Objects.stripKey(k) ? k : surface('paint', p);
    if (!entry && !coat) return;
    if (!g.written) {
      begin();
      g.written = true;
    }
    if (entry && !Objects.stripKey(k)) {
      const a = run.world[k],
        i = a.indexOf(entry.item);
      if (i < 0) return;
      if (k === 'sand' && !a[i].fixed && run.sim?.grainIds?.includes(a[i].id)) {
        // Erase where the grains are now, without respawning the rest of the stroke.
        const { grains, grainIds, grainKeys } = run.sim;
        const erased = { ...a[i].erased };
        let remaining = 0;
        for (let j = 0; j < grainIds.length; j++) {
          if (grainIds[j] !== a[i].id || erased[grainKeys[j]]) continue;
          if (Math.hypot(grains[2 * j] - p.x, grains[2 * j + 1] - p.y) <= 0.32)
            erased[grainKeys[j]] = true;
          else remaining++;
        }
        if (remaining) a[i].erased = erased;
        else a.splice(i, 1);
      } else if (Objects.brush(k)) {
        const stroke = a[i],
          parts = [];
        let piece = [];
        for (const pair of stroke.points) {
          if (Math.hypot(pair[0] - p.x, pair[1] - p.y) > stroke.size / 2 + 0.32) piece.push(pair);
          else if (piece.length) {
            parts.push(piece);
            piece = [];
          }
        }
        if (piece.length) parts.push(piece);
        a.splice(i, 1, ...parts.map((points) => ({ ...stroke, points, id: run.nextId++ })));
      } else a.splice(i, 1);
      ids.delete(entry.item.id);
      changed(k);
      return;
    }
    if (coat) {
      const a = cell(coat, g.lastCoat === coat ? g.last : p),
        b = cell(coat, p);
      g.lastCoat = coat;
      g.last = p;
      paint(coat, null, Math.min(a, b) - 2, Math.max(a, b) + 2, null);
      changed(coat);
    }
  }
  function kick(g, e, release = false) {
    const to = Plate.pos(e);
    const dx = to.x - g.origin.x,
      dy = to.y - g.origin.y,
      d = Math.hypot(dx, dy);
    if (d < 0.1) {
      Plate.impulse(null);
      return;
    }
    // Keep the original drag scale. Bound the free mass's change in
    // velocity by the same range as the planar launch control.
    const mass = Assembly.node(Assembly.design(level), g.target)?.m ?? 1;
    const j = clamp(4 * d - (g.grabOffset || 0), 0.1, mass * Assembly.flatSpeedLimit);
    let angle = Math.atan2(dy, dx);
    const snapAngle = (Math.round(angle / (Math.PI / 4)) * Math.PI) / 4;
    if (g.editing && !e.altKey && Math.abs(angle - snapAngle) < 0.04) angle = snapAngle;
    const jx = round(j * Math.cos(angle)),
      jy = round(j * Math.sin(angle));
    if (!release) {
      Plate.impulse(run.at(g.target), jx, jy, true, true);
      return;
    }
    if (g.editing) {
      if (!run.aimKick(jx, jy)) return;
    } else {
      // A tap or a cancelled gesture must leave the measured frame alone.
      if (run.sim?.done) seek(run.tick - 1);
      prepareEdit();
      clearSelection();
      run.addKick(jx, jy, g.target);
    }
    refresh();
    if (run.sim) {
      updateTransport();
      prepareBranch();
    }
  }
  function hover(e) {
    if (gesture || outside(e) || $('#help').open || $('#shelf').open) return;
    pointer = e;
    if (Lab.tool) {
      Lab.guide(Plate.pos(e), e);
      return;
    }
    if (!clipboard && !armed) return;
    const p = raw(e);
    Plate.clearGuide();
    if (clipboard) {
      const group = pasted(p, e);
      Plate.ghost(group, !!placementIssue(group));
      return;
    }
    if (armed === 'erase' || Objects.brush(armed)) {
      Plate.guide(p, armed, Objects.brush(armed) ? defaults[armed].size : 1);
      return;
    }
    if (armed === 'paint' || armed === 'pads') {
      Plate.guide(p, armed === 'paint' ? 'surface' : 'floor');
      return;
    }
    if (armed === 'axis') return DriveEditor.pinOnBar(p, e, false);
    if (armed === 'motors') {
      DriveEditor.draw(p, null, defaults.motors, false, e);
      return;
    }
    if (armed === 'kick' || (e.target.closest('[data-rig]') && !chain && !e.altKey)) return;
    const entry = create(armed, chain || snap(p, e, armed), chain ? p : null, e, -1);
    Plate.ghost([entry], !!placementIssue([entry]));
  }
  function gestureStart(e, type, props = {}) {
    clearNotice();
    const g = {
      type,
      pointer: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origin: raw(e),
      moved: false,
      ...props,
    };
    gesture = g;
    return g;
  }
  function pickDevice(hit, p, e) {
    const target = hit?.closest('[data-rig]');
    let id = Number(target?.dataset.id);
    let role = hit?.closest('[data-handle]')?.dataset.handle;
    let entry = target && items().find((x) => x.item.id === id);
    if (armed || Lab.tool || clipboard || e.button !== 0 || e.pointerType !== 'touch')
      return { id, entry, role };
    // A thin printed arm can be only a few pixels tall. Keep the
    // ink and collision shape exact and enlarge only empty-paper hits.
    if (!target && !role && !hit?.closest('[data-part],[data-ball],#marble,[data-vector]')) {
      const arm = DriveEditor.near(p, e, { fixed: false, accept: (i) => typeof i === 'number' });
      if (arm && delta(arm.pin, p) * Plate.ppm <= 13) {
        id = arm.id;
        entry = { key: 'lines', item: run.world.lines.find((o) => o.id === id) };
      }
    }
    if (entry?.key !== 'lines' || entry.item.kind !== 'rod' || role === 'base')
      return { id, entry, role };
    // At small scales the invisible circles around the tips overlap.
    // Choose by distance, leaving the middle of each arm for rotation.
    const o = Physics.pose(entry.item, run.sim);
    const [a, b] = Objects.ends(o);
    const radius = clamp(delta(a, b) * 0.18 * Plate.ppm, 7, 18) / Plate.ppm;
    const grips = [];
    if (o.pivot != null) grips.push([Hinges.at(o, o.pivot), 'pin']);
    if (ids.size === 1 && ids.has(id)) grips.push([a, 'first'], [b, 'second']);
    let best = radius;
    role = undefined;
    for (const [point, name] of grips) {
      const d = delta(point, p);
      if (d < best) {
        best = d;
        role = name;
      }
    }
    if (role === 'pin') {
      const motor = run.world.motors.find((m) => m.target === id);
      if (motor) return { id: motor.id, entry: { key: 'motors', item: motor } };
    }
    return { id, entry, role };
  }
  function startDrawing(e) {
    if (e.button > 2 || gesture || Lab.dragging) return;
    Plate.camera.cancelMove();
    e.preventDefault();
    // preventDefault also prevents native focus transfer. Space must
    // operate on the experiment, not click the previous button again.
    svg.focus({ preventScroll: true });
    if (HistoryPlot.active) {
      const p = raw(e);
      const { entry } = pickDevice(e.target, p, e);
      const probe = Lab.deviceId(entry?.item) ?? e.target.closest('[data-part]')?.dataset.part ??
        run.bodyAt(p, Math.max(0.52, 14 / Plate.ppm));
      svg.setPointerCapture(e.pointerId);
      gestureStart(e, 'pan', { observe: probe });
      return;
    }
    if (e.button === 2 && (armed || clipboard || Lab.tool)) {
      deselect();
      return;
    }
    if (!armed && e.button === 0 && e.target.closest('[data-kick-value]')) {
      KickEntry.open();
      return;
    }
    if (
      e.target.closest('[data-kick]') ||
      (e.target.closest('[data-vector]') && (e.button === 2 || armed === 'erase'))
    ) {
      eraseKick();
      return;
    }
    svg.setPointerCapture(e.pointerId);
    // Mobile browsers sometimes redirect a touch to a nearby interactive SVG group.
    // For placement the user's exact coordinate wins over that enlarged tap target.
    const hit =
      e.pointerType === 'touch' && armed ? document.elementFromPoint(e.clientX, e.clientY) : e.target;
    const p = raw(e);
    const { id, entry, role } = pickDevice(hit, p, e);
    Plate.clearGuide();
    Inspector.close();
    $('#notice').hidden = true;
    if (e.button === 1 || e.metaKey || e.ctrlKey) {
      gestureStart(e, 'pan');
      return;
    }
    if (run.editableKick && (!armed || role === 'kick') && hit?.closest('[data-vector]')) {
      const target = run.kick.target;
      const origin = run.at(target);
      if (run.sim) pauseAtCurrent();
      clearSelection();
      const grabOffset = 4 * delta(Plate.pos(e), origin) - Math.hypot(run.kick.jx, run.kick.jy);
      gestureStart(e, 'kick', { editing: true, target, origin, grabOffset });
      return;
    }
    if (e.button === 2) {
      if (Lab.selected) select([]);
      const g = gestureStart(e, 'erase');
      eraseAt(g, p, e);
      return;
    }
    if (clipboard) {
      gestureStart(e, 'paste');
      return;
    }
    if (!armed && !run.sim && level.free && (!entry || Lab.tool)) {
      const part = Lab.begin(Plate.pos(e), e, hit);
      if (part) {
        gestureStart(e, 'build', { part, origin: Plate.pos(e) });
        return;
      }
    }
    if (armed === 'erase') {
      const g = gestureStart(e, 'erase');
      eraseAt(g, p, e);
      return;
    }
    // Keep the part under the finger on pointerdown even as it moves.
    // A drag still pans the paper or gives a ball its normal impulse.
    if (level.free && run.sim && !armed && !entry) {
      const id = hit?.closest('[data-part]')?.dataset.part;
      const part = id && Assembly.get(level, id);
      if (part && (Couplings.has(part) || ['rope', 'gear', 'rod', 'wheel'].includes(part.kind))) {
        gestureStart(e, 'pan', { observe: id });
        return;
      }
    }
    // Enlarge the touch target without changing the collision radius or
    // stealing input from neighbouring parts in the assembly editor.
    const reach = !level.free && e.pointerType === 'touch' ? 22 : 14;
    const touched = run.bodyAt(p, Math.max(0.52, reach / Plate.ppm));
    if (armed === 'kick' || (!armed && !entry && touched)) {
      if (run.kick) {
        if (!armed && level.free && run.sim) {
          gestureStart(e, 'pan', { observe: touched });
          return;
        }
        const hand = $('#tray [data-tool=hand]');
        hand.animate([{ background: '#f4d5d1' }, { background: 'transparent' }], { duration: 420 });
        return;
      }
      gestureStart(e, 'kick', { origin: Plate.pos(e), target: touched || (level.free ? Lab.watched : 'A') });
      return;
    }
    if (Objects.brush(armed)) {
      if (armed === 'patches' && Objects.solid(entry?.key)) {
        roughen(entry.key, entry.item.id);
        return;
      }
      const g = gestureStart(e, 'draw', { key: armed });
      paintStroke(g, p);
      return;
    }
    if (Objects.stripKey(armed)) {
      if (armed === 'paint' && Objects.solid(entry?.key)) {
        roughen(entry.key, entry.item.id);
        return;
      }
      const targetKey = surface(armed, p);
      if (!targetKey) {
        notice(
          armed === 'paint'
            ? level.pivot || level.wheel
              ? '고무판이나 용수철에 사포를 붙이세요.'
              : '바닥이나 벽에 긋거나 고무판, 용수철을 누르세요.'
            : '지면을 따라 그어 주세요.',
          true,
        );
        return;
      }
      const g = gestureStart(e, 'strip', { key: targetKey });
      stripDrag(g, p, e);
      return;
    }
    if (armed === 'axis') {
      gestureStart(e, 'axis', { key: 'axis' });
      return;
    }
    if (armed === 'motors') {
      gestureStart(e, 'motor', { origin: p, key: 'motors' });
      return;
    }
    if (entry?.key === 'motors') {
      select([id]);
      // Power changes the torque, never the way the hinge is positioned.
      const bar = run.world.lines.find((o) => o.id === entry.item.target);
      if (bar) gestureStart(e, 'handle', {
        role: 'pin', key: 'lines', group: [pose({ key: 'lines', item: bar })],
      });
      else gestureStart(e, 'shaft', { motor: entry.item });
      return;
    }
    const extend =
      armed === 'lines' &&
      (chain ||
        (entry?.key === 'lines' &&
          Objects.ends(entry.item).some((pt) => delta(pt, p) <= clamp(12 / Plate.ppm, 0.08, 0.38))));
    if (entry && !extend && (!armed || !e.altKey)) {
      if (e.shiftKey && keys.includes(entry.key)) {
        const next = new Set(
          chosen()
            .filter((x) => keys.includes(x.key))
            .map((x) => x.item.id),
        );
        if (next.has(id)) next.delete(id);
        else next.add(id);
        select(next);
        return;
      }
      if (!ids.has(id)) select([id]);
      const swing = ids.size === 1 && entry.key === 'lines' && entry.item.pivot != null && !e.altKey;
      const grip = role || (swing ? 'swing' : null);
      const group = structuredClone((grip ? chosen() : family(chosen())).map(pose));
      if (Objects.stripKey(entry.key)) {
        gestureStart(e, 'strip', { group, role, key: entry.key });
        return;
      }
      gestureStart(e, grip ? 'handle' : 'move', {
        group,
        role: grip,
        key: entry.key,
        origin: role === 'bend' ? Plate.pos(e) : p,
      });
      return;
    }
    if (!armed) {
      if ((level.free || !Plate.camera.auto) && !e.shiftKey) {
        gestureStart(e, 'pan');
        return;
      }
      if (!e.shiftKey) select([]);
      gestureStart(e, 'box');
      return;
    }
    gestureStart(e, 'new', { key: armed, origin: chain || snap(p, e, armed), chain: !!chain });
  }
  function dragTo(e, commit = false) {
    const g = gesture;
    if (!g || g.pointer !== e.pointerId) return;
    // A small finger roll while selecting must not rotate a rod or
    // commit a placement. Short, deliberate impulse strokes stay precise.
    const slop = e.pointerType === 'touch' && ['build', 'move', 'handle', 'pan', 'shaft', 'tray'].includes(g.type) ? 7 : 3;
    if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > slop) g.moved = true;
    const p = raw(e);
    if (!g.moved && !commit) return;
    if (g.type === 'tray' && g.key === 'kick' && run.kick) {
      if (commit && document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-tool=hand]')) eraseKick();
      return;
    }
    if (g.type === 'tray' && !g.moved) {
      if (commit) {
        if (toolActive(g.key)) deselectAfter();
        else arm(g.key);
      }
      return;
    }
    // Let the player drop anywhere on the paper, including behind the drawer.
    if (g.type === 'tray') tray.classList.add('lifting');
    if (!commit) svg.classList.add('dragging');
    if (g.type === 'axis' || (g.type === 'tray' && ['axis', 'rods'].includes(g.key))) {
      if (outside(e)) return Plate.clearGuide();
      if (g.key === 'axis') return DriveEditor.pinOnBar(p, e, commit);
      return DriveEditor.dropBar(p, e, commit, snap(p, e, 'move'));
    }
    if (g.type === 'shaft') {
      if (g.moved) DriveEditor.move(g.motor, p, e, commit);
      return;
    }
    if (g.type === 'motor' || (g.type === 'tray' && g.key === 'motors')) {
      if (outside(e)) {
        Plate.clearGuide();
        return;
      }
      const a = g.type === 'tray' ? p : g.origin;
      const b = g.type === 'motor' && g.moved ? straight(a, snap(p, e, 'motors'), e) : null;
      DriveEditor.draw(a, b, defaults.motors, commit, e);
      return;
    }
    if (commit && !g.moved && level.free && !run.sim &&
        (g.type === 'move' || g.type === 'handle') && g.group.length === 1 &&
        g.group[0].item.kind === 'rod' && g.role !== 'base' && g.role !== 'pin') {
      const part = Lab.fittingAt(g.group[0].item.id, g.origin);
      if (part) return Lab.choose(part);
    }
    if (
      commit &&
      g.type === 'handle' &&
      !g.moved &&
      g.key === 'lines' &&
      g.role !== 'bend' &&
      g.group[0].item.kind !== 'rod'
    ) {
      gesture = null;
      command('chain', g.role);
      return;
    }
    if (g.type === 'build') {
      Lab.change(g, Plate.pos(e), e, commit);
      return;
    }
    if (g.type === 'pan' && !g.moved && commit) {
      if (HistoryPlot.active) return HistoryPlot.select(g.observe);
      select([]);
      if (g.observe) Lab.watch(g.observe, true, false);
      return;
    }
    if (g.type === 'kick') {
      if (g.moved) kick(g, e, commit);
      else if (commit && (armed === 'kick' || g.editing)) KickEntry.open(g.target);
      else if (commit && level.free && run.sim && g.target) {
        select([]);
        Lab.watch(g.target, true, false);
      }
    } else if (g.type === 'pan') {
      const a = Plate.camera.point(g.startX, g.startY),
        b = Plate.camera.point(e.clientX, e.clientY);
      if (level.free) Plate.camera.locked = true;
      Plate.camera.pan(b.x - a.x, b.y - a.y);
      g.startX = e.clientX;
      g.startY = e.clientY;
    } else if (g.type === 'box') {
      if (!g.moved) return;
      if (!commit) Plate.box(g.origin, p);
      else {
        const hit = (q) => (q.x - p.x) * (q.x - g.origin.x) <= 0 && (q.y - p.y) * (q.y - g.origin.y) <= 0;
        const group = items().filter((m) => keys.includes(m.key) && Objects.points(pose(m)).some(hit));
        select([...ids, ...group.map((m) => m.item.id)]);
      }
    } else if (g.type === 'erase') {
      if (!commit) eraseAt(g, p, e);
    } else if (g.type === 'draw') {
      paintStroke(g, p);
      if (commit && !e.shiftKey) select([g.id]);
    } else if (g.type === 'strip') {
      if (g.moved || !g.group) stripDrag(g, p, e, commit);
    } else if (g.type === 'tray' && !['fans', 'springs', 'magnets', 'lines'].includes(g.key)) {
      if (commit) {
        if (outside(e)) return;
        arm(g.key);
        if (Objects.brush(g.key)) {
          if (g.key === 'patches') {
            const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-rig]')?.dataset;
            if (Objects.solid(hit?.rig)) {
              roughen(hit.rig, +hit.id);
              return;
            }
          }
          paintStroke(g, p);
          select([g.id]);
        } else if (g.key === 'erase') eraseAt(g, p, e);
        else if (g.key === 'paint') {
          const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-rig]')?.dataset;
          if (Objects.solid(hit?.rig)) roughen(hit.rig, +hit.id);
          else {
            const target = surface('paint', p);
            if (target) {
              g.origin = p;
              g.key = target;
              stripDrag(g, p, e, true);
            }
          }
        }
      } else if (!outside(e)) Plate.guide(p, g.key === 'paint' ? 'surface' : g.key);
    } else if (g.moved || g.type === 'new' || g.type === 'paste') arrange(g, p, e, commit);
  }
  function release(e) {
    if (!gesture || gesture.pointer !== e.pointerId) return;
    const g = gesture;
    if (e.type === 'pointercancel' || e.type === 'lostpointercapture') {
      cancel();
      return;
    }
    dragTo(e, true);
    if (g.rollback) {
      run.remember(g.rollback);
      Inspector.history();
    }
    if (g.type === 'tray') Workspace.hideTools();
    gesture = before = null;
    svg.classList.remove('dragging');
    Plate.clearGuide();
    if (chain) Plate.guide(chain, 'snap');
    if (g.editing || g.type === 'move' || g.type === 'handle' || g.type === 'pan') refresh();
    else preview();
    g.releasePanel?.(!g.moved && g.type !== 'pan');
  }
  const touches = new Map();
  let pinch;
  function fingers() {
    const [a, b] = [...touches.values()];
    return {
      center: Plate.camera.point((a.x + b.x) / 2, (a.y + b.y) / 2),
      distance: Math.max(1, delta(a, b)),
    };
  }
  function track(e) {
    if (e.pointerType === 'touch') touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  svg.onpointerdown = (e) => {
    // Selecting a device can replace its SVG path right here. Chromium
    // still dispatches touchstart to that detached path, so the listener
    // on the paper alone would miss it and the next tap can stop a fling.
    if (e.pointerType === 'touch')
      e.target.addEventListener('touchstart', claimTouch, { passive: false, once: true });
    track(e);
    if (touches.size > 1) {
      cancel();
      svg.setPointerCapture(e.pointerId);
      pinch = fingers();
      return;
    }
    const releasePanel = Inspector.hold();
    startDrawing(e);
    if (gesture?.pointer === e.pointerId) gesture.releasePanel = releasePanel;
    else releasePanel?.(false);
  };
  svg.onpointermove = (e) => {
    if (touches.has(e.pointerId)) track(e);
    if (pinch && touches.size > 1) {
      const f = fingers(),
        a = pinch.center,
        b = f.center;
      Plate.camera.setZoom(f.distance / pinch.distance, a);
      if (level.free) Plate.camera.locked = true;
      Plate.camera.pan(b.x - a.x, b.y - a.y);
      pinch = f;
      return;
    }
    if (gesture?.pointer === e.pointerId) dragTo(e);
    else if (!gesture && e.pointerType !== 'touch') hover(e);
  };
  svg.onpointerup =
    svg.onpointercancel =
    svg.onlostpointercapture =
      (e) => {
        touches.delete(e.pointerId);
        if (pinch && touches.size < 2) {
          pinch = null;
          refresh();
        }
        release(e);
      };
  svg.onpointerleave = () => {
    if (!gesture) {
      Plate.clearGuide();
      if (['joint', 'unhook', 'reroute'].includes(Lab.tool)) Plate.drawMatter();
      pointer = null;
    }
  };
  svg.oncontextmenu = (e) => e.preventDefault();
  svg.addEventListener(
    'wheel',
    (e) => {
      if (gesture) return;
      e.preventDefault();
      const cam = Plate.camera;
      if (level.free && !e.ctrlKey && (e.shiftKey || e.deltaX)) {
        const k = (e.deltaMode ? 16 : 1) / svg.getScreenCTM().a;
        cam.cancelMove();
        cam.locked = true;
        cam.pan(-(e.deltaX || e.deltaY) * k, e.shiftKey ? 0 : -e.deltaY * k);
        Plate.clearGuide();
        return;
      }
      const factor = Math.exp(
        -clamp(e.deltaY * (e.deltaMode ? 16 : 1), -180, 180) * (e.ctrlKey ? 0.009 : 0.0025),
      );
      cam.setZoom(factor, cam.point(e.clientX, e.clientY));
      Plate.clearGuide();
      refresh();
    },
    { passive: false },
  );
  function placeAt(k, p) {
    if (k === 'pin') return DriveEditor.pinOnBar(p, { coordinates: true, altKey: true }, true);
    if (k === 'motors') return DriveEditor.draw(p, null, defaults.motors, true, { coordinates: true, altKey: true });
    const rod = k === 'rod';
    if (rod) k = 'lines';
    const group = [create(k, p, null, { altKey: true }, run.nextId)];
    if (k === 'lines') group[0].item = Objects.withLineMode(group[0].item, rod ? 'free' : 'fixed');
    const issue = placementIssue(group);
    if (issue) {
      notice(issue, true);
      return false;
    }
    begin();
    clearSelection();
    ids.add(run.nextId++);
    apply(group, true);
    return true;
  }
  const tray = $('#tray');
  // These surfaces handle gestures entirely through pointer events. Claim
  // the touch at the start: after a fast drag touchend may no longer be
  // cancelable, and the browser may swallow the next tap as a fling stop.
  // This also avoids a synthetic click on a newly revealed inspector.
  function claimTouch(e) {
    if (e.cancelable && !e.target.closest('#trayMore')) e.preventDefault();
  }
  for (const surface of [tray, svg, $('#builders')])
    surface.addEventListener('touchstart', claimTouch, { passive: false });
  function toolName(e) {
    if (e.target.closest('button')?.disabled) return;
    const key = Object.keys(toolList).find(
      (k) => toolList[k].art === e.target.closest('button')?.dataset.tool,
    );
    return key === 'paint' && (level.plan || (level.pivot && level.g === 0)) ? 'patches' : key;
  }
  tray.onpointerdown = (e) => {
    const name = toolName(e);
    if (!name || gesture || Lab.dragging || !e.isPrimary || e.button !== 0) return;
    svg.focus({ preventScroll: true });
    if (Sky.visible && !(name === 'kick' && run.kick)) Sky.detail();
    e.preventDefault();
    tray.setPointerCapture(e.pointerId);
    gestureStart(e, 'tray', { key: name });
  };
  tray.onpointermove = (e) => {
    if (gesture?.type === 'tray' && gesture.pointer === e.pointerId) dragTo(e);
  };
  tray.onpointerup = tray.onpointercancel = tray.onlostpointercapture = release;
  tray.onclick = (e) => {
    if (e.detail !== 0 || e.target.closest('#trayMore')) return;
    const name = toolName(e);
    Workspace.hideTools();
    if (name) toolActive(name) ? deselect() : arm(name);
  };
  return {
    start,
    placementIssue,
    placeAt,
    refresh,
    controls,
    preview,
    restore,
    command,
    beginInput,
    endInput,
    power,
    set,
    deselect,
    nudge,
    select,
    notice,
    clearNotice,
    clearSelection,
    eraseKick,
    get selected() {
      return single()?.item;
    },
    get armed() {
      return armed;
    },
    get placementTool() {
      return toolActive('rods') ? 'rod' : armed === 'axis' ? 'pin' : armed;
    },
    get ids() {
      return ids;
    },
    cancel,
    get dragging() {
      return !!gesture || Lab.dragging;
    },
    get holding() {
      const g = gesture;
      return (
        !!pinch ||
        (!!g &&
          (g.type === 'motor' ||
            g.type === 'shaft' ||
            g.type === 'kick' ||
            g.type === 'box' ||
            g.type === 'paste' ||
            g.type === 'pan' ||
            (g.type === 'tray' && g.moved) ||
            Objects.solid(g.key) ||
            g.group?.length > 1))
      );
    },
  };
})();
