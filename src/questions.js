// The question number belongs to the printed sheet. Array indices are stable
// for the separate apparatus drawers of each physical setup.
const questions = [
  {
    no: 1,
    title: '수평 투사',
    kind: 'range',
    m: 1,
    v: 8,
    h: 5,
    n: 1,
    span: 14,
    unit: 'm',
    answers: [4, 6, 8, 10, 12],
    ask: '점 O에서 A가 지면에 처음 닿는 지점까지의 수평 거리는 몇 m인가?',
  },
  {
    no: 7,
    title: '걸린 시간',
    kind: 'time',
    m: 2,
    v: 6,
    h: 5,
    n: 1,
    span: 12,
    unit: 's',
    answers: [1.8, 2, 2.25, 2.5, 3],
    ask: 'A가 출발한 순간부터 지면에 처음 닿을 때까지 걸린 시간은 몇 초인가?',
  },
  {
    no: 6,
    title: '두 번째 착지',
    kind: 'range',
    m: 1,
    v: 6,
    h: 5,
    n: 2,
    span: 24,
    unit: 'm',
    answers: [9, 12, 15, 18, 21],
    ask: '점 O에서 A가 지면에 두 번째로 닿는 지점까지의 수평 거리는 몇 m인가?',
  },
  {
    no: 2,
    title: '두 물체의 충돌',
    kind: 'collision',
    m: 1,
    v: 6,
    h: 0,
    span: 14,
    unit: 'm/s',
    answers: [1, 2, 3, 4, 5],
    spawn: { x: -0.5, y: 0 },
    second: { x: 6.36, y: 0, m: 2 },
    observe: 'B',
    duration: 2,
    text: '수평면에서 질량이 1 kg인 A가 6 m/s의 속력으로 출발하여 정지해 있던 2 kg의 B와 정면으로 충돌한다. 출발 2초 후 B의 속력은 몇 m/s인가?',
    note: 'A와 B 사이의 처음 간격은 6 m이고, 두 물체는 완전 탄성 충돌한다. 마찰과 공기 저항은 무시한다.',
    measure: '2초 후 B의 속력',
  },
  {
    no: 3,
    title: '고정 도르래',
    kind: 'pulley',
    m: 3,
    v: 0,
    h: 0,
    span: 16,
    unit: 'm',
    answers: [1, 1.5, 2, 2.25, 2.5],
    spawn: { x: 3, y: 3.25 },
    second: { x: 6, y: 3.25, m: 2 },
    wheel: { x: 4.5, y: 7.1, r: 1.5 },
    duration: 1.5,
    text: '고정 도르래에 걸린 실의 양 끝에 3 kg인 A와 2 kg인 B를 매달았다. 두 추를 가만히 놓은 후 1.5초 동안 A의 높이는 몇 m 변하는가?',
    note: '중력 가속도는 10 m/s²이고 추는 연직으로만 움직인다. 실은 팽팽하며 실과 도르래의 질량, 마찰은 무시한다.',
    measure: 'A의 높이 변화량',
  },
  {
    no: 4,
    title: '돌림힘',
    kind: 'torque',
    m: 1,
    v: 0,
    h: 0,
    g: 0,
    span: 14,
    unit: 'rad/s',
    answers: [1, 1.5, 2, 2.5, 3],
    spawn: { x: 5.5, y: 3.1 },
    second: { x: 2.5, y: 3.1, m: 2 },
    pivot: { x: 3.5, y: 3.1 },
    force: 6,
    duration: 1.5,
    text: '수평면에서 막대 양 끝에 A와 B를 고정했다. 정지 상태에서 A에 막대와 수직인 6 N의 힘을 계속 가할 때, 1.5초 후 막대의 각속도의 크기는 몇 rad/s인가?',
    note: '막대는 O를 축으로 회전한다. A, B는 질점으로 보고 막대의 질량과 모든 마찰은 무시한다.',
    measure: '막대의 각속도',
  },
  {
    no: 5,
    title: '원운동',
    kind: 'orbit',
    m: 1,
    v: 5,
    h: 0,
    g: 0,
    span: 14,
    unit: 's',
    answers: [0.79, 1.57, 2.36, 3.14, 4.71],
    spawn: { x: 6, y: 3.15 },
    angle: 90,
    pivot: { x: 3.5, y: 3.15 },
    text: '수평면에서 길이 2.5 m인 막대 끝에 고정한 1 kg의 A가 O를 중심으로 등속 원운동을 한다. 속력이 5 m/s일 때 P에서 출발해 맞은편 Q까지 처음 가는 데 몇 초가 걸리는가?',
    note: 'π는 3.14로 계산하며, 막대의 질량과 모든 마찰은 무시한다.',
    measure: 'P에서 Q까지',
  },
  {
    no: 8,
    title: '빗면',
    kind: 'incline',
    m: 1,
    v: 0,
    h: 0,
    span: 16,
    unit: 'm/s',
    answers: [2.5, 5, 7.5, 10, 15],
    spawn: { x: -3, y: 5.5 },
    slope: 30,
    duration: 1.5,
    text: '수평면과 30°를 이루는 빗면 위에 질량이 1 kg인 물체 A를 가만히 놓았다. 출발 1.5초 후 A의 속력은 몇 m/s인가?',
    note: '중력 가속도는 10 m/s²이고, 마찰과 공기 저항은 무시한다.',
    measure: '1.5초 후 A의 속력',
  },
  {
    no: 9,
    title: '막대진자',
    kind: 'pendulum',
    m: 1,
    v: 0,
    h: 0,
    span: 14,
    unit: 'm/s',
    answers: [4, 6, 8, 10, 12],
    spawn: { x: 0.3, y: 6.2 },
    pivot: { x: 3.5, y: 6.2 },
    text: '길이 3.2 m인 막대 끝에 질량이 1 kg인 A를 고정했다. 막대가 수평일 때 가만히 놓으면 A가 최저점 Q를 처음 지날 때의 속력은 몇 m/s인가?',
    note: '중력 가속도는 10 m/s²이다. A는 질점으로 보고, 막대의 질량과 마찰 및 공기 저항은 무시한다.',
    measure: '최저점에서의 속력',
  },
  {
    no: 10,
    title: '충돌과 포물선',
    kind: 'transfer',
    m: 2,
    v: 7.5,
    h: 5,
    span: 16,
    n: 1,
    unit: 'm',
    answers: [5, 7.5, 10, 12.5, 15],
    second: { x: -2, y: 5, m: 1 },
    observe: 'B',
    text: '질량이 2 kg인 A가 7.5 m/s의 속력으로 진행해 정지해 있던 1 kg의 B와 정면으로 탄성 충돌한다. 점 O에서 B가 지면에 처음 닿는 곳까지의 수평 거리는 몇 m인가?',
    note: '중력 가속도는 10 m/s²이고, 마찰과 공기 저항은 무시한다.',
    measure: 'B의 첫 착지점',
  },
];
function problemText(q) {
  const intro =
    q.text ||
    '질량이 ' +
      q.m +
      ' kg인 물체 A가 수평면에서 오른쪽으로 ' +
      q.v +
      ' m/s의 속력으로 출발하여 점 P를 지난다. ' +
      q.ask;
  const note =
    q.note ||
    '중력 가속도는 10 m/s²이고, ' +
      (q.n === 2 ? '지면과의 충돌은 완전 탄성 충돌이며, ' : '') +
      '공기 저항과 마찰은 무시한다.';
  return (intro + '<small>(단, ' + note + ')</small>').replace(
    /\d+(?:\.\d+)? (?:m\/s²|m\/s|rad\/s|kg|m|N)/g,
    '<span>$&</span>',
  );
}

// The paths on the exam sheet are the unlock rules. Either end of a fork
// is enough, so the player can always walk away from a difficult problem.
const Routes = {
  passed(scores, n) {
    return scores[n] === 'both' || scores[n] === 'me';
  },
  links(n) {
    return n > 5 && n < 10 ? [n - 5, n - 4] : [];
  },
  completed(scores) {
    return [6, 7, 8, 9].filter((i) => this.passed(scores, i)).length;
  },
  open(scores, n) {
    if (n <= 5) return true;
    if (n === 10) return this.completed(scores) >= 2;
    return this.links(n).some((i) => this.passed(scores, i));
  },
  record(scores, n, winner) {
    if (scores[n] === 'me' || (this.passed(scores, n) && winner !== 'me')) return;
    scores[n] = winner;
  },
};
