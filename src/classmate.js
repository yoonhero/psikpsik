// Each line is a reaction to a recorded experiment. Dialogue and the
// optional replies never determine marks or unlock equipment.
const Classmate = (() => {
  // [what I say, his expression, his answer]. Neither reply is "correct".
  const replies = {
    fan: [
      ['더워 보여서.', 'confused', '근데 왜 공만 시원해?'],
      ['네 쪽으로 돌릴까?', 'happy', '응. 내 답안지는 내가 잡을게.'],
    ],
    magnet: [
      ['안경도 조심해.', 'shock', '잠깐만. 이거 철테야.'],
      ['자석 좀 빌려줘.', 'smug', '내 필통에 붙은 것부터 떼 봐.'],
    ],
    spring: [
      ['앉아 봐. 안 튀어.', 'annoyed', '내 의자엔 그리지 마.'],
      ['한 번 더 튕길까?', 'happy', '이번엔 내가 누를래.'],
    ],
    sand: [
      ['이제 바다만 그리면 돼.', 'happy', '나 파라솔 잘 그려.'],
      ['살짝 불어 봐.', 'shock', '야, 내 서술형! 연필로 썼단 말이야.'],
    ],
    rough: [
      ['지우개가 없길래.', 'annoyed', '그걸로 지우면 책상까지 갈려.'],
      ['만져 볼래?', 'confused', '이거 내 손톱보다 거친데?'],
    ],
    motor: [
      ['전기세는 네가 내.', 'annoyed', '내가 돌려 달랬어?'],
      ['바람개비도 달아 볼까?', 'happy', '그럼 창가에 둘래.'],
    ],
    board: [
      ['그냥 밑줄인데?', 'confused', '밑줄에 맞고 튀는 공은 처음 봐.'],
      ['다음 판은 네가 그려.', 'happy', '자 좀 줘. 나 손 떨려.'],
    ],
    pad: [
      ['소리 좀 줄이려고.', 'confused', '옆에서 네가 더 신났던데?'],
      ['한 겹 더 깔까?', 'happy', '그럼 나도 지우개 떨어뜨려 볼래.'],
    ],
    kick: [
      ['내 손 봤어?', 'smug', '응. 공보다 먼저 봤지.'],
      ['너도 한번 쳐 볼래?', 'happy', '그럼 네가 하나 둘 셋 해 줘.'],
    ],
    pair: [
      ['난 A만 봤어.', 'normal', '그럼 내가 B 맡을게.'],
      ['부딪힐 때 눈 감았어.', 'happy', '나도. 소리로 셌어.'],
    ],
    miss: [
      ['장식이야.', 'smug', '점수는 몰라도 미술은 만점.'],
      ['살짝 옮겨 볼까?', 'happy', '응. 내가 여기 표시해 둘게.'],
    ],
    late: [
      ['나 아직 준비 중인데.', 'happy', '그럼 내가 하나, 둘, 셋 해 줄게.'],
      ['손 내민 거 봤어?', 'confused', '…나랑 하이파이브하자는 줄.'],
    ],
    stalled: [
      ['끝날 때까지 기다릴래.', 'annoyed', '나 급식 먹고 와도 돼?'],
      ['같이 데리러 갈까?', 'happy', '응. 자는 네가 챙겨.'],
    ],
    far: [
      ['교실 밖도 시험 범위야?', 'confused', '복도까진 배운 것 같은데.'],
      ['창문 좀 열어 줘.', 'shock', '왜, 돌아와?'],
    ],
    vanished: [
      ['네가 본 건 비밀이야.', 'happy', '그럼 우리 둘만 아는 거네.'],
      ['지우는 것도 봤어?', 'smug', '응. 지우개 내 거잖아.'],
    ],
    same: [
      ['베낀 거 아냐.', 'smug', '난 아직 내 답 안 가렸는데?'],
      ['옆에 동그라미 쳐 줘.', 'happy', '우리 거 한 번에 크게 칠게.'],
    ],
    again: [
      ['둘 다 적어 줄까?', 'happy', '응. 아까 그린 것도 안 지웠어.'],
      ['어느 쪽이 더 좋아?', 'confused', '…또 그리는 거 보고 고를래.'],
    ],
    retry: [
      ['아까 건 잊어.', 'smug', '싫어. 아까 것도 재밌었어.'],
      ['네가 봐 줘서 그래.', 'happy', '…그럼 계속 보고 있을게.'],
    ],
    precise: [
      ['너도 신경 쓰였지?', 'confused', '응. 그 뒤에 두 자리.'],
      ['이제 자 내려놔도 돼.', 'happy', '손은 좀 더 여기 둘게.'],
    ],
    close: [
      ['반올림하면 되지?', 'annoyed', '잠깐, 어디서부터 반올림해?'],
      ['같이 다시 재 볼래?', 'happy', '자로 재자. 이번엔 안 떨게.'],
    ],
    win: [
      ['내가 뭐랬어.', 'annoyed', '너 아까 찍는 거 다 봤어.'],
      ['내 풀이 볼래?', 'happy', '잠깐. 나 새 공책 좀 꺼내고.'],
    ],
    plain: [
      ['연습이었어.', 'smug', '그래? 난 벌써 진심인데.'],
      ['지우개 좀 빌려줘.', 'happy', '반 잘라 줄게. 오래 쓰자.'],
    ],
  };

  // When the same trick works on a different sheet, the conversation
  // follows that sheet's geometry instead of repeating the same joke.
  const kickReplies = {
    2: [
      ['난 B 편이거든.', 'annoyed', 'A도 뒤돌아봤잖아.'],
      ['넌 어느 쪽 봤어?', 'normal', '…네 손. 또 칠까 봐.'],
    ],
    3: [
      ['저쪽도 당겨 볼까?', 'confused', '가만, 그럼 얜 어디로 가?'],
      ['이 줄 잡고 있어 봐.', 'happy', '셋 하면 같이 놓는 거야.'],
    ],
    4: [
      ['손 빌려 줄까?', 'annoyed', '손 말고 네 식 보여 줘.'],
      ['반대쪽은 네 차례.', 'happy', '좋아. 하나, 둘…'],
    ],
    5: [
      ['한 바퀴 더?', 'confused', '나 벌써 어디서 쟀는지 잊었어.'],
      ['이번엔 나도 잴게.', 'happy', '그럼 나 공 구경해도 돼?'],
    ],
    6: [
      ['세 번째도 셀래?', 'annoyed', '제발 종 치기 전에 끝내자.'],
      ['여기 점 찍어 줘.', 'happy', '옆에 조그맣게 별도 그렸어.'],
    ],
    7: [
      ['시계 느린 거 아냐?', 'smug', '방금 내 심장보다 빨랐어.'],
      ['같이 다시 재자.', 'happy', '출발은 네가 불러 줘.'],
    ],
    8: [
      ['손에 땀이 나서.', 'confused', '미끄러운 건 빗면 아니었어?'],
      ['네가 놓아 볼래?', 'happy', '응. 손 펴는 거 잘 봐.'],
    ],
    9: [
      ['살짝 밀었어.', 'annoyed', '네 살짝이랑 내 살짝이 달라.'],
      ['이번엔 같이 놓자.', 'happy', '그럼 손 여기 포개 봐.'],
    ],
    10: [
      ['한눈팔았어?', 'confused', '네가 팔꿈치로 가렸잖아.'],
      ['옆에 와서 봐.', 'happy', '…의자 조금만 당길게.'],
    ],
  };

  // A student who solves the sheet as printed still gets a conversation.
  const jointReplies = {
    3: [
      ['실을 더 그리면 되지.', 'annoyed', '그건 네 풀이잖아.'],
      ['내 거랑 겹쳐 볼래?', 'happy', '그러면 딱 맞네. 반씩 그릴걸.'],
    ],
    4: [
      ['단위는 네 거 봤어.', 'shock', '그거 방금 고친 건데!'],
      ['어떻게 풀었어?', 'happy', '시험지를 통째로 돌려 봤지.'],
    ],
    5: [
      ['나머지 반은?', 'smug', '돌아올 때 풀어야지.'],
      ['거꾸로 가도 같을까?', 'happy', '넌 왼쪽, 난 오른쪽으로 가자.'],
    ],
    6: [
      ['세 번 다 같았어?', 'confused', '두 번째는… 잠깐만.'],
      ['이제 좀 쉬어.', 'happy', '응. 네가 그리는 거나 볼래.'],
    ],
    7: [
      ['내가 고치면?', 'shock', '야, 지우개 내려놔.'],
      ['같이 낼까?', 'happy', '응. 셋 하면 뒤집자.'],
    ],
    8: [
      ['각도기는 누구 거야?', 'confused', '어? 네 필통에서 꺼냈는데.'],
      ['내 쪽으로 기울여 봐.', 'happy', '이러면 너한테 굴러가겠네.'],
    ],
    9: [
      ['한 줄도 아니야.', 'shock', '너 설마 찍었어?'],
      ['뒷장도 보여 줘.', 'normal', '…맨 밑에 낙서는 보지 마.'],
    ],
    10: [
      ['한 장 더 만들까?', 'annoyed', '종이 뒤집는 소리만 나도 놀라.'],
      ['뒷장에 뭐 그릴래?', 'happy', '지금 우리 둘. 시험 보는 거.'],
    ],
  };

  // A quiet first look and an answer in the margin are both ordinary
  // ways to play. Let each picture suggest its own small exchange.
  // [first look, handwritten guess, two replies that fit either scene]
  const margins = {
    1: [
      ['너 손가락 거기 왜 놨어?', '…떨어질 데 짚고 있었어?'],
      ['자로 재면 여기거든.', '너는 눈금도 그려 넣었어?'],
      ['손 좀 빌려줘.', 'confused', '어디까지 짚으려고?'],
      ['넌 어디 짚었어?', 'happy', '네 손가락 밑에.'],
    ],
    2: [
      ['나 B 보고 있을게.', '…너도 B만 봤어?'],
      ['B 옆에 쓴 숫자 말이야.', '그거 몇 번에 있어?'],
      ['A는 누가 봐?', 'annoyed', '…다시 돌려 줘.'],
      ['우리 둘 다 B네.', 'happy', '그럼 다음엔 같이 A 보자.'],
    ],
    3: [
      ['둘이 반대로 가잖아.', '눈이 두 개라도 이건 좀…'],
      ['높이를 거기다 썼어?', '숫자도 실에 매달렸잖아.'],
      ['한쪽은 내가 볼게.', 'happy', '그럼 난 네가 놓는 순간부터.'],
      ['눈 하나씩 나눠 쓸까?', 'confused', '넌 감으면 안 돼.'],
    ],
    4: [
      ['잠깐, 연필 좀 줘.', '똑같이 돌려 보게.'],
      ['네가 쓴 각속도 있잖아.', '나 그 숫자는 못 봤는데.'],
      ['돌려서 맞혀 봐.', 'smug', '내 연필은 양쪽 무게가 달라.'],
      ['손가락 위에 놓아 봐.', 'happy', '가만있어. 균형 잡았어.'],
    ],
    5: [
      ['반대편에 도착하면…', '아, 내가 눌렀어야 했어?'],
      ['내 시계로는 안 나오는데.', '너 혹시 초침도 그렸어?'],
      ['반 바퀴 더 갈까?', 'smug', '그건 출발점이잖아.'],
      ['이번엔 네가 재 줘.', 'happy', '응. 출발할 때 나 봐.'],
    ],
    6: [
      ['톡. 톡.', '…나 소리 냈어?'],
      ['두 번째 점 옆에 쓴 거.', '너만 보기가 여섯 개야?'],
      ['한 번 더 해 봐.', 'confused', '공 말고 나?'],
      ['박자 딱 맞네.', 'happy', '두 번째는 너도 해.'],
    ],
    7: [
      ['지금부터 재면 돼?', '너랑 눈 마주쳐서 놓쳤어.'],
      ['네가 적은 시간만큼', '내가 눈 감았다 떠 볼게.'],
      ['하나, 둘…', 'shock', '잠깐! 아직 준비 안 됐어.'],
      ['내가 신호 줄게.', 'happy', '그럼 이번엔 너만 보고 있을게.'],
    ],
    8: [
      ['내가 자로 받쳐 줄까?', '공이 자꾸 미끄러지잖아.'],
      ['빗면에 비스듬히 적었네.', '고개 돌려도 보기에 없어.'],
      ['자도 기울여 봐.', 'confused', '나 지금 책상까지 기울어 보여.'],
      ['이쪽에서 봐.', 'happy', '의자 조금만 당겨도 돼?'],
    ],
    9: [
      ['여기서 제일 빠르지?', '…또 눈 깜빡였어.'],
      ['Q 밑에 네가 쓴 거.', '잠깐 멈춰야 읽겠는데?'],
      ['안경 닦아 줄까?', 'annoyed', '안경 탓이 아니거든.'],
      ['내가 멈춰 줄게.', 'happy', '네가 보고 싶은 데서 멈춰.'],
    ],
    10: [
      ['A가 B를 보내고 나면…', 'A는 어떻게 돼?'],
      ['보기에 없는 거리잖아.', 'B한테는 얘기해 뒀어?'],
      ['A한테 물어봐.', 'confused', '둘이 말도 해?'],
      ['우리 둘이 해 볼까?', 'shock', '여기서? 책상 끝인데?'],
    ],
  };

  const apparatusReplies = {
    rough: {
      2: [
        ['B한텐 비밀이야.', 'smug', 'A가 벌써 다 얘기했을걸.'],
        ['내가 너무 세게 문질렀나?', 'happy', '시험지 뒷장에 자국 났어.'],
      ],
      10: [
        ['아까 네가 눈 깜빡일 때.', 'annoyed', '…다음엔 안 감아.'],
        ['이번엔 A도 같이 볼래?', 'happy', '그럼 책상도 좀 붙이자.'],
      ],
    },
    magnet: {
      3: [
        ['안경도 매달아 볼까?', 'shock', '그럼 난 뭘로 봐!'],
        ['줄도 같이 잡아 줘.', 'happy', '나 힘 빼고 있을게.'],
      ],
    },
    motor: {
      5: [
        ['네 시계 좀 볼까?', 'smug', '손목 잡고 있어. 또 돌릴 거지?'],
        ['반대로 돌려 볼래?', 'happy', '이번엔 내가 출발 신호 줄게.'],
      ],
    },
  };
  const warmup = {
    rough: ['쓱 소리 들었어?', '사포 붙인 데서 났지?'],
    fan: ['잠깐, 머리 좀 잡고.', '선풍기 이쪽으로 돌릴 거야?'],
    magnet: ['공이 저기서 휘었어.', '어디 자석 숨겼지?'],
    motor: ['이거 연습이지?', '그럼 나도 모터 좀 돌려 보자.'],
    board: ['야, 나 방금 봤어.', '여기 네가 그은 데 맞았지?'],
    pad: ['여기에 고무를 깔았네.', '나도 한 번 떨어뜨려 봐도 돼?'],
    spring: ['한 번만 더 해 봐.', '이번엔 용수철만 볼래.'],
    sand: ['네 책상 위에 뭐야?', '모래알 좀 털고 해.'],
    kick: ['답은 비워 뒀네.', '손은 벌써 바쁜데?'],
  };
  const preciseReplies = {
    7: [
      ['너 진짜 안 봤어?', 'smug', '눈 감고 셌는데.'],
      ['이번엔 네가 숫자 불러.', 'happy', '나 꽤 어려운 거 고를 거야.'],
    ],
    9: [
      ['그 짧은 순간에 봤어?', 'smug', '안경 닦고 왔거든.'],
      ['네가 멈춰 줘서 그래.', 'happy', '그럼 이건 같이 맞힌 걸로 해 줘.'],
    ],
  };

  // Unprompted chatter at the desks. These are about what was on the
  // last sheet, even if the two students went through it in reverse order.
  const asides = {
    1: {
      lines: [['normal', '나 아까부터 궁금했는데.'], ['confused', '다음 시험도 여기 앉을 거야?']],
      options: [
        ['자리 좀 맡아 줘.', 'happy', '벌써 가방 올려놨어.'],
        ['왜, 또 보려고?', 'normal', '…네 시험지가 재밌어서.'],
      ],
    },
    2: {
      lines: [['normal', '우리 책상 붙어 있잖아.'], ['confused', '내 샤프가 자꾸 네 쪽으로 가.']],
      options: [
        ['도로 굴려 줘?', 'happy', '응. 이번엔 내가 받아 볼게.'],
        ['책상을 좀 뗄까?', 'normal', '…그냥 내가 잡고 있을게.'],
      ],
    },
    3: {
      lines: [['confused', '체육복 끈이 한쪽만 길어.'], ['normal', '이거 보니까 또 생각났어.']],
      options: [
        ['내가 당겨 줄까?', 'shock', '양쪽 다 없어지면 어떡해!'],
        ['가만있어. 묶어 줄게.', 'happy', '…오늘 체육 있길 잘했다.'],
      ],
    },
    4: {
      lines: [['smug', '나도 돌리는 건 잘해.'], ['normal', '샤프 빌려 줘 봐.']],
      options: [
        ['내 거 비싸.', 'annoyed', '…지금 주우러 가려고 했어.'],
        ['나도 가르쳐 줘.', 'happy', '그럼 엄지부터. 이렇게.'],
      ],
    },
    5: {
      lines: [['normal', '여기 동그라미 하나 그렸어.'], ['confused', '왜 자꾸 내 쪽만 찌그러지지?']],
      options: [
        ['너 안경 벗어 봐.', 'shock', '테 대고 그리게?'],
        ['나랑 반씩 그리자.', 'happy', '응. 반대쪽에서 만나.'],
      ],
    },
    6: {
      lines: [['happy', '나도 방금 두 번 튀었어.'], ['normal', '지우개. 앞자리 밑으로.']],
      options: [
        ['세 번째는 내가 받을게.', 'confused', '그럼 한 번 더 떨어뜨려?'],
        ['내 거 같이 쓰자.', 'happy', '그럼 안 주워도 되겠다.'],
      ],
    },
    7: {
      lines: [['normal', '나 초시계 잠깐 껐어.'], ['confused', '너랑 얘기한 시간도 들어가서.']],
      options: [
        ['얼마나 얘기했는데?', 'smug', '그거 재려고 다시 켰지.'],
        ['조금 더 꺼 두자.', 'happy', '응. 종은 알아서 치겠지.'],
      ],
    },
    8: {
      lines: [['confused', '내 책상도 기울었나 봐.'], ['normal', '자꾸 네 쪽으로 가.']],
      options: [
        ['뭐가?', 'normal', '…연필이.'],
        ['이쪽으로 와서 써.', 'happy', '그럼 여기 한 뼘만 빌릴게.'],
      ],
    },
    9: {
      lines: [['normal', '이거 손목에 차 봐.'], ['happy', '필통에 달린 거. 흔들리잖아.']],
      options: [
        ['이것도 재려고?', 'smug', '이번엔 식 안 쓸게.'],
        ['이거 나 줘도 돼?', 'happy', '응. 나도 같은 거 있어.'],
      ],
    },
    10: {
      lines: [['confused', '뒷장에 그린 거 봤어?'], ['normal', '공 두 개에 얼굴 그렸는데.']],
      options: [
        ['안경 쓴 애가 너야?', 'annoyed', '그럼 누가 더 있는데.'],
        ['나도 그려 줘.', 'happy', '옆에 웃는 애가 너야.'],
      ],
    },
  };

  // Only report mechanisms that actually acted, including devices
  // already erased when the last frame is reached.
  function signature(s, question) {
    return [
      s.kickUsed && ('kick' + s.kickTarget),
      question.kind === 'pulley' && s.y > question.spawn.y && 'up',
      question.kind === 'incline' && s.vx < 0 && 'uphill',
      s.lineHits && (s.curveUsed ? 'curve' : 'board'), s.hingeUsed && 'hinge',
      s.rodHit && 'rod', s.motorUsed && 'motor', s.sandUsed && 'sand',
      s.springUsed && 'spring', s.magnetUsed && 'magnet', s.windUsed && 'fan',
      (s.roughUsed || s.firstFloorGrip) && 'rough', s.padUsed && 'pad',
    ].filter(Boolean).join(' ');
  }

  function topic({ level: q, sim: s, world: w, kick }, mine, grade) {
    if (s.stopped) return 'stalled';
    if (s.high >= 100 || s.far >= 55) return 'far';
    if (s.motorUsed) return 'motor';
    if (s.sandUsed) return 'sand';
    if (s.springUsed) return 'spring';
    if (s.lineHits || s.rodHit) return 'board';
    if (s.kickUsed) return 'kick';
    if (s.windUsed) return 'fan';
    if (s.magnetUsed) return 'magnet';
    if (s.firstFloorGrip || s.roughUsed) return 'rough';
    if (s.padUsed) return 'pad';
    if (kick) return 'late';
    if (w.fans.length || w.magnets.length || w.springs.length || w.sand.length || w.lines.length)
      return 'miss';
    if (mine === null) return 'blank';
    if (!q.answers.includes(mine)) return 'write';
    if (q.kind === 'collision' && s.pairHits) return 'pair';
    if (grade.winner === 'both') return 'same';
    if (grade.winner === 'me') return 'win';
    return grade.error <= 0.1 ? 'close' : 'plain';
  }

  // Reopen the *player's* playhead, without regenerating a preset run.
  // Pause just before contact so dragging a device can change the outcome.
  function moment(r, kind) {
    const { poses, sim: s, kick } = r;
    const before = (label, test) => {
      const i = poses.findIndex(test);
      if (i < 0) return null;
      return { label, tick: Math.max(0, i - Math.round(0.08 / Physics.dt)) };
    };
    if (kind === 'motor') return before('모터 작동 전', p => p.motorUsed);
    if (kind === 'sand') return before('모래 닿기 전', p => p.sandUsed);
    if (kind === 'spring') return before('용수철 앞', p => p.springUsed);
    if (kind === 'board' && s.lineHits) return before('판에 닿기 전', p => p.lineHits);
    if (kind === 'board' && s.rodHit) return before('막대에 닿기 전', p => p.rodHit);
    if (s.kickUsed && kick) return { label: '튕기기 직전', tick: kick.tick };
    if (s.pairHits) return before(s.pairHits > 1 ? '재충돌 직전' : '충돌 직전', p => p.pairHits === s.pairHits);
    if (s.windUsed) return before('바람 시작', p => p.windUsed);
    if (s.roughUsed) return before('마찰 시작', p => p.roughUsed);
    if (s.hits.length) return before('첫 착지 직전', p => p.hits.length);
    if (s.magnetUsed || r.level.kind === 'pendulum') {
      let i = 0;
      for (let j = 1; j < poses.length; j++)
        if (Math.hypot(poses[j].vx, poses[j].vy) > Math.hypot(poses[i].vx, poses[i].vy)) i = j;
      if (i > 0 && i < r.end) return { label: '최고 속력', tick: i };
    }
    return null;
  }

  function describe(r, kind) {
    if (kind === 'late') return '측정 뒤 튕기기';
    if (r.level.kind === 'pulley' && r.sim.value > .01) return r.sim.y > r.level.spawn.y ? 'A 상승' : 'A 하강';
    if (r.level.kind === 'incline' && r.sim.vx < 0) return '오르막';
    if (r.level.kind === 'orbit' && r.sim.turn < 0) return '시계 방향';
    if (kind === 'kick') return r.kick.target + ' 튕기기 · ' + r.sim.kickTime.toFixed(2) + '초';
    return {
      fan: '선풍기', rough: '사포', magnet: '자석', sand: '모래', motor: '모터', spring: '용수철',
      board: '판·막대', pad: '지면 고무', stalled: '측정 실패', far: '장거리', miss: '빗나감', write: '직접 쓴 답',
    }[kind] || '';
  }

  function react(r, mine, prior) {
    const { level, sim: actual, world } = r;
    const ideal = Physics.ideal(level);
    const practice = mine === null;
    const grade = practice
      ? { winner: 'practice', error: null, npcError: Physics.grade(actual.value, ideal, ideal).npcError }
      : Physics.grade(actual.value, mine, ideal);
    const kind = topic(r, mine, grade);
    const method = signature(actual, level);
    const repeat = prior?.no === level.no && prior.mine === mine;
    const comeback = repeat && grade.winner === 'me' && ['npc', 'tie'].includes(prior.winner);
    const wonAgain = repeat && grade.winner === 'me' && prior.winner === 'me';
    const another = wonAgain && method !== prior.method &&
      typeof prior.method === 'string' && !!prior.method && !!method;
    const precise = wonAgain && !another && prior.exact === false && grade.error === 0;
    const kickTime = actual.kickUsed ? Math.round(actual.kickTime * 100) / 100 : undefined;
    const retimed = wonAgain && !another && grade.error === 0 && prior.exact &&
      kickTime != null && prior.kickTime != null && kickTime !== prior.kickTime;
    const vanished = kind === 'fan' && !world.fans.some((fan) => fan.power);
    let lines = conversation({ actual, grade, world, level, mine, ideal });
    let response = kind;
    if (kind === 'blank' || kind === 'write') {
      const [first, second] = margins[level.no][practice ? 0 : 1];
      lines = [['normal', first], [practice ? 'happy' : 'confused', second]];
    } else if (kind === 'late') {
      lines = [['confused', '이제 치려고?'], ['happy', '나 벌써 다 쟀는데.']];
    } else if (retimed) {
      response = 'again';
      lines = [
        ['confused', kickTime > prior.kickTime ? '이번엔 더 늦게 쳤지?' : '이번엔 더 일찍 쳤지?'],
        ['shock', '그런데 답은 또 똑같아?'],
      ];
    } else if (vanished && !another && !precise && !comeback) {
      response = 'vanished';
      lines = [['confused', '어? 선풍기 어디 갔어?'], ['shock', '아까 바람 분 거 나만 봤어?']];
    } else if (practice && warmup[kind]) {
      const [first, second] = warmup[kind];
      lines = [['normal', first], ['happy', second]];
    } else if (another) {
      response = 'again';
      const reversed = (level.kind === 'pulley' || level.kind === 'incline') &&
        method.includes('up') !== prior.method.includes('up');
      lines = reversed
        ? [['shock', '아깐 반대쪽으로 갔잖아.'], ['confused', '…답은 안 바꿔도 돼?']]
        : [
            ['confused', '아까랑 다르게 그렸네?'],
            ['happy', grade.error === 0 && prior.exact ? '…소수점까지 똑같잖아.' : '같은 답으로 또 이겼네.'],
          ];
    } else if (precise) {
      response = 'precise';
      if (level.kind === 'time') lines = [['confused', '시계 다시 누르라고?'], ['happy', '와. 네가 쓴 데서 딱 멈췄어.']];
      else if (level.kind === 'pendulum') lines = [['normal', '잠깐. Q에서 세워 봐.'], ['shock', '끝자리까지 맞혔어?']];
      else lines = [['normal', '아까도 네가 이겼잖아.'], ['happy', '…아. 딱 맞히고 싶었구나.']];
    } else if (comeback) {
      response = 'retry';
      lines = [['normal', '너 아까 그 답 안 지웠지?'], ['shock', '…지울 건 내 답이었네.']];
    }
    const record = { no: level.no, kind, method, response, mine, kickTime, exact: grade.error === 0, winner: grade.winner };
    const specific = { kick: kickReplies, same: jointReplies, precise: preciseReplies }[response] ?? apparatusReplies[response];
    const options = response === 'blank' || response === 'write' ? margins[level.no].slice(2) :
      specific?.[level.no] ?? replies[response];
    return { lines, options, record, grade, ideal, description: describe(r, kind), moment: moment(r, kind) };
  }

  function chat(last, passed, keepsake, firstReply, afterBell = false) {
    if (passed === questions.length && !afterBell) {
      const drawing = { rough: '사포', magnet: '자석', fan: '선풍기', spring: '용수철', motor: '모터', sand: '모래' }[keepsake?.kind];
      const paper = keepsake
        ? keepsake.no + (drawing ? '번의 ' + drawing + ', 내 거에도 그려 줘.' : '번, 나 한 장만 더 그려 주라.')
        : '우리 답안지 좀 겹쳐 볼래?';
      const parting = firstReply === 'eraser'
        ? ['지우개 돌려줄게.', 'happy', '그냥 갖고 있어. 다음 시험에도 나 불러.']
        : firstReply === 'ink'
          ? ['인쇄된 거라며.', 'happy', '응. 그래서 네가 그린 건 한 장뿐이잖아.']
          : ['왜? 답 다 알잖아.', 'normal', '네 옆에서 푼 건 오늘뿐이잖아.'];
      return {
        ending: true,
        lines: [['normal', '종 쳤다. …잠깐만.'], ['happy', paper]],
        options: [
          parting,
          ['그럼 네 이름도 써.', 'happy', '응. 네 이름 바로 옆에.'],
        ],
      };
    }
    if (!last && firstReply === 'eraser') return {
      lines: [['normal', '자, 네 쪽에 놨어.'], ['happy', '가운데 두면 둘 다 쓰잖아.']],
      options: [
        ['너 자꾸 이쪽 보더라.', 'confused', '지우개가 잘 있나 보려고.'],
        ['반으로 나눌까?', 'normal', '…그냥 같이 쓰자.'],
      ],
    };
    if (!last && firstReply === 'ink') return {
      lines: [['confused', '진짜 시험지에 그리려고?'], ['normal', '잠깐만.']],
      options: [
        ['이르려고?', 'annoyed', '아니. 선생님 오시면 알려 주려고.'],
        ['같이 그릴래?', 'happy', '나 샤프심부터 갈고.'],
      ],
    };
    if (!last) return {
      opening: true,
      lines: [['normal', '너, 지우개 안 가져왔어?'], ['confused', '틀리면 어떻게 하려고?']],
      options: [
        ['그림을 고치면 되지.', 'shock', '…그거 인쇄된 거야.'],
        ['너한테 빌리면 되지.', 'happy', '그럼 틀릴 때마다 나 불러.'],
      ],
    };
    if (last.kind === 'stalled') return {
      lines: [['confused', '아까 그 공 있잖아.'], ['normal', '아직도 거기 있을까?']],
      options: [
        ['나중에 데리러 가자.', 'happy', '그래. 종 치면 같이 가자.'],
        ['왜, 정들었어?', 'annoyed', '기다린 시간이 얼만데.'],
      ],
    };
    if (last.reply === 1 && last.response === 'rough' && last.no === 10) return {
      lines: [['normal', '책상 더 붙일까?'], ['confused', '아까 A도 같이 보자며.']],
      options: [
        ['지금도 같이 보이는데?', 'normal', '…나한텐 글씨가 좀 작아.'],
        ['아예 한 장으로 볼까?', 'happy', '그럼 내가 반 접어 줄게.'],
      ],
    };
    if (last.reply === 1 && last.response === 'rough') return {
      lines: [['normal', '너 아까 붙인 사포 있잖아.'], ['confused', '내 소매에 붙었나 봐.']],
      options: [
        ['이쪽 팔 줘 봐.', 'happy', '…천천히 떼도 돼.'],
        ['또 한 장 줄까?', 'annoyed', '반대쪽도 짧아지라고?'],
      ],
    };
    if (last.reply === 1 && last.response === 'magnet' && last.no !== 3) return {
      lines: [['normal', '아까 그 자석 말이야.'], ['smug', '이번엔 네 쪽으로 붙어.']],
      options: [
        ['책상까지 붙겠어.', 'happy', '그럼 교과서 한 권만 펴도 돼.'],
        ['돌려줄게.', 'normal', '다음에 빌려 줘. 또 써야지.'],
      ],
    };
    if (last.response === 'vanished' && last.reply === 0) return {
      lines: [['normal', '창문 좀 열어도 돼?'], ['smug', '바람이 왜 불었냐고 물어보면…']],
      options: [
        ['창문 때문이라고?', 'happy', '응. 비밀 지키는 거 잘하지?'],
        ['그냥 덥다고 해.', 'confused', '어? 나 진짜 더운데.'],
      ],
    };
    if (last.kind === 'blank' && last.reply == null) return {
      lines: [['normal', '네 답은 아직 비어 있네.'], ['happy', '내가 보고 있을까?']],
      options: [
        ['손으로 가릴 거야.', 'smug', '그럼 난 그림만 볼래.'],
        ['같이 보자.', 'happy', '우리 둘 다 연필은 잠깐 놓자.'],
      ],
    };
    if (last.response === 'again' && last.reply === 1) return {
      lines: [['normal', '아까 어느 게 좋냐고 했지?'], ['happy', '난 두 번째.']],
      options: [
        ['첫 번째도 잘했잖아.', 'normal', '그때는 더 그릴 줄 몰랐지.'],
        ['왜 두 번째야?', 'happy', '다 풀고도 내 쪽으로 또 왔잖아.'],
      ],
    };
    if (last.response === 'again' && last.reply === 0) return {
      lines: [['happy', '두 장 나란히 놓으니까…'], ['smug', '어느 게 네 건지 알겠다.']],
      options: [
        ['둘 다 내 건데?', 'happy', '응. 그래서 둘 다 갖고 싶어.'],
        ['한 장 가져갈래?', 'confused', '고르는 게 제일 어렵네.'],
      ],
    };
    if (last.reply === 0 && last.no === 1) return {
      lines: [['smug', '나도 네가 한 거 하나 해 봤다.'], ['normal', '근데 너처럼은 안 되더라.']],
      options: [
        ['어디, 좀 보여 줘.', 'confused', '보여 주려고 했는데… 지웠어.'],
        ['그럼 다음엔 같이 그리자.', 'happy', '응. 자, 여기 네 자리.'],
      ],
    };
    if (last.reply === 0 || last.reply === 1) return asides[last.no];
    if (last.winner === 'me') return {
      lines: [['confused', last.no + '번 답, 정말 그렇게 나와?'], ['normal', '풀이 한 줄만 적어 주라.']],
      options: [
        ['그림으로 그려도 돼?', 'smug', '그럴 줄 알고 한 쪽 비워 놨지.'],
        ['네 노트에 써 줄까?', 'happy', '응. 여기, 이름도 써 줘.'],
      ],
    };
    if (last.winner === 'both') return {
      lines: [['happy', '같은 답이네.'], ['smug', '풀이도 같은지 볼까?']],
      options: [
        ['첫 줄부터 다른데?', 'confused', '어? 나 이거 세 줄이나 썼어.'],
        ['여기 내 거 봐.', 'happy', '옆에 내 것도 붙여 놓자.'],
      ],
    };
    return {
      lines: [['normal', '왜 자꾸 이쪽을 봐?'], ['smug', '내 답 보려고?']],
      options: [
        ['응. 바꿔 놓으려고.', 'shock', '내 시험지에는 그리지 마!'],
        ['그냥 네가 웃길래.', 'happy', '아까 네 그림 생각나서.'],
      ],
    };
  }
  return { react, chat };
})();
