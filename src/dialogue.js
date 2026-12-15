// Two panels. Let the classmate react to an observed event before
// showing the marking strip. The solved number stays on the paper.
function conversation({ actual: s, grade, world, level: q, mine, ideal }) {
  const pair = (a, x, b, y) => [
    [a, x],
    [b, y],
  ];
  const wins = grade.winner === 'me',
    same = mine === ideal,
    exact = grade.error === 0;
  const clean = !(
    s.windUsed ||
    s.magnetUsed ||
    s.sandUsed ||
    s.lineHits ||
    s.springUsed ||
    s.kickUsed ||
    s.roughUsed ||
    s.padUsed ||
    s.motorUsed
  );
  const noChange = grade.npcError === 0;
  if (s.stopped === 'table') return pair('normal', '얘 왜 안 와?', 'confused', '아직 책상 위야?');
  if (s.stopped && s.rodHit)
    return pair('confused', '공 지나갈 자리는 되는데…', 'annoyed', '아. 막대가 걸렸네.');
  if (s.stopped && q.pivot) return pair('normal', 'Q 지날 때 눌러 달라며.', 'annoyed', '나 손가락 아파.');
  if (s.stopped && q.second && !s.pairHits)
    return pair('normal', '둘이 만나면 불러 줘.', 'confused', '…아예 못 만나?');
  if (s.stopped && q.n === 2 && s.hits.length === 1)
    return pair('confused', '한 번 닿고 쭉 가잖아.', 'normal', '두 번째는 뭐라고 써?');
  if (s.stopped) return pair('normal', '아까부터 보고 있는데…', 'annoyed', '나 다음 문제 좀 풀자.');
  if (s.high >= 100)
    return pair('confused', '뭐야. 천장에 저거.', 'shock', q.observe === 'B' ? 'B야?' : '저게 A라고?');
  if (s.far >= 55) return pair('normal', '내 자가 여기까지거든.', 'confused', '네 것도 좀 줘 봐.');
  if (s.hits.at(-1)?.x < -8) return pair('confused', '왼쪽으로 갔어?', 'normal', '아, 거리니까 부호 빼고.');
  if (s.motorUsed && (s.hingeUsed || q.pivot)) {
    if (q.kind === 'torque' && s.angularSpeed < -0.01)
      return pair('confused', '힘은 이쪽인데…', 'shock', '모터 거꾸로 달았어?');
    if (q.kind === 'orbit') {
      if (s.turn < 0) return pair('shock', '잠깐, 그쪽으로 돌아?', 'happy', '건너편에서 만나긴 하네.');
      if (s.t < ideal - .005) return pair('shock', '벌써 Q야?', 'confused', '모터 보다가 시계 놓쳤어.');
      if (s.t > ideal + .005) return pair('normal', '나 시계 다시 봤어.', 'confused', '모터 달고 더 늦게 와?');
      return pair('normal', '내 시계랑 맞춰 봐.', 'happy', '모터까지 달고 나랑 똑같네.');
    }
    if (q.pivot && s.value < 0.01)
      return pair('normal', '진짜 안 움직이네.', 'confused', '모터가 버티고 있는 거야?');
    return wins
      ? pair('confused', '여기 동그라미 안에 M…', 'annoyed', '나 질량인 줄 알았잖아.')
      : pair('normal', '힘껏 돌린 거 맞아?', 'smug', '나도 샤프로 한번 돌려 볼까?');
  }
  if (s.rodHit) return pair('confused', '공은 안 닿았는데?', 'shock', '아, 막대 끝!');
  if (q.kind === 'collision') {
    if (!s.pairHits) return pair('normal', '충돌 직후에 B가…', 'confused', '잠깐. 쟤네 안 부딪혔어.');
    if (s.pairHits > 1) return pair('shock', '또 부딪혔어?', 'annoyed', '나 방금 다 풀었는데.');
    if (s.kickTarget === 'B' && s.kickTime >= s.pairTime)
      return pair(
        'normal',
        '부딪힐 때까진 맞았거든.',
        wins ? 'annoyed' : 'smug',
        wins ? '그다음에 네가 쳤잖아.' : '한 번 더 친 거 봤어.',
      );
    if (s.kickTarget === 'B')
      return pair(
        'confused',
        'B가 먼저 움직였어.',
        wins ? 'annoyed' : 'smug',
        wins ? '그럼 정지해 있다고 왜 써 놔.' : '그래도 내 쪽이네?',
      );
    if (s.roughUsed) {
      const meeting = (q.second.x - q.spawn.x - 2 * Physics.radius) / q.v;
      return s.pairTime > meeting + .005
        ? pair('confused', '왜 이렇게 늦게 부딪혔지?', 'shock', '아, 바닥에 사포 붙였어?')
        : pair('normal', '나 방금 두 소리 들었어.', 'confused', '쿵 말고, 종이 긁는 소리.');
    }
  }
  if (q.kind === 'pulley' && s.y > q.spawn.y + 0.01)
    return pair('shock', '어? 무거운 추가 올라가.', 'confused', '나 그림 거꾸로 봤나?');
  if (q.kind === 'pulley' && s.magnetUsed)
    return pair('normal', '줄만 따라가고 있었는데.', 'shock', '저기 자석은 왜 있어?');
  if (q.kind === 'torque' && s.angularSpeed < -0.01)
    return pair('shock', '반대로 도는데?', 'normal', '아, 각속도의 크기.');
  if (q.kind === 'orbit' && s.turn < 0)
    return pair('confused', '그쪽으로도 가 보게?', 'happy', '그러네. Q는 한 군데네.');
  if (s.kickUsed && q.pivot && noChange)
    return pair('normal', '방금 손 나왔잖아.', 'confused', '근데 답은 왜 그대로지?');
  if (s.firstFloorGrip && q.n === 1 && noChange)
    return pair('normal', '바닥에다 사포 붙였어?', 'smug', '닿는 데까지만 재는데?');
  if (s.padUsed && q.n === 1 && noChange)
    return pair('confused', '여기 고무 깔아 놨어?', 'happy', '나도 한 번 튄 다음이 궁금해.');
  if (s.roughUsed && noChange)
    return pair('confused', '사포 붙인 데가 어디야?', 'smug', '아, 벌써 지나갔어?');
  if (s.sandUsed) {
    if (noChange || grade.npcError < 0.2) return pair('normal', '모래가 묻긴 했네.', 'smug', '한두 알쯤?');
    if (wins)
      return pair('confused', '여기서 갑자기 느려졌거든.', 'annoyed', '나 이거 지우개 똥인 줄 알았어.');
    return pair('normal', '좀 더 두껍게 칠해 보지.', 'happy', '아슬아슬했어.');
  }
  if (clean && world.fans.some((f) => f.power))
    return pair('normal', '그거 그냥…', 'smug', '나한테 틀어 주면 안 돼?');
  if (clean && world.lines.length) return pair('normal', '지금 저 판…', 'happy', '한 번도 안 썼지?');
  if (clean && world.magnets.length)
    return pair('confused', '저기 자석도 있었어?', 'normal', '조금 더 붙여 봐.');
  if (clean && world.sand.length) return pair('normal', '지나갔어?', 'confused', '옆으로 빗나갔는데?');
  if (clean && world.springs.length)
    return pair('normal', '한 번만 더 해 봐.', 'happy', '용수철 눌리는 거 보고 싶어.');
  if (clean) {
    switch (q.kind) {
      case 'collision':
        return same
          ? pair('confused', 'A가 뒤로 가는 거 맞지?', 'happy', '아, 부호 맞네.')
          : pair('confused', '너 혹시 A 구했어?', 'normal', '나도 첨에 걔 구했어.');
      case 'pulley':
        return same
          ? pair('normal', '나 처음엔 실이 막 늘어났어.', 'happy', '둘 다 아래로 그렸더라.')
          : pair('normal', '올라간 것도 더했어?', 'confused', 'A만 물어봤잖아.');
      case 'torque':
        return same
          ? pair('normal', '단위 뭐라고 썼어?', 'happy', '아, 나랑 같네.')
          : pair('normal', '이쪽에 하나 더 있잖아.', 'confused', '얘도 같이 돌지 않아?');
      case 'orbit':
        return same
          ? pair('normal', '여기 P, 반대쪽이 Q.', 'happy', '딱 반 바퀴네.')
          : pair('normal', 'Q가 여기야.', 'confused', '너 한 바퀴 다 갔어?');
      case 'incline':
        return same
          ? pair('normal', '삼십 도 맞네.', 'happy', '괜히 각도기 빌렸다.')
          : pair('normal', '삼십 도는 여기.', 'confused', '네가 표시한 덴 육십 도 아냐?');
      case 'pendulum':
        return same
          ? pair('normal', '너 식 한 줄이야?', 'annoyed', '나 뒷장까지 썼는데.')
          : pair('normal', '놓을 때 여기였잖아.', 'normal', '막대 길이만큼 내려왔네.');
      case 'transfer':
        return same
          ? pair('happy', '다 풀었다!', 'confused', '…뒷장 있어?')
          : pair('confused', '너 어느 공 봤어?', 'normal', '난 B 쫓아갔는데.');
      case 'time':
        return same
          ? pair('normal', '너도 그거 썼어?', 'happy', '그럼 안 고쳐야겠다.')
          : pair('normal', '언제부터 쟀어?', 'confused', '책상 위에서부터 아냐?');
      default:
        if (q.n === 2)
          return same
            ? pair('normal', '검산을 세 번이나 했어.', 'happy', '맞긴 맞았네.')
            : pair('normal', '여기, 두 번째.', 'smug', '나도 처음엔 못 봤어.');
        return same
          ? pair('normal', '너도 이거야?', 'happy', '아까 지울 뻔했어.')
          : pair('normal', '떨어지는 데 딱 1초잖아.', 'confused', '넌 어디서부터 쟀어?');
    }
  }
  if (s.springPeak > 0.01 && s.lineHits)
    return pair('confused', '쌤, 얘랑 저랑 문제가 달라요.', 'annoyed', '…둘 다 홀수형인데요?');
  if (grade.winner === 'both') return pair('normal', '그거 다 하고도…', 'happy', '우리 같은 답이네.');
  if (grade.winner === 'tie')
    return same
      ? pair('normal', '똑같은 거 골랐네.', 'confused', '근데 둘 다 틀린 거야?')
      : pair('confused', '딱 중간이네.', 'happy', '가위바위보 할래?');
  if (s.hingeUsed)
    return wins
      ? pair('shock', '저게 도는 거였어?', 'annoyed', '나 고정인 줄 알았지.')
      : pair('normal', '한 바퀴… 두 바퀴…', 'smug', '어쨌든 내가 더 가깝지?');
  if (s.kickUsed) {
    if (q.kind === 'pulley') return pair('normal', '지금 B도 움직였어.', 'confused', '아, 실로 이어져 있지.');
    if (q.kind === 'pendulum') return pair('normal', '그냥 놓으랬잖아.', 'annoyed', '손만 펴라고.');
    if (q.kind === 'orbit' && wins)
      return pair(
        'confused',
        s.t > ideal ? 'Q가 그렇게 멀었나?' : '벌써 반 바퀴야?',
        'annoyed',
        '스톱워치 다시 눌러 봐.',
      );
    if (q.kind === 'time' && wins)
      return pair('normal', '같이 시작했잖아.', 'confused', '잠깐, 반대 손 좀 봐.');
    if (q.n === 2 && wins)
      return s.kickTime >= s.hits[0].t
        ? pair('normal', '첫 번째는 나랑 같았는데.', 'shock', '튄 다음에 쳐도 돼?')
        : pair('normal', '나 첫 번째까진 따라갔거든.', 'confused', '두 번째는 손가락이 모자라.');
    if (q.kind === 'incline' && wins)
      return pair('normal', '가만히 놓으라고 했는데.', 'annoyed', '손에 힘 꽉 줬잖아.');
    if (q.kind === 'transfer' && wins)
      return s.kickTarget === 'B'
        ? pair('shock', '어? B한테 무슨 짓 했어?', 'confused', 'A만 보고 있었는데.')
        : pair('normal', '네가 건드린 건 A잖아.', 'shock', '근데 내 B가 틀렸어.');
    if (q.kind === 'torque' && wins)
      return pair('normal', '문제에 힘이 하나였는데.', 'annoyed', '네 손은 몇 뉴턴인데?');
    if (exact && wins) return pair('shock', '방금 손으로 쳤지?', 'confused', '그걸 어떻게 딱 맞춰?');
    return wins
      ? pair('shock', '어, 잠깐.', 'annoyed', '네 손 치워 봐.')
      : pair('normal', '방금 친 거 봤어.', 'smug', '안 쳤으면 맞혔겠다.');
  }
  if (s.curveUsed)
    return wins
      ? pair('confused', '자 좀 줘 봐.', 'annoyed', '이거 휘었잖아.')
      : pair('confused', '저기서 다시 올라오네?', 'happy', '한 번 더 돌려 봐.');
  if (s.magnetUsed)
    return world.magnets.length > 1
      ? pair('confused', '쟤 어디로 가는 거야?', 'annoyed', '하나씩만 해 봐.')
      : pair('normal', '잠깐만.', 'confused', '이거 쇠공이었어?');
  if (s.springUsed && q.kind === 'incline' && s.vx < 0)
    return pair('shock', '잠깐, 지금 올라가잖아.', 'normal', '…아. 방향은 안 물어봤지.');
  if (s.springUsed)
    return s.springPeak < 0.01
      ? pair('normal', '용수철 옆에 맞았어.', 'confused', '이걸 노린 거야?')
      : wins
        ? pair('shock', '거기서 한 번 더 튀어?', 'annoyed', '나 이미 답 썼는데.')
        : pair('confused', '아까 눌리는 거 봤어?', 'happy', '한 번만 더 해 봐.');
  if (s.lineHits > 1) return pair('normal', '하나, 둘…', 'confused', '잠깐, 몇 번 튄 거야?');
  if (s.lineHits)
    return wins
      ? pair('confused', '어디 맞고 튀었어?', 'annoyed', '아, 밑줄인 줄 알았네.')
      : pair('normal', '거기 맞는 건 봤거든.', 'smug', '그래도 내가 더 가깝지?');
  if (s.firstFloorGrip && q.n === 2)
    return pair('confused', '두 번째가 짧아졌어.', 'normal', '아, 바닥에 뭐 붙였네.');
  if (s.windUsed)
    return wins
      ? pair('normal', '쌤, 창문 닫아도 돼요?', 'confused', '…네가 틀었어?')
      : pair('normal', '너 그거 틀 때 좀 쫄았어.', 'happy', '안 바꾸길 잘했다.');
  if (s.roughUsed && q.kind === 'transfer')
    return pair('confused', 'B만 따라가느라 놓쳤어.', 'normal', '사포는 언제 붙였어?');
  if (s.roughUsed && q.kind !== 'range' && q.kind !== 'time')
    return pair('normal', '잠깐, 거기 다시 봐.', 'confused', '지문에 마찰은 무시한다며?');
  if (s.roughUsed)
    return wins
      ? pair('confused', '여기만 색이 다르네.', 'annoyed', '아, 저게 사포였어?')
      : pair('smug', '붙인 데 잘 봐.', 'happy', '생각보다 금방 지나가지?');
  if (s.padUsed) return pair('confused', '왜 저만큼밖에 안 올라가지?', 'normal', '바닥을 바꿨구나.');
  return wins
    ? pair('normal', '자 좀 빌려 줘.', 'confused', '…네가 더 가깝네?')
    : pair('normal', '나 처음에 쓴 그대로야.', 'smug', '너 지우개 좀 쓸래?');
}
