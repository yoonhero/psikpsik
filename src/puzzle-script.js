// Short lines for the sheet and the vertical replay. Keep the solution in
// the optional third hint. The response after a miss uses the actual run.
const Margin = (() => {
  const problems = {
    1: {
      title: '지우개가 없다',
      facts: 'g = 10 m/s²　사포의 마찰 계수 0.7',
      goal: '사포 한 장으로 A를 O에서 6 m 떨어진 곳에 착지시켜라.',
      cue: '사포를 붙일 면을 그림에서 누르세요.',
      opening: '너 ②에 칠했어? 저대로면 8 m인데.',
      hook: '착지할 곳에 사포를 붙이면?',
      hints: [
        '채점은 바닥에 처음 닿는 순간이야. 그 뒤에 미끄러지는 거리는 세지 않아.',
        '5 m를 떨어지는 데 1초가 걸려. 수평면을 떠날 때 속력이 6 m/s면 돼. 사포 위에서는 1 m마다 속력의 제곱이 14씩 줄어.',
        '수평면을 누르고 사포 길이를 2 m로 맞춰 봐. 8² − 14 × 2 = 6²이야.',
      ],
    },
    2: {
      title: '같은 힘, 다른 순간',
      facts: '두 공 사이 6 m　완전 탄성 충돌　마찰 없음',
      goal: '오른쪽으로 한 번 튕겨서 2초 후 B의 속력을 5 m/s로 만들어라.',
      cue: '공 하나를 고르고 2 N·s의 충격을 줄 시각을 정하세요.',
      opening: '충돌 전에 미는 거랑 나중에 미는 거랑 같을까?',
      hook: '공을 똑같이 밀었는데 속력이 다르다?',
      hints: [
        '아무 조작이 없으면 1초에 충돌해. 그 직전과 직후를 비교해 봐.',
        '먼저 튕기면 두 공이 충돌하면서 운동량을 다시 나눠 가져. 나중에 튕기면 그 공의 속도만 바뀌어.',
        'B를 선택하고 1.2초에 튕겨 봐. 충돌로 얻은 4 m/s에 2 N·s ÷ 2 kg이 더해져.',
      ],
    },
    3: {
      title: '답은 맞았는데',
      facts: 'g = 10 m/s²　도르래에 닿으면 멈춤 (약 2.64 m)',
      goal: '1.5초 뒤 A가 출발점보다 2.25 m 위에 오도록 추를 걸어라.',
      cue: '그림 속 추를 끌어 걸거나 눌러 옮기세요. 남겨 둬도 돼요.',
      opening: '2.25 m 맞잖아. …잠깐, 위로 가야 해?',
      hook: '같은 거리만큼 거꾸로 올라갈 수 있을까?',
      hints: [
        '실은 한 줄이야. B 쪽이 더 무거워지면 A가 올라가.',
        '처음엔 A와 B의 질량비가 3 대 2야. 처음과 같은 크기의 가속도로 반대로 가려면 두 수의 자리를 바꿔 봐.',
        'A에는 1 kg, B에는 4 kg만 더해 봐. 4 대 6이면 2 대 3과 같아.',
      ],
    },
    4: {
      title: '어디에 구멍을 뚫지?',
      facts: '수평면 위 운동　막대 질량과 마찰 무시',
      goal: '일곱 구멍 중 1.5초 뒤 막대가 가장 빨리 도는 곳에 축 O를 꽂아라.',
      cue: '구멍을 누르세요. A에는 막대와 수직인 6 N의 힘이 계속 작용해요.',
      opening: '손잡이는 길수록 좋다던데. 맨 끝으로 갈까?',
      hook: '축을 끝으로 옮기면 제일 빨리 돌까?',
      hints: [
        '힘을 주는 A 쪽의 팔이 길수록 돌림힘은 커져. 그런데 A도 더 큰 원을 그려야 하지.',
        'A와 B에서 축까지의 거리를 각각 a, b라고 해 봐. 1.5초 뒤 각속력은 9a ÷ (a² + 2b²)이야.',
        'B에서 0.5 m인 구멍과 0.25 m인 구멍을 비교해 봐. 0.5 m에서 약 3.33 rad/s가 나와.',
      ],
    },
    5: {
      title: '반 바퀴를 더',
      facts: '수평면 위 운동　1 kg　반지름 2.5 m　5 m/s',
      goal: '꼭대기에서 한 번 튕겨, 아래쪽을 거쳐 3.14초에 Q에 도착해라.',
      cue: '화살표를 돌리세요. 꼭대기에서 10 N·s의 충격을 줍니다.',
      opening: 'Q가 바로 앞인데, 굳이 돌아가겠다고?',
      hook: '반 바퀴 거리를 한 바퀴만큼 달리려면?',
      hints: [
        '꼭대기에서 공은 왼쪽으로 달려. 축을 향해 쳐도 막대 길이는 변하지 않아.',
        '공이 같은 속력으로 왔던 길을 되짚으면, 처음 간 ¼바퀴에 ¾바퀴가 더해져.',
        '오른쪽 화살표를 골라 봐. 왼쪽으로 5 m/s였던 공이 오른쪽으로 5 m/s가 돼.',
      ],
    },
    6: {
      title: '두 개의 포물선',
      facts: 'g = 10 m/s²　첫 착지점에만 고무판',
      goal: '첫 착지는 6 m, 두 번째는 12 m. 낮은 길과 높은 길을 모두 찾아라.',
      cue: '첫 착지점의 고무를 바꾸세요. 두 번째 도약의 높이를 비교합니다.',
      opening: '나도 12 m에 떨어뜨렸는데, 그림이 왜 다르지?',
      hook: '같은 두 점을 찍는 서로 다른 포물선',
      hints: [
        '첫 착지까지는 똑같아. 그때 얼마나 높이 튀고, 얼마나 빨리 앞으로 갈지가 갈려.',
        '마찰을 없앤 채 반발 계수만 줄이면 비행 시간이 짧아져. 반발 계수가 1이면 마찰로 수평 속력을 줄여 봐.',
        '낮은 길은 e = 0.5, μ = 0. 높은 길은 e = 1, μ = 0.15야. 두 길을 각각 실행해 봐.',
      ],
    },
    7: {
      title: '사라진 0.5초',
      facts: 'g = 10 m/s²　2 kg　출발점에서 P까지 6 m　μ = 0.4',
      goal: '착지점은 그대로 6 m. 출발부터 착지까지 2.50초가 걸리게 해라.',
      cue: '사포 4 m를 옮기고, 오른쪽으로 8 N·s만큼 튕길 시각을 정하세요.',
      opening: '원래는 2초야. 같은 곳에 반 초 늦게 떨어뜨릴까?',
      hook: '착지점은 그대로, 도착 시각만 바꾼다면?',
      hints: [
        '공중에 떠 있는 1초는 바꾸기 어려워. 수평면에서 시간을 써야 해.',
        '사포를 다 지나면 6 m/s가 2 m/s가 돼. 그 뒤에 튕기면 다시 6 m/s야. 언제 느리게 갈지가 관건이야.',
        '출발점부터 사포를 붙이고 1.25초에 튕겨 봐. 사포에서 1초, 남은 2 m에서 0.5초를 써.',
      ],
    },
    8: {
      title: '사진 찍는 순간',
      facts: 'g = 10 m/s²　A는 1 kg, 정지 출발　끝판 40 g (무게 무시)',
      goal: '1.5초 뒤, 용수철에서 떨어져 5 ± 0.15 m/s로 빗면을 오르게 해라.',
      cue: '용수철의 위치와 강도를 조절하세요. 사진은 딱 한 번 찍힙니다.',
      opening: '속력계만 보면 내려가는지 올라가는지 모르겠지?',
      hook: '1.5초 뒤, 이 공은 어느 쪽으로 갈까?',
      hints: [
        '5 m/s로 내려가는 사진은 탈락이야. 용수철이 다시 펴지는 시각을 봐.',
        '너무 늦게 닿으면 아직 눌리고 있어. 너무 일찍 돌아서면 중력이 오랫동안 공을 감속시켜.',
        '빗면을 3 m 내려간 뒤 100 N/m짜리 용수철을 만나면, 사진을 찍을 때 약 4.94 m/s로 올라가.',
      ],
    },
    9: {
      title: '제일 빠른 곳',
      facts: 'g = 10 m/s²　1 kg　막대 3.2 m　Q보다 0.5 m 아래에 자석',
      goal: '도중에 12 m/s 이상, 최저점 Q에서는 10 ± 0.2 m/s가 되게 해라.',
      cue: '자석을 좌우로 옮기세요. 최고 속력과 Q에서의 속력을 따로 잽니다.',
      opening: '최저점에서 가장 빠르다는 말, 취소해도 돼?',
      hook: '진자는 최저점에서 가장 빠르다. 정말?',
      hints: [
        '자석이 Q 바로 밑에 있으면 중력도, 자석도 Q까지 공을 가속해.',
        '자석을 먼저 지나치게 해 봐. 다가갈 때 얻은 속력을 멀어질 때 조금 돌려줄 수 있어.',
        'Q의 왼쪽 1.5 m, 1 m에서 힘이 40 N인 설정을 써 봐. 12 m/s를 넘었다가 Q에서 약 9.96 m/s가 돼.',
      ],
    },
    10: {
      title: '같이 맞자',
      facts: 'g = 10 m/s²　두 공 사이 3.14 m　B에서 P까지 2 m　탄성 충돌',
      goal: '충돌한 A와 B가 둘 다 O에서 오른쪽으로 5 m인 곳에 처음 착지하게 해라.',
      cue: 'A의 질량을 늘리고, B를 왼쪽으로 7.5 N·s만큼 한 번 튕길 수 있어요.',
      opening: '난 A를 풀었고 넌 B를 풀었네. 둘 다 맞을 순 없나?',
      hook: '두 공의 첫 착지점을 겹쳐라!',
      hints: [
        '동시에 도착할 필요는 없어. 같은 높이에서 같은 수평 속력으로 떨어지기만 하면 돼.',
        'A를 무겁게 할수록 충돌 뒤에 A가 덜 느려져. B는 충돌한 뒤 수평면을 벗어나기 전에 늦춰야 해.',
        'A에 3 kg을 더하고 0.50초에 B를 튕겨 봐. A는 5 m/s, B는 12.5 − 7.5 = 5 m/s가 돼.',
      ],
    },
  };
  const fmt = (v) => Number.isFinite(v) ? (Math.round(v * 100 + 1e-8) / 100).toFixed(2) : '—';
  const rise = (s) => s.y - Puzzles.question(3).spawn.y;
  const distance = (x) => fmt(x) + ' m';
  const velocity = (v) => fmt(v) + ' m/s';
  const time = (v) => fmt(v) + '초';
  function measure(n, s, peak) {
    const speed = Puzzles.speed;
    switch (n) {
      case 1: return '착지 ' + distance(s.hits[0]?.x);
      case 2: return 'B ' + velocity(speed(s.others[0]));
      case 3: return 'A ' + (Puzzles.same(rise(s), 0) ? '' : rise(s) > 0 ? '↑ ' : '↓ ') + distance(Math.abs(rise(s)));
      case 4: return fmt(Math.abs(s.angularSpeed ?? 0)) + ' rad/s';
      case 5: return (s.turn < 0 ? '아래쪽 ' : '위쪽 ') + time(s.t);
      case 6: return '두 번째 ' + distance(s.hits[1]?.x) + ' · 높이 ' + distance(peak);
      case 7: return time(s.t) + ' · ' + distance(s.hits[0]?.x);
      case 8: return (s.vx < 0 ? '오르막 ' : '내리막 ') + velocity(speed(s));
      case 9: return '최고 ' + fmt(peak) + ' · Q ' + velocity(s.value);
      case 10: return ['A', 'B'].map((id) => id + ' ' +
        (s.landings?.[id] ? distance(s.landings[id].x) : s.done ? '미착지' : '이동 중')).join(' · ');
    }
  }
  // Show the player which constraints already hold instead of just giving
  // a verdict. All comparisons use the same displayed precision as grading.
  function observation(n, s, result) {
    const near = Puzzles.same;
    const check = (ok, text) => (ok ? '✓ ' : '× ') + text;
    switch (n) {
      case 1: return '수평면을 떠날 때 ' + velocity(s.vx) + ' · 낙하 시간 1초';
      case 2: return near(s.kickTime, s.pairTime) ? '1.00초에 튕김 → 충돌 순으로 계산' :
        (s.kickTime < s.pairTime ? '충돌 전' : '충돌 후') + '에 ' + s.kickTarget + '를 튕김';
      case 3: return s.lastContact ? '도르래와 접촉 · ' + time(s.lastContact.t) :
        [check(rise(s) > 0, '위쪽'), check(near(s.value, 2.25), '2.25 m')].join('　');
      case 5: return [check(s.turn < 0, '아래쪽 통과'), check(near(s.t, 3.14), '3.14초')].join('　');
      case 6: return '도약 시간 ' + time(s.hits[1].t - s.hits[0].t) + ' · 수평 속력 ' + velocity(s.vx);
      case 7: return [check(near(s.x, 6), '착지점'), check(near(s.t, 2.5), '도착 시각')].join('　');
      case 8: return [check(result.released, '분리'),
        check(s.vx < 0, '오르막'), check(near(s.value, 5, 0.15), '속력')].join('　');
      case 9: return [check(result.peak >= 11.995, '최고 속력'), check(near(s.value, 10, 0.2), 'Q에서의 속력')].join('　');
      case 10: return ['A', 'B'].map((id) => check(near(s.landings?.[id]?.x, 5), id + '의 착지점')).join('　');
    }
  }
  function comment(n, s, outcome, bank) {
    const v = outcome.value, near = Puzzles.same;
    if (s.stopped) return '측정이 끝나기 전에 멈췄어. 배치를 바꿔 보자.';
    switch (n) {
      case 1:
        if (outcome.pass) return '6 m! 떨어지는 시간은 그대로고, 떠날 때만 느려졌네.';
        if (near(v, 8)) return '바닥에 닿는 순간 채점 끝이야. 그 전에 속력을 줄여 봐.';
        return v > 6 ? '아직 멀리 가네. 사포 위를 조금 더 달리게 하면?' : '너무 느려졌어. 사포를 조금 잘라 낼까?';
      case 2:
        if (outcome.pass) return '충돌이 끝나고 밀었구나. B 혼자 1 m/s를 다 챙겼어.';
        if (near(s.kickTime, s.pairTime)) return '두 공이 맞닿을 때 바로 밀었네. 늦게 밀면 어떨까?';
        if (s.kickTarget === 'A') return v > 5 ? 'A를 밀면 B가 조금 더 빨라지네. B를 직접 밀어 볼까?' : 'A를 밀 때 두 공은 이미 멀어지고 있었어.';
        return 'B가 미리 얻은 운동량을 충돌 때 다시 나눠 가졌어.';
      case 3:
        if (outcome.pass) return '4 대 6! 처음과 질량비가 거꾸로니까 가속도도 반대야.';
        if (near(rise(s), 0)) return '양쪽이 같아. 어느 쪽이 더 무거워야 하지?';
        if (rise(s) < 0) return 'A가 내려갔어. 반대편을 더 무겁게 해 봐.';
        return rise(s) > 2.25 ? 'A가 너무 올라갔어. A 쪽에도 하나 달아 볼까?' : '방향은 맞아. 두 추의 질량 차를 좀 더 벌려 봐.';
      case 4:
        if (outcome.pass) return '맨 끝이 아니네! 힘의 팔이 길어지면 돌리기도 어려워져.';
        return v > 3 ? '돌림힘은 큰데 A가 너무 멀어. 축을 한 칸만 옮겨 볼까?' : '무거운 B가 축에서 멀면 속도가 잘 안 붙어.';
      case 5:
        if (outcome.pass) return '왔던 길로 돌아갔어! ¼바퀴에 ¾바퀴를 더하면 딱 한 바퀴야.';
        if (s.turn < 0) return '방향은 맞아. 속력을 조금 더 내면 되겠다.';
        return v < 1.5 ? '오히려 빨라졌어. 달려오는 공을 마주 보고 밀면?' : '축을 향하거나 등지면 막대가 버텨. 옆으로 쳐 봐.';
      case 6:
        if (outcome.pass) {
          if (bank.low && bank.high) return '낮게 멀리, 높게 천천히. 두 그림의 끝이 겹쳤어!';
          return outcome.route === 'low' ? '이번엔 반발을 키우고 가로 속력을 줄여서 같은 곳에 보내 봐.' : '이번엔 마찰을 줄이고 더 낮게 튀겨서 같은 곳에 보내 봐.';
        }
        return v < 12 ? '12 m에 못 미쳤어. 더 높이 튀기거나 마찰을 줄여 봐.' : '멀리 갔네. 높이나 가로 속력 중 하나만 줄여 봐.';
      case 7:
        if (outcome.pass) return '수평면에서 반 초를 더 썼는데, 끝에서 속력이 딱 돌아왔어.';
        if (near(s.x, 6)) return v < 2.5 ? '착지점은 맞아. 느리게 가는 시간을 더 늘려 봐.' : '착지점은 맞아. 조금 일찍 튕겨 봐.';
        return s.x < 6 ? '수평면을 벗어난 뒤에 밀었어. 조금 일찍 튕겨 봐.' : '아직 사포 위일 때 밀면 나갈 때 속력이 달라져.';
      case 8:
        if (outcome.pass) return '돌아선 다음엔 중력이 브레이크네. 딱 이 순간을 노린 거야?';
        if (!s.springUsed) return '사진 찍을 때까지 용수철에 닿지도 않았어.';
        if (!outcome.released) return '아직 용수철에 닿아 있어. 조금 일찍 만나게 해 봐.';
        return v < 5 ? '일찍 돌아서면 올라가는 동안 계속 느려져.' : '너무 빨라. 되튀는 순간을 사진보다 더 앞당겨 봐.';
      case 9:
        if (outcome.pass) return '자석을 지난 뒤엔 뒤로 당기네. 가장 빠른 곳이 올라갔어!';
        if (outcome.peak < 11.995) return '먼저 12 m/s에 닿아야 해. 자석이 경로 가까이에 있으면 어때?';
        return v > 10 ? 'Q까지 너무 빠르네. 자석을 더 일찍 지나치게 해 봐.' : 'Q에 닿기 전에 너무 느려졌어. 자석을 Q 쪽으로 옮겨 볼까?';
      case 10:
        if (outcome.pass) return '네 공도, 내 공도 5 m야. 이번엔 둘 다 맞았다!';
        if (!s.landings?.A) return '3.25초까지 A가 착지하지 못했어. 충돌이 끝나고 B를 밀어 봐.';
        if (s.kickTime <= s.pairTime) return '충돌 전에 B를 밀면 A까지 영향을 받아. 순서를 바꿔 보자.';
        if (!near(s.landings?.A?.x, 5)) return 'A가 덜 갔어. 더 무거우면 충돌 뒤에 얼마나 빨라질까?';
        return 'A는 맞았어! B가 끝을 지나기 전에 늦추자.';
    }
  }
  return { problems, fmt, measure, observation, comment };
})();
