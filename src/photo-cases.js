// The photographs in the after-school puzzles come from the same solver
// as the main paper. Their order on the contact sheet is never the key.
const PhotoCases = (() => {
  const pages = [
    {
      id: 1, need: 4, title: '뒤섞인 네 장',
      goal: '빗면을 내려와 용수철에 튕긴 공이다. 사진 네 장을 찍은 순서대로 골라라.',
      facts: '화살표는 공의 운동 방향이다. 공은 한 번만 되튀었다.',
      line: '사진에 시간이 안 찍혔어. 모양이 똑같은 게 두 쌍이나 돼.',
      hint: '내려오는 두 장부터 봐. 어느 쪽이 용수철을 더 누르고 있지?',
      action: '순서 확인',
    },
    {
      id: 2, need: 2, title: '두 번의 셔터',
      goal: '공이 튀어 오른 뒤 1초 간격으로 찍은 두 장의 높이가 같다. 두 순간을 찾아라.',
      facts: '첫 착지부터의 시각을 표시했다. 공기 저항은 무시한다.',
      line: '두 장을 포개면 높이가 딱 맞았어. 어디였지?',
      hint: '꼭대기까지 올라갈 때와 같은 높이로 돌아올 때 걸리는 시간은 같아.',
      action: '두 장 포개기',
    },
    {
      id: 3, need: 1, title: '빠진 한 번',
      goal: 'A나 B에 오른쪽으로 2 N·s의 충격을 한 번 줬다. 깜빡하고 안 준 사진 한 장을 찾아라.',
      facts: '처음에 A는 1 kg, 오른쪽 6 m/s이고 B는 2 kg, 정지 상태다. 마찰은 없다.',
      line: '두 공이 부딪치고 나면 어느 쪽을 밀었는지 모르겠어.',
      hint: '오른쪽을 양으로 두고 A와 B의 운동량을 더해 봐. 처음엔 합이 6 kg·m/s야.',
      action: '이 사진 지목',
    },
  ];
  function negatives(id) {
    if (id === 1) return [Puzzles.prepare(8, { distance: 3, stiffness: 100 })];
    if (id === 2) return [Puzzles.prepare(6, { bounce: 1, grip: 0.15 })];
    const pair = (ball) => Puzzles.prepare(2, { ball, when: 1.2 });
    const missing = pair(0);
    missing.kick = null;
    return [pair(1), missing, pair(0)];
  }
  function closest(poses, error) {
    let best, distance = Infinity;
    poses.forEach((p) => {
      const d = error(p);
      if (d < distance) { best = p; distance = d; }
    });
    return best;
  }
  function develop(id, records) {
    const [r] = records;
    if (id === 1) {
      // Two pairs at similar positions, but moving in opposite directions.
      // Select them by the actual separation or compression, not by time.
      return [[-1, true], [1, false], [-1, false], [1, true]].map(([sign, pressed]) => {
        const p = closest(r.poses, (p) => {
          if (sign * p.vx <= 0 || pressed !== (p.compression[0] > 0.01)) return Infinity;
          return pressed ? Math.abs(p.compression[0] - 0.31) : Math.abs(Puzzles.springGap(r, p) - 0.28);
        });
        return { p, compression: p.compression[0], gap: Puzzles.springGap(r, p), t: p.t };
      });
    }
    if (id === 2) {
      const hit = r.sim.hits[0].t;
      return Array.from({ length: 7 }, (_, i) => {
        const p = closest(r.poses, (p) => Math.abs(p.t - hit - (i + 1) / 4));
        return { p, t: p.t - hit };
      });
    }
    return records.map((run) => {
      const p = run.sim, b = p.others[0], q = run.level;
      const momentum = (a, b) => q.m * a.vx + q.second.m * b.vx;
      const initial = momentum(run.poses[0], run.poses[0].others[0]);
      return { p, b, initial, total: momentum(p, b), t: p.t };
    });
  }
  function pick(page, selected, i) {
    if (selected.includes(i)) return selected.filter((j) => i !== j);
    const next = [...selected, i].slice(-page.need);
    return page.id === 2 ? next.sort((a, b) => a - b) : next;
  }
  function judge(page, shots, selected) {
    if (selected.length !== page.need || new Set(selected).size !== page.need ||
      selected.some((i) => !Number.isInteger(i) || !shots[i])) return null;
    const [a, b] = selected.map((i) => shots[i]);
    const fmt = Margin.fmt;
    if (page.id === 1) {
      const pass = selected.every((i, j) => !j || shots[selected[j - 1]].t < shots[i].t);
      const line = pass ? '한 번 눌렸다가 다시 펴졌어. 같은 자리를 두 번 지나도 방향은 반대네.' :
        a.p.vx < 0 ? '첫 장에서 벌써 올라가고 있어. 공은 위에서 놓았어.' :
        a.compression > 0.01 ? '처음부터 눌려 있네. 용수철에 닿기 전 장면은 어디 갔지?' :
        b.p.vx < 0 ? '내려가는 사진이 하나 더 남았어.' : '올라갈 때는 용수철이 먼저 펴져.';
      return { pass, line };
    }
    if (page.id === 2) {
      const interval = Math.abs(a.t - b.t);
      const time = Puzzles.same(interval, 1), height = Puzzles.same(a.p.y, b.p.y);
      const line = time && height ? '두 장 모두 ' + fmt(a.p.y) + ' m야. 위아래로 움직이는 방향은 반대였네!' :
        height ? '높이는 맞아. 두 장 사이가 ' + fmt(interval) + '초야.' :
        time ? '1초는 맞아. 꼭대기가 두 장 사이의 한가운데에 오게 해 볼까?' :
        '두 장 사이가 ' + fmt(interval) + '초고 높이도 달라. 한 조건씩 맞춰 보자.';
      return { pass: time && height, line };
    }
    const pass = Puzzles.same(a.total, a.initial);
    return { pass, line: pass ?
      '충돌만으로는 두 공의 운동량 합이 바뀌지 않아. 이 한 장만 처음과 같은 6 kg·m/s야.' :
      '이 사진의 운동량 합은 ' + fmt(a.total) + ' kg·m/s야. 처음보다 2만큼 늘었어.' };
  }
  return { pages, negatives, develop, pick, judge };
})();
