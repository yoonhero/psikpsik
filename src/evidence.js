// An impulse is applied at the START of a physics step. Scrubbing the
// set-up therefore needs the unforced pose at tick k, and the first pose
// showing the effect is k + 1. Never advance the trial used for grading.
const Evidence = (() => {
  function preview(n, input, previous) {
    const apparatus = n === 7 ? input.offset : n === 10 ? input.extra : null;
    if (previous?.n === n && previous.apparatus === apparatus) return previous;
    const record = Puzzles.prepare(n, input);
    record.kick = null;
    record.start();
    return { n, apparatus, record };
  }
  const fmt = Margin.fmt;
  const velocity = (v) => (Math.abs(v) < 0.005 ? '정지' :
    (v < 0 ? '← ' : '→ ') + fmt(Math.abs(v)) + ' m/s');
  function before(n, s, input) {
    if (n === 7) {
      const edge = -2 + input.offset;
      return (s.x >= 0 ? '공중' : s.x < edge - 1e-6 ? '사포 위' : '사포 끝을 지남') +
        ' · A ' + velocity(s.vx);
    }
    const b = s.others[0];
    const gap = b.x - s.x - 2 * Physics.radius;
    const stage = !s.pairHits ? (gap <= 1e-6 ? '두 공이 닿는 순간' : '충돌 전') :
      n === 10 && b.x >= 0 ? 'B가 공중에 있음' : '충돌 후';
    return stage + ' · ' + (n === 10 || input.ball ? 'B ' + velocity(b.vx) : 'A ' + velocity(s.vx));
  }
  // Every link is backed by a pose from this run. Keep continuous event
  // times for the captions (e.g. a floor crossing inside one solver step).
  function moments(trial, input) {
    const { poses, end, level: q, kick } = trial, s = poses[end];
    const events = [];
    function add(tick, label, detail, time = poses[tick]?.t) {
      if (!poses[tick]) return;
      events.push({ tick, label, detail, time });
    }
    const first = (fn) => poses.findIndex(fn);
    const ball = (p, id) => trial.at(id, p);
    const v = (p) => fmt(Puzzles.speed(p)) + ' m/s';
    const pair = (i) => {
      const p = poses[i];
      return 'A ' + velocity(p.vx) + ' · B ' + velocity(p.others[0].vx);
    };
    function ledge(id) {
      const i = first((p) => ball(p, id).x >= 0);
      if (i < 1) return;
      const a = ball(poses[i - 1], id), b = ball(poses[i], id);
      const t = poses[i - 1].t + (poses[i].t - poses[i - 1].t) * (-a.x) / (b.x - a.x);
      add(i, id + ' 이탈', 'P에서 ' + id + ' ' + velocity(b.vx), t);
    }
    function collision() {
      const i = first((p) => p.pairHits > 0);
      if (i > 0) add(i, '충돌', pair(i), poses[i].pairTime);
    }
    function push() {
      if (!s.kickUsed) return;
      const i = kick.tick, id = kick.target;
      const incoming = ball(poses[i], id), outgoing = ball(poses[i + 1], id);
      const together = poses[i + 1].pairHits > poses[i].pairHits;
      // When both impulses share a frame, the only state before the
      // collision is the incoming velocity plus the applied J/m.
      const vx = together ? incoming.vx + kick.jx / (id === 'A' ? q.m : q.second.m) : outgoing.vx;
      const note = together ? '충돌 직전 ' : '튕긴 뒤 ';
      add(together ? i : i + 1, id + ' 튕김', note + id + ' ' + velocity(vx), s.kickTime);
    }
    function flight(i) {
      const hit = s.hits[i];
      if (!hit) return;
      add(first((p) => p.hits.length > i), i ? '두 번째' : '첫 착지',
        'O에서 ' + fmt(hit.x) + ' m', hit.t);
    }
    function extremum(score) {
      let best = -Infinity, tick = -1;
      poses.forEach((p, i) => {
        const x = score(p);
        if (x > best) { best = x; tick = i; }
      });
      return tick;
    }
    switch (q.no) {
      case 1: {
        if (!input.surface) {
          const i = first((p) => p.x >= -5 + input.length);
          if (i >= 0) add(i, '사포 끝', 'A ' + velocity(poses[i].vx));
        }
        ledge('A');
        flight(0);
        break;
      }
      case 2:
        push();
        collision();
        add(end, '측정', 'B ' + v(s.others[0]));
        break;
      case 3: {
        add(0, '출발', 'A ' + q.m + ' kg · B ' + q.second.m + ' kg');
        const i = first((p) => p.t >= 1 - 1e-8);
        if (i > 0 && i < end) add(i, '1초 뒤', Margin.measure(3, poses[i]));
        add(end, s.lastContact ? '접촉' : '측정', Margin.measure(3, s));
        break;
      }
      case 4: {
        const mid = Math.round(end / 2);
        add(0, '출발', '힘의 팔 ' + fmt(q.spawn.x - q.pivot.x) + ' m');
        add(mid, '중간', Margin.measure(4, poses[mid]));
        add(end, '측정', Margin.measure(4, s));
        break;
      }
      case 5: {
        const p = poses[kick.tick];
        if (p) add(kick.tick, '꼭대기', '튕기기 전 ' + velocity(p.vx));
        push();
        add(end, s.stopped ? '종료' : 'Q 도착', Margin.measure(5, s));
        break;
      }
      case 6: {
        flight(0);
        const i = extremum((p) => p.hits.length === 1 ? p.y : -Infinity);
        if (i >= 0) add(i, '최고점', '높이 ' + fmt(poses[i].y) + ' m · ' + velocity(poses[i].vx));
        flight(1);
        break;
      }
      case 7: {
        const i = first((p) => p.x >= -2 + input.offset - 1e-6);
        if (i >= 0) add(i, '사포 끝', 'A ' + velocity(poses[i].vx));
        push();
        ledge('A');
        flight(0);
        break;
      }
      case 8: {
        const i = first((p) => p.springUsed);
        if (i > 0) add(i, '접촉', '닿기 직전 ' + v(poses[i - 1]));
        const turn = first((p) => p.springUsed && p.vx < 0);
        if (turn > 0) add(turn, '반전', '용수철이 ' + fmt(poses[turn].compression[0]) + ' m 줄어듦');
        const free = first((p) => Puzzles.separated(trial, p));
        if (free > 0) add(free, '분리', Margin.measure(8, poses[free]));
        add(end, '촬영', Margin.measure(8, s));
        break;
      }
      case 9: {
        const i = extremum(Puzzles.speed);
        add(0, '출발', 'A ' + v(poses[0]));
        if (i < end) add(i, '최고 속력', '최고 ' + v(poses[i]));
        add(end, i === end ? 'Q에서 최고' : 'Q 도착', 'Q ' + v(s));
        break;
      }
      case 10:
        push();
        collision();
        ledge('B');
        for (const [id, hit] of Object.entries(s.landings ?? {})) {
          add(first((p) => !!p.landings?.[id]), id + ' 착지', id + ' · O에서 ' + fmt(hit.x) + ' m', hit.t);
        }
        break;
    }
    return events.sort((a, b) => a.tick - b.tick || a.time - b.time);
  }
  return { preview, before, moments };
})();
