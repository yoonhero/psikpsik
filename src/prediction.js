// A question on the back of the paper is just a versioned tuple of dial
// positions. Never accept a saved answer, code, or world from a shared URL.
const Prediction = (() => {
  const letter = (i) => i.toString(36).toUpperCase();
  const encode = (n, a, version = 2) => 'P' + version + '-' + letter(n) + '-' + Puzzles.controls[n]
    .map(({ key, values }) => letter(values.indexOf(a[key]))).join('');
  function decode(text) {
    if (typeof text !== 'string' || !/^P[12]-[1-9A]-[0-9A-Z]{1,3}$/i.test(text)) return null;
    const n = parseInt(text[3], 36), input = {}, version = Number(text[1]);
    for (const [i, c] of Puzzles.controls[n].entries()) input[c.key] = c.values[parseInt(text[5 + i], 36)];
    return Puzzles.valid(n, input) && encode(n, input, version) === text.toUpperCase() ? { n, input, version } : null;
  }

  const numbers = ['①', '②', '③', '④', '⑤'];
  const questions = {
    1: 'A가 처음 착지한 곳은 O에서 몇 m 떨어져 있을까?',
    2: '출발 2초 뒤 B의 속력은 몇 m/s일까?',
    3: '1.5초 뒤 A의 높이 변화는 몇 m일까? 위쪽을 (+)로 본다.',
    4: '1.5초 뒤 막대의 각속력은 몇 rad/s일까?',
    5: 'P에서 출발해 Q에 처음 도착할 때까지 몇 초가 걸릴까?',
    6: 'A의 두 번째 착지점은 O에서 몇 m 떨어져 있을까?',
    7: '출발부터 첫 착지까지 몇 초가 걸릴까?',
    8: '출발 1.5초 뒤 A의 속력은 몇 m/s일까?',
    9: '진자가 최저점 Q를 지날 때의 속력은 몇 m/s일까?',
    10: 'B의 첫 착지점은 O에서 몇 m 떨어져 있을까?',
  };
  function setup(n, a) {
    const fmt = Margin.fmt;
    switch (n) {
      case 1: return (a.surface ? '지면' : '수평면') + '에 사포 ' + a.length + ' m를 붙였다.';
      case 2: return fmt(a.when) + '초에 ' + (a.ball ? 'B' : 'A') + '에 오른쪽으로 2 N·s의 충격을 준다.' +
        (a.when === 1 ? ' 충격 직후 충돌한다.' : '');
      case 3: return 'A는 ' + Puzzles.massWithClips(a, 1) + ' kg, B는 ' +
        Puzzles.massWithClips(a, 2) + ' kg. 두 추를 동시에 놓는다.';
      case 4: return 'B에서 축까지 ' + a.arm + ' m · A에 막대와 수직으로 6 N을 계속 가한다.';
      case 5: return '꼭대기에서 ' + Puzzles.controls[5][0].labels[a.dir] + ' 방향으로 10 N·s의 충격을 준다.';
      case 6: return '첫 착지점의 반발 계수 ' + fmt(a.bounce) + ' · 마찰 계수 ' + fmt(a.grip);
      case 7: return '길이 4 m인 사포의 시작점 ' + a.offset + ' m · ' + fmt(a.when) + '초에 오른쪽으로 8 N·s';
      case 8: return '빗면을 ' + a.distance + ' m 내려와 ' + a.stiffness + ' N/m 용수철의 끝판에 반발 없이 닿는다.';
      case 9: {
        const { level: q, world } = Puzzles.prepare(n, a);
        const bottom = { x: q.pivot.x, y: q.pivot.y - (q.pivot.x - q.spawn.x) };
        const work = Magnet.work(world.magnets[0], q.spawn, bottom);
        return (a.position ? 'Q 왼쪽 ' + a.position + ' m' : 'Q 바로 아래') +
          '에 자석 (1 m에서 ' + a.strength + ' N) · Q까지 자석이 한 일은 약 ' + fmt(work) + ' J';
      }
      case 10: return 'A는 ' + (Puzzles.question(n).m + a.extra) + ' kg. ' +
        fmt(a.when) + '초에 B에 왼쪽으로 7.5 N·s의 충격을 준다.';
    }
  }
  function read(n, s) {
    if (n === 3) return s.y - Puzzles.question(3).spawn.y;
    if (n === 10) return s.landings.B.x;
    return s.value;
  }
  function insight(n, trial, a) {
    const f = Margin.fmt;
    const s = trial.poses.at(-1);
    switch (n) {
      case 1: return a.surface ? '지면의 사포는 첫 착지점을 바꾸지 못해.' :
        '수평 속력이 ' + f(s.vx) + ' m/s로 줄고, 1초 동안 떨어졌어.';
      case 2: return s.kickTime <= s.pairTime ? '먼저 튕기면 충돌할 때 두 공의 속도가 함께 바뀌어.' :
        a.ball ? '충돌 뒤 B만 1 m/s 더 빨라졌어.' : '이미 멀어지는 A를 튕겨도 B의 속력은 그대로야.';
      case 3:
        if (s.lastContact) return '추가 도르래에 닿았어. 더 올라갈 수는 없지.';
        if (Puzzles.same(s.value, 0)) return '양쪽 질량이 같아서 움직이지 않았어.';
        return s.y > Puzzles.question(3).spawn.y ? 'B가 더 무거워서 A가 위로 올라갔어.' :
          'A가 더 무거우니 높이 변화는 음수야.';
      case 4: return '힘의 팔은 ' + (3 - a.arm) + ' m야. 축을 옮기면 관성 모멘트도 바뀌지.';
      case 5: return s.turn < 0 ? '꼭대기에서 방향이 바뀌어 아래쪽을 거쳤어.' :
        '접선 방향의 충격만 회전 속도를 바꿀 수 있어.';
      case 6: return '6 m에서 튀어 오른 뒤 ' + f(s.vx) + ' m/s로 ' +
        f(s.hits[1].t - s.hits[0].t) + '초 더 날아갔어.';
      case 7: return '수평면에서 ' + f(s.t - 1) + '초, 떨어지는 데 1초야.';
      case 8: return !s.springUsed ? '아직 용수철에 닿기 전이야.' :
        Puzzles.separated(trial) ? '이미 용수철을 떠났어. 올라가며 느려지고 있어.' : '이때는 아직 용수철이 눌려 있어.';
      case 9: return '중력이 한 일은 32 J야. 자석이 한 일을 더하면 Q에서의 운동 에너지야.';
      case 10: return s.kickTime <= s.pairTime ? '충돌 전에 B를 밀어서 A와 더 세게 부딪쳤어.' :
        'B를 왼쪽으로 튕겨서 가로 속도가 7.5 m/s 줄었어.';
    }
  }
  // Preserve the order of the five choices in already exported P1 films.
  function legacy(n, code, value) {
    const step = [0, 100, 33, 100, 45, 79, 150, 25, 75, 125, 250][n];
    const seed = [...code].reduce((v, c) => v * 31 + c.charCodeAt(0), 0);
    const lo = n === 3 ? -280 : 0;
    const hi = [0, 800, 650, 280, 380, 750, 1900, 350, 850, 1800, 2000][n];
    const min = Math.max(0, 4 - Math.floor((hi - value) / step));
    const max = Math.min(4, Math.floor((value - lo) / step));
    const correct = min + seed % (max - min + 1);
    const choices = numbers.map((_, i) => ((value + (i - correct) * step) / 100).toFixed(2));
    return { choices, correct };
  }
  function create(trial, input, version = 2) {
    const n = trial.level.no, s = trial.poses.at(-1);
    if (!s?.done || s.stopped) throw new Error('Incomplete trial');
    const code = encode(n, input, version);
    const cents = Math.round(read(n, s) * 100 + 1e-8);
    const options = version === 1 ? legacy(n, code, cents) : SecondTry.choices(n, cents / 100);
    return { n, code, version, ...options, ask: questions[n], setup: setup(n, input),
      insight: insight(n, trial, input), unit: trial.level.unit };
  }
  return { encode, decode, create, questions, setup, numbers };
})();
