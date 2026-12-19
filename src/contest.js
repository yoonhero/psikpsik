// The play strip follows the current paper, including rewinds. It never
// looks up the textbook answer while the player is still experimenting.
const Contest = (() => {
  const rival = $('#rival'), actor = $('#rival .actor'), aside = $('#asideLine');
  const call = $('#rivalName'), hint = $('#playHint span');
  const stamp = $('#earnedMark'), reply = $('#faceReply');
  const celebrated = new WeakSet();
  reply.onclick = () => $('#skip').click();
  stamp.onanimationend = e => {
    if (e.target === stamp) stamp.hidden = true;
  };
  let lastLine, lastHint, lastCue, lastMark;
  // The short prompts retain the quantity, reference point and clock.
  // The original printed question is always one tap away.
  const tasks = {
    1: ['O에서 첫 착지점까지 몇 m?', 'A 1 kg · 8 m/s · 높이 5 m', '네가 먼저 찍어. 난 계산할게.'],
    2: ['2초 뒤 B의 속력은 몇 m/s?', 'A 1 kg · B 2 kg · 탄성 충돌', '계속 A만 보고 있었지?'],
    3: ['1.5초간 A의 높이 변화는 몇 m?', 'A 3 kg · B 2 kg · 정지 출발', '어느 쪽이 내려갈지부터 내기할까?'],
    4: ['1.5초 뒤 각속도의 크기는?', '축 O · 수직으로 6 N · 단위 rad/s', '너 설마 책상도 돌리려는 건 아니지?'],
    5: ['P에서 Q까지 처음 가는 데 몇 초?', '반지름 2.5 m · 속력 5 m/s', '반 바퀴야. 한 바퀴 아니고.'],
    6: ['O에서 두 번째 착지점까지 몇 m?', 'A 1 kg · 6 m/s · 완전 탄성 충돌', '내가 세 줄게. 두 번째야.'],
    7: ['출발부터 첫 착지까지 몇 초?', 'A 2 kg · 6 m/s · 높이 5 m', '책상 위에 있을 때부터 잴 거야.'],
    8: ['1.5초 뒤 A의 속력은 몇 m/s?', '빗면 30° · A 1 kg · 정지 출발', '떼굴떼굴… 아, 미끄러지는 거지.'],
    9: ['첫 최저점 Q에서 몇 m/s?', '수평에서 출발 · 길이 3.2 m · A 1 kg', 'Q 찍으면 내가 외칠게.'],
    10: ['O에서 B의 첫 착지점까지 몇 m?', 'A 2 kg · B 1 kg · 탄성 충돌', '난 B 볼게. 넌 어디 볼 거야?'],
  };
  const tools = {
    fans: ['confused', '공기 저항은 무시하랬는데… 바람은?'],
    springs: ['normal', '어디까지 눌릴까?'],
    lines: ['confused', '거기 원래 선이 있었어?'],
    rods: ['normal', '받침을 어디에 둘 건데?'],
    axis: ['normal', '거기가 회전 중심이구나.'],
    motors: ['shock', '시험지에 전기가 들어와?!'],
    magnets: ['smug', '잠깐만. 나 안경 좀 벗을게.'],
    paint: ['annoyed', '마찰이 없다고 밑줄까지 쳤는데…'],
    sand: ['shock', '책상 틈에 들어간다!'],
    pads: ['normal', '바닥에 뭘 깔려고?'],
    patches: ['confused', '거기다 사포를 붙인다고?'],
    kick: ['normal', '손가락으로 공을 튕길 셈이야?'],
    erase: ['happy', '내 지우개, 잘 지워지지?'],
  };
  const cues = {
    start: ['smug', '자, 눈 떼지 마.'],
    blank: ['normal', '연습이니까 이번엔 같이 보자.'],
    wind: ['shock', '야, 내 시험지도 날아가!'],
    kick: ['shock', '어? 방금 속도가…!'],
    rough: ['confused', '잠깐, 마찰이 생겼잖아.'],
    magnet: ['confused', '공이 왜 그쪽으로 가지?'],
    motor: ['annoyed', '돌아가는 게 하나 더 생겼어…'],
    board: ['shock', '네가 그린 선에 부딪혔어!'],
    spring: ['shock', '눌렸다!'],
    sand: ['confused', '모래에 닿았어!'],
    pair: ['normal', '부딪혔다. 이제 B!'],
    bounce: ['happy', '하나! 이번에 닿으면 끝이야.'],
  };
  function say(mood, message, name = '한정석') {
    if (lastLine === message && actor.dataset.mood === mood && call.textContent === name) return;
    lastLine = aside.textContent = message;
    actor.dataset.mood = mood;
    call.textContent = name;
    if (!reduced()) {
      actor.getAnimations().forEach(a => a.cancel());
      actor.animate([{ transform: 'translateY(5%) rotate(-3deg)' }, { transform: 'none' }],
        { duration: 230, easing: 'ease-out' });
    }
  }
  function question(q) {
    const [goal, givens] = tasks[q.no];
    $('#qn').textContent = q.no + '.';
    $('#objective').textContent = goal;
    $('#givens').textContent = givens;
    $('#printTitle').textContent = q.no + '. ' + q.title;
    $('#printedStem').innerHTML = $('#problem').innerHTML = problemText(q);
    lastLine = null;
  }
  function unmark() {
    if (!lastMark) return;
    lastMark = null;
    stamp.hidden = reply.hidden = true;
    delete rival.dataset.grade;
    rival.classList.remove('celebrate');
  }
  function plan(tool = Editor.armed) {
    unmark();
    lastCue = null;
    const guess = mine !== null;
    const custom = guess && !level.answers.includes(mine);
    const built = !!run.kick || Objects.list(run.world).length || run.world.motors.length;
    const note = !guess ? '답을 먼저 찍어 봐. 비워 두면 연습이야.' :
      built ? '준비됐으면 승부! 실험 도중에도 고칠 수 있어.' :
        '공을 끌어 튕기거나 도구로 그림을 바꿔 봐.';
    if (lastHint !== note) lastHint = hint.textContent = note;
    hint.parentElement.classList.toggle('emptySheet', !built && !tool);
    if (tool === 'rods' && Editor.selected?.pivot != null) return say('confused', '그 축을 옮기면 어느 쪽으로 기울까?');
    if (tool && tools[tool]) return say(...tools[tool]);
    if (custom) return say('confused', '그 숫자, 보기에 없잖아?');
    if (run.kick) return say('confused', '그 화살표대로 튕겨 나간다고?');
    if (guess) return say('smug', unit(mine) + (built ? '? 이 그림으로?' : '? 그림은 더 바꿔도 돼.'));
    if (built) return say('happy', '답도 찍을래? 그냥 연습할래?');
    say('normal', tasks[level.no][2]);
  }
  // The physics flags persist for the rest of a trial. Compare poses so
  // that a later impact can replace the line for an earlier impulse.
  function since(s, before) {
    if (level.n === 2 && s.hits.length > before.hits.length) return 'bounce';
    if (s.kickUsed && !before.kickUsed) return 'kick';
    if (s.pairHits > before.pairHits) return 'pair';
    if (s.lineHits > before.lineHits || (s.rodHit && !before.rodHit)) return 'board';
    if (s.springUsed && !before.springUsed) return 'spring';
    if (s.sandUsed && !before.sandUsed) return 'sand';
    if (s.windUsed && !before.windUsed) return 'wind';
    if (s.roughUsed && !before.roughUsed) return 'rough';
    if (s.magnetUsed && !before.magnetUsed) return 'magnet';
    if (s.motorUsed && !before.motorUsed) return 'motor';
  }
  function live(s) {
    unmark();
    // Search the same recorded prefix when playing, skipping or rewinding.
    let left = 0, right = run.tick;
    let cue = since(s, run.poses[0]);
    while (cue && right - left > 1) {
      const mid = Math.floor((left + right) / 2);
      const newer = since(s, run.poses[mid]);
      if (newer) {
        cue = newer;
        left = mid;
      } else right = mid;
    }
    cue ??= mine === null ? 'blank' : 'start';
    if (lastCue !== cue) {
      lastCue = cue;
      say(...cues[cue]);
    }
  }
  function finish(result) {
    if (lastMark === result) return;
    lastMark = result;
    lastCue = null;
    reply.hidden = false;
    const { grade, ideal } = result;
    const won = grade.winner === 'me';
    const same = grade.winner === 'both';
    const status = run.sim.stopped ? '측정 실패' : won ? (grade.error ? '근접 승리!' : '정답! 내 승리') :
      same ? '공동 정답!' : grade.winner === 'tie' ? '무승부' :
        grade.winner === 'practice' ? '연습 끝' : '한정석 승리';
    rival.dataset.grade = won || same ? 'win' : 'review';
    if (run.sim.stopped) say('confused', '그림을 고쳐서 다시 재 볼래?', status);
    else if (grade.winner === 'practice') say('happy', '이번엔 답을 찍고 붙어 볼까?', status);
    else say(won ? 'shock' : same ? 'happy' : grade.winner === 'tie' ? 'confused' : 'smug',
      '내 답 ' + unit(mine) + '　정석 ' + unit(ideal), status);
    // A replay, scrub, paused render or a saved run shares the same scene.
    if (celebrated.has(result)) return;
    celebrated.add(result);
    if (won || same) {
      rival.classList.add('celebrate');
      if (!reduced()) {
        stamp.querySelector('span').textContent = same ? '공동 정답' : grade.error ? '근접 승리' : '정답!';
        stamp.hidden = false;
      }
      tone(659, .14, 0, .055, 'triangle');
      tone(784, .15, .085, .055, 'triangle');
      tone(won ? 1046 : 880, .28, .17, .06, 'triangle');
    }
  }
  return { question, plan, live, finish };
})();
