// The red-pencil exam borrows the ten printed questions. Its only inputs
// are the visible choices below. Grading always reads the recorded motion.
const Puzzles = (() => {
  const options = (key, title, labels, initial = 0) =>
    ({ key, title, labels, values: labels.map((_, i) => i), initial });
  const scale = (key, title, unit, values, initial) => ({ key, title, unit, values, initial });
  const steps = (start, end, step) =>
    Array.from({ length: Math.round((end - start) / step) + 1 }, (_, i) => +(start + i * step).toFixed(3));
  const time = (min, max, step, initial) =>
    scale('when', '튕길 시각', 's', steps(min, max, step), initial);
  const clips = [1, 2, 4];
  const controls = {
    1: [
      options('surface', '사포 위치', ['수평면', '지면'], 1),
      scale('length', '사포 길이', 'm', steps(1, 4, 0.5), 2),
    ],
    2: [options('ball', '튕길 공', ['A', 'B']), time(0, 1.8, 0.2, 0.6)],
    3: clips.map((m) => options('clip' + m, m + ' kg', ['빼기', 'A', 'B'])),
    4: [scale('arm', 'B에서 축까지', 'm', [0.25, 0.5, 1, 1.5, 2, 2.5, 2.75], 1.5)],
    5: [options('dir', '꼭대기에서 튕길 방향', ['→', '↗', '↑', '↖', '←', '↙', '↓', '↘'], 6)],
    6: [
      scale('bounce', '반발 계수 e', '', [0.25, 0.5, 0.75, 1], 1),
      scale('grip', '마찰 계수 μ', '', steps(0, 0.2, 0.05), 0),
    ],
    7: [
      scale('offset', '출발점에서 사포까지', 'm', steps(0, 2, 0.5), 1),
      time(0.75, 2, 0.25, 1.75),
    ],
    8: [
      scale('distance', '빗면을 내려갈 거리', 'm', steps(2, 5.5, 0.25), 5),
      scale('stiffness', '용수철 상수 k', 'N/m', [100, 150, 200, 300, 400], 100),
    ],
    9: [
      scale('position', '자석과 Q의 가로 간격', 'm', steps(0, 3, 0.25), 0),
      scale('strength', '1 m에서 당기는 힘', 'N', steps(15, 80, 5), 30),
    ],
    10: [
      scale('extra', 'A에 더할 질량', 'kg', [0, 1, 2, 3], 0),
      time(0.3, 0.8, 0.05, 0.7),
    ],
  };
  const question = (n) => questions.find((q) => q.no === n);
  const massWithClips = (a, side) => clips.reduce((total, m) =>
    total + (a['clip' + m] === side ? m : 0), side === 1 ? question(3).m : question(3).second.m);
  const defaults = (n) => Object.fromEntries(controls[n].map((c) => [c.key, c.initial]));
  const valid = (n, input) => !!input && !!controls[n] && controls[n].every((c) => c.values.includes(input[c.key]));
  const impulse = (target, t, jx, jy = 0) => ({ target, tick: Math.round(t / Physics.dt), jx, jy });
  const strip = (x, width, strength) => Object.fromEntries(
    Array.from({ length: Math.round(10 * width) }, (_, i) => [Math.round(x * 10) + i, { id: 1, strength }]),
  );

  // The trial, the drawing and the copy sent to the laboratory all start
  // with this same configuration. No prediction or answer steers a trajectory.
  function prepare(n, input) {
    const q = structuredClone(question(n));
    const trial = new Experiment(q), world = trial.world;
    if (n === 10) {
      q.duration = 3.25;
      q.measureBoth = true;
    }
    if (!valid(n, input)) throw new RangeError('Invalid puzzle setting');
    switch (n) {
      case 1:
        if (input.surface) world.groundGrip = strip(8 - input.length / 2, input.length, 0.7);
        else world.paint = strip(1, input.length, 0.7);
        break;
      case 2:
        trial.kick = impulse(input.ball ? 'B' : 'A', input.when, 2);
        break;
      case 3:
        q.m = massWithClips(input, 1);
        q.second.m = massWithClips(input, 2);
        break;
      case 4:
        q.pivot.x = q.second.x + input.arm;
        break;
      case 5: {
        const a = input.dir * Math.PI / 4;
        const quarter = Math.PI * (q.spawn.x - q.pivot.x) / (2 * q.v);
        trial.kick = impulse('A', quarter, 10 * Math.cos(a), 10 * Math.sin(a));
        break;
      }
      case 6:
        world.pads = strip(5, 2, input.bounce);
        world.groundGrip = strip(5, 2, input.grip);
        break;
      case 7:
        world.paint = strip(input.offset, 4, 0.4);
        trial.kick = impulse('A', input.when, 8);
        break;
      case 8: {
        // The bottom edge of the end plate rests on the incline. Measure
        // the run-up from the starting centre to the centre at first contact.
        const { c, s } = Mechanics.slope(q, Physics.radius);
        const length = 2, along = input.distance + Physics.radius + length;
        const normal = Physics.halfWidth - Physics.radius;
        world.springs = [{
          id: 1, x: q.spawn.x + along * c + normal * s, y: q.spawn.y - along * s + normal * c,
          angle: 180 - q.slope, length, k: input.stiffness,
        }];
        break;
      }
      case 9:
        world.magnets = [{ id: 1, x: q.pivot.x - input.position, y: 2.5, force: input.strength }];
        break;
      case 10:
        q.m += input.extra;
        trial.kick = impulse('B', input.when, -7.5);
        break;
    }
    trial.nextId = 2;
    return trial;
  }

  // For the two-take film, reproduce a tempting near miss with the same
  // apparatus. Page 6 instead compares the player's two saved successes.
  function contrast(n, input) {
    switch (n) {
      case 2: return { ball: 1, when: 0.6 };
      case 4: return { arm: 0.25 };
      case 6: return null;
      case 7: return { ...input, when: input.when - 0.25 };
      case 9: return { ...input, position: 0 };
      case 10: return { ...input, when: 0.8 };
      default: return defaults(n);
    }
  }

  const speed = (p) => Math.hypot(p.vx, p.vy);
  const cents = (v) => Math.round(v * 100 + 1e-8);
  const same = (v, goal, tolerance = 0) =>
    Number.isFinite(v) && Math.abs(cents(v) - cents(goal)) <= cents(tolerance);
  // The end plate can still oscillate after the ball leaves. Test the
  // visible gap along the slope, not whether compression is exactly zero.
  function springGap(trial, s) {
    const spring = trial.world.springs[0];
    const { along } = Mechanics.slope(trial.level, Physics.radius);
    const face = along(spring) - spring.length + s.compression[0];
    return Math.max(0, face - along(s) - Physics.radius);
  }
  function separated(trial, s = trial.poses.at(-1)) {
    return s.springUsed && springGap(trial, s) > 1e-5;
  }
  function evaluate(trial) {
    const s = trial.sim, q = trial.level;
    if (!s?.done) throw new Error('The trial is still running');
    const v = s.value;
    const released = q.no === 8 && separated(trial);
    let pass = false, peak = 0;
    if (q.no === 6 || q.no === 9) {
      for (const p of trial.poses) {
        if (q.no === 9) peak = Math.max(peak, speed(p));
        else if (p.hits.length === 1) peak = Math.max(peak, p.y);
      }
    }
    if (!s.stopped) switch (q.no) {
      case 1: pass = same(s.hits[0]?.x, 6); break;
      case 2: pass = s.pairHits > 0 && same(v, 5); break;
      case 3: pass = same(s.y - q.spawn.y, 2.25); break;
      case 4: {
        // Compare every permitted hole, without hard-coding the best pivot.
        const best = Math.max(...controls[4][0].values.map((arm) =>
          Mechanics.ideal({ ...q, pivot: { ...q.pivot, x: q.second.x + arm } })));
        pass = same(v, best);
        break;
      }
      case 5: pass = s.turn < 0 && same(v, 3.14); break;
      case 6: pass = same(s.hits[0]?.x, 6) && same(s.hits[1]?.x, 12); break;
      case 7: pass = same(v, 2.5) && same(s.hits[0]?.x, 6); break;
      case 8:
        pass = released && s.vx < 0 && same(v, 5, 0.15);
        break;
      case 9: pass = cents(peak) >= 1200 && same(v, 10, 0.2); break;
      case 10:
        pass = s.pairHits > 0 && same(s.landings?.A?.x, 5) && same(s.landings?.B?.x, 5);
        break;
    }
    const route = q.no === 6 ? (peak < 3 ? 'low' : 'high') : 'win';
    return { pass, route, peak, value: v, released };
  }
  function replay(n, input) {
    const trial = prepare(n, input);
    trial.start();
    trial.seek(Infinity);
    return trial;
  }
  return { controls, question, massWithClips, defaults, valid, prepare, replay, contrast, springGap, separated, evaluate, same, speed };
})();

// Records are local to the red-pencil exam. The unrestricted exam has its
// own existing marks. Store settings, never a mutable physics snapshot.
const Notebook = (() => {
  const chapters = [
    { name: '잘못 찍은 답', pages: [1], need: 1 },
    { name: '옆자리의 내기', pages: [2, 3, 4], need: 2 },
    { name: '정석이의 반격', pages: [5, 6, 7], need: 2 },
    { name: '마지막 종이 울리기 전', pages: [8, 9], need: 1 },
    { name: '같이 쓴 답', pages: [10], need: 1 },
  ];
  const pages = chapters.flatMap((c) => c.pages);
  const chapter = (n) => chapters.find((c) => c.pages.includes(n));
  const routes = (n) => n === 6 ? ['low', 'high'] : ['win'];
  const passed = (book, n) => routes(n).every((r) => !!book.answers[n]?.[r]);
  const count = (book, group = pages) => group.filter((n) => passed(book, n)).length;
  const pending = (book) => chapters.find((c) => count(book, c.pages) < c.need);
  function open(book, n) {
    const i = chapters.indexOf(chapter(n));
    return i >= 0 && chapters.slice(0, i).every((c) => count(book, c.pages) >= c.need);
  }
  // Loading a finished paper used to run eleven experiments on the title
  // screen. Cache the dial positions actually graded by this build. Changing
  // a setting, route or build invalidates its entry. This is a local cache,
  // not an authentication mechanism. Grades still come from a running trial.
  const revision = '/*BUILD_ID*/';
  const cacheKey = (n, route, input) => [n, route, ...Puzzles.controls[n].map(
    (c) => c.values.indexOf(input[c.key]))].join('/');
  function serialize(book) {
    const checks = [];
    for (const n of pages) for (const r of routes(n)) {
      const input = book.answers[n]?.[r];
      if (input) checks.push(cacheKey(n, r, input));
    }
    return JSON.stringify({ ...book, revision, checks });
  }
  function read(raw) {
    const book = { answers: {}, drafts: {}, last: 1 };
    const cached = raw?.revision === revision && Array.isArray(raw.checks) ? raw.checks : [];
    const plain = (n, obj) => Object.fromEntries(Puzzles.controls[n].map(({ key }) => [key, obj[key]]));
    for (const n of pages) {
      if (!open(book, n)) continue;
      for (const r of routes(n)) {
        const a = raw?.answers?.[n]?.[r];
        if (!Puzzles.valid(n, a)) continue;
        // Old saves contain only the dial positions. A valid choice is
        // not necessarily a win, or even the claimed route on page 6.
        if (!cached.includes(cacheKey(n, r, a))) {
          const result = Puzzles.evaluate(Puzzles.replay(n, a));
          if (!result.pass || result.route !== r) continue;
        }
        (book.answers[n] ??= {})[r] = plain(n, a);
      }
      const draft = raw?.drafts?.[n];
      if (Puzzles.valid(n, draft)) book.drafts[n] = plain(n, draft);
    }
    if (pages.includes(raw?.last) && open(book, raw.last)) book.last = raw.last;
    return book;
  }
  function mark(book, n, input, result) {
    const before = count(book);
    const known = !!book.answers[n]?.[result.route];
    if (!result.pass || !open(book, n) || !routes(n).includes(result.route) || !Puzzles.valid(n, input))
      return { first: false, gained: false };
    (book.answers[n] ??= {})[result.route] = { ...input };
    return { first: !known, gained: count(book) > before };
  }
  function next(book, n) {
    const group = pending(book)?.pages ?? pages;
    return [...group.filter((p) => p > n), ...group.filter((p) => p < n)]
      .find((p) => open(book, p) && !passed(book, p));
  }
  return { chapters, pages, chapter, routes, passed, count, pending, open, read, serialize, mark, next };
})();
