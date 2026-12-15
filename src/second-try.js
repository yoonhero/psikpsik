// Wrong answers that can become right. The triples are a display value,
// a reproducible dial setting and a clue about that *other* motion. The
// tests replay each setting. These values never grade a student's run.
const SecondTry = (() => {
  const examples = {
    1: [
      [8, '12', '공중으로 나갈 때까지 속력이 그대로라면 이 거리야.'],
      [6, '02', '사포에서 속력의 제곱이 28만큼 줄어야 해.'],
      [7.07, '00', '수평면에서 속력을 조금만 잃었을 때야.'],
      [4.69, '04', '출발점에서 끝까지 가는 길의 절반이 거칠 때야.'],
      [2.83, '06', '가장 긴 사포를 떨어지기 전에 모두 지나면 여기야.'],
    ],
    2: [
      [4, '07', '두 공이 멀어질 때 A를 밀면 B는 영향을 받지 않아.'],
      [5, '17', 'B가 충돌로 얻은 속력에 1 m/s를 그대로 더한 값이야.'],
      [5.33, '03', '충돌 전에 A를 더 빠르게 만들면 이 속력이 돼.'],
      [4.33, '13', '충돌 전에 B에 준 충격은 두 공이 나눠 가져.'],
      // Only four distinct speeds are possible under the elastic rule.
      // Never offer the perfectly inelastic answer as a playable target.
      [2.67, null, '이 값은 두 공이 붙어서 8 kg·m/s의 운동량을 나눠 가질 때야.'],
    ],
    3: [
      [-2.25, '000', 'A와 B의 질량비가 3 대 2일 때야.'],
      [2.25, '102', 'B의 질량이 A의 1.5배여야 해.'],
      [0, '200', '양쪽의 질량이 같으면 움직이지 않아.'],
      [2.64, '002', 'A가 도르래까지 올라가면 여기서 멈춰.'],
      [-2.64, '001', '반대쪽 B가 도르래에 걸렸을 때 A의 위치야.'],
    ],
    4: [
      [3.22, '0', '힘의 팔이 가장 길 때의 값이야.'],
      [3.33, '1', '돌림힘은 조금 작아도 관성 모멘트가 더 많이 줄어드는 곳이 있어.'],
      [2, '3', 'A와 B가 똑같은 크기의 원을 그릴 때야.'],
      [3, '2', 'A가 그리는 원의 반지름이 B의 두 배일 때야.'],
      [1, '4', '무거운 B가 A보다 두 배 큰 반지름으로 돌아.'],
    ],
    5: [
      [1.57, '2', '막대를 따라 밀면 회전 속도가 그대로야.'],
      [3.14, '0', '같은 속력으로 방향만 바꾸면 한 바퀴만큼 돌아.'],
      [1.05, '4', '달리는 방향으로 충격을 모두 받으면 가장 빨라.'],
      [6.47, '1', '방향을 뒤집고도 천천히 되돌아갈 때야.'],
      [1.11, '3', '달리던 방향으로 비스듬히 밀면 이 시간에 닿아.'],
    ],
    6: [
      [18, '30', '튈 때 가로 속력과 세로 속력의 크기를 모두 유지해야 해.'],
      [12, '10', '첫 착지 뒤에도 앞으로 6 m를 더 가면 돼.'],
      [9, '00', '가로 속력이 6 m/s라면 반 초만 더 날아가면 돼.'],
      [15, '20', '가로 속력을 유지한 채 1.5초 더 날아가면 여기야.'],
      [10.5, '12', '4.5 m/s로 1초 더 날아가면 여기야.'],
    ],
    7: [
      [2.5, '02', '출발부터 수평면 끝까지 1.5초를 써야 해.'],
      [2.33, '01', '출발하자마자 사포를 밟고 다 지난 순간 밀면 이 시간이야.'],
      [3, '05', '처음부터 사포를 밟고 끝까지 느리게 가면 돼.'],
      [2.67, '03', '사포를 지난 뒤 반 초 동안 더 천천히 가 봐.'],
      [2.14, '00', '출발부터 사포를 밟고 그 위에서 일찍 튕기면 돼.'],
    ],
    8: [
      [4.94, '40', '이미 용수철을 떠나 오르막에서 느려지는 순간이야.'],
      [7.12, 'E0', '셔터 직전에야 용수철에 닿아서 아직 빨리 내려가고 있어.'],
      [0.61, 'A0', '용수철이 거의 다 눌려 방향이 바뀌기 직전이야.'],
      [2.99, '00', '일찍 되튕겨 오르막에서 오래 감속한 경우야.'],
      [5.67, '60', '올라가는 도중에도 용수철이 한창 밀고 있는 순간이야.'],
    ],
    9: [
      [13.45, '05', 'Q 바로 아래 자석이 공을 끝까지 당기면 가능해.'],
      [9.96, '65', 'Q까지 중력이 한 일 32 J에 자석이 약 17.6 J을 더한 경우야.'],
      [8.24, 'C5', '자석을 출발점 가까이 옮기면 중력만 있을 때와 비슷해져.'],
      [11.24, '45', 'Q까지 자석이 약 31 J의 일을 한 경우야.'],
      [12.71, '25', '자석이 Q에서 왼쪽으로 조금만 떨어져 있어.'],
    ],
    10: [
      [5, '34', '충돌 직후 B가 12.5 m/s일 때 수평면에서 늦추면 돼.'],
      [12.5, '01', '가장 가벼운 A와 부딪치기 전에 B를 밀면 돼.'],
      [17.5, '31', '가장 무거운 A를 향해 충돌 전에 B를 밀면 여기까지 가.'],
      [2.5, '04', '가벼운 A와 충돌한 B를 수평면에서 늦춰 봐.'],
      [3.75, '14', '충돌 직후 B가 11.25 m/s일 때 수평면에서 늦추면 돼.'],
    ],
  };
  function choices(n, measured) {
    // Leave enough space for the precision of the printed data. In
    // particular, the magnetic work in the question is rounded to 0.01 J.
    const gap = n === 5 ? 0.05 : n === 7 ? 0.08 : n === 9 ? 0.3 : 0.1;
    const other = examples[n].filter(([v]) => Math.abs(measured - v) >= gap - 1e-8).slice(0, 4);
    const values = [...other.map(([v]) => v), measured].sort((a, b) => a - b);
    return { choices: values.map(Margin.fmt), correct: values.indexOf(measured) };
  }
  function task(question, index) {
    const { choices, n, correct } = question;
    const wrong = index !== correct;
    const example = (i) => examples[n].find(([v]) => Margin.fmt(v) === choices[i]);
    const picked = wrong && example(index);
    const reachable = !!picked?.[1];
    const [value, dials, clue] = reachable ? picked :
      examples[n].find(([v, key]) => key && choices.includes(Margin.fmt(v)) && Margin.fmt(v) !== choices[correct]);
    const { input } = Prediction.decode('P2-' + n.toString(36) + '-' + dials);
    return { value: Margin.fmt(value), input, clue, reachable, feedback: picked?.[2] ?? '' };
  }
  return { examples, choices, task };
})();
