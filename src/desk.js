// The classroom is the result screen of the open exam, also available
// between questions. One replay must not count as a second experiment.
const Desk = (() => {
  const memoryKey = 'paper-seatmate-v1';
  const shown = new WeakMap();
  let last, keepsake, firstReply, afterBell = false;
  let scene, lines, beat, typing, answer;
  const nextRound = $('#nextRound'), note = $('#termNote');
  const say = $('#say'), replies = $('#replies'), jump = $('#atMoment');
  try {
    const memory = JSON.parse(localStorage.getItem(memoryKey));
    afterBell = memory?.afterBell === true;
    if (['ink', 'eraser'].includes(memory?.firstReply)) firstReply = memory.firstReply;
    if (Routes.open({}, memory?.last?.no)) last = memory.last;
    if (Routes.open({}, memory?.keepsake?.no)) keepsake = memory.keepsake;
  } catch {}
  function remember(record) {
    last = record;
    if (record.winner === 'me') keepsake = record;
    save();
  }
  function save() {
    try { localStorage.setItem(memoryKey, JSON.stringify({ last, keepsake, firstReply, afterBell })); }
    catch { /* The conversation still continues in this tab. */ }
  }
  function refresh(passed) {
    const aside = Classmate.chat(last, passed, keepsake, firstReply, afterBell);
    $('#lastBell').hidden = !afterBell || passed !== questions.length;
    $('#passedLabel').hidden = !$('#lastBell').hidden;
    $('#mapTalk .actor').dataset.mood = aside.ending ? 'happy' : aside.lines[0][0];
    $('#deskQuote').textContent = aside.lines[0][1];
    $('#deskAction').textContent = aside.ending ? '종례' : '말 걸기';
  }
  function chat(passed) {
    begin(Classmate.chat(last, passed, keepsake, firstReply, afterBell));
  }
  $('#lastBell').onclick = () => begin(Classmate.chat(last, questions.length, keepsake, firstReply));
  // The last frame earns the mark. Showing the comic is optional and
  // replaying a paper must never push another attempt into the history.
  function record() {
    const actual = run.sim;
    let result = shown.get(actual) ?? Atlas.review(run);
    if (!result) {
      result = Classmate.react(run, mine, Atlas.previous(level.no) || last);
      shown.set(actual, result);
      remember(result.record);
      Atlas.mark(run, result);
    }
    return result;
  }
  function reveal() {
    cancelSeek();
    cancelAnimationFrame(frameId);
    const actual = run.sim;
    const result = record();
    const { ideal, grade } = result;
    const verdict = actual.stopped ? '측정 실패' :
      grade.winner === 'practice' ? '연습' :
      grade.winner === 'both' ? '공동 정답' :
      grade.winner === 'tie' ? '무승부' :
      grade.winner === 'npc' ? '모범생 승리' : grade.error === 0 ? '정답!' : '근접 승리';
    $('#verdict').textContent = verdict;
    $('#verdict').dataset.win = String(grade.winner === 'me' || grade.winner === 'both');
    const values = [
      ['내 답', mine === null ? '빈칸' : unit(mine), grade.error],
      ['실측', actual.stopped ? stopText[actual.stopped] : unit(decimal(actual.value))],
      ['한정석', unit(ideal), grade.npcError],
    ];
    $('#comparison').replaceChildren(...values.map(([label, value, error]) => {
      const cell = document.createElement('span'), number = document.createElement('b');
      number.textContent = value;
      if (error != null) cell.title = '실측과의 차이 ' + unit(decimal(error));
      cell.append(label + ' ', number);
      return cell;
    }));
    begin(result);
  }
  function begin(part) {
    clearTimeout(typing);
    scene = part;
    answer = null;
    const exam = !!part.grade;
    lines = part.lines.slice();
    beat = 0;
    $('#reaction').dataset.kind = exam ? 'mark' : part.ending ? 'ending' : 'chat';
    $('#endline').hidden = $('.nextActions').hidden = true;
    $('#advance').hidden = false;
    $('#skipLines').textContent = exam ? '채점표' : '문항 선택';
    $('#advance span').textContent = part.ending ? '종례 후' : exam ? level.no + '번 · ' + level.title : '쉬는 시간';
    $('#marksheet').hidden = $('#replay').hidden = $('#retry').hidden = !exam;
    $('#retry').textContent = mine === null ? '답 고르기' : '다시 풀기';
    $('#next').textContent = '문항 선택';
    const won = exam && $('#verdict').dataset.win === 'true';
    $('#next').classList.toggle('primary', !exam);
    $('#retry').classList.toggle('primary', exam && !won);
    nextRound.hidden = !won;
    if (won) {
      const n = Atlas.nextOpen(level.no);
      nextRound.textContent = n ? n + '번 풀기 →' : '종례 보러 가기 →';
    }
    note.hidden = !part.ending;
    if (part.ending) {
      const wins = Atlas.marks().filter(mark => mark === 'me').length;
      $('#termNote span').textContent = '내 승리 ' + wins + '　공동 정답 ' + (questions.length - wins);
      // A bell made of pairs of slowly decaying partials.
      [784, 622, 698, 523].forEach((hz, i) => {
        tone(hz, .83, i * .28, .046);
        tone(hz * 2.015, .49, i * .28, .013);
      });
    }
    jump.hidden = !part.moment;
    if (part.moment) {
      jump.textContent = part.moment.label;
      jump.title = decimal(run.poses[part.moment.tick].t) + '초로 돌아가서 그림 고치기';
    }
    replies.replaceChildren(...scene.options.map(([line], i) => {
      const b = document.createElement('button');
      b.textContent = line;
      b.onclick = () => reply(i);
      return b;
    }));
    screen('reaction');
    say.classList.remove('done');
    speak();
    say.focus({ preventScroll: true });
  }
  function reply(i) {
    if (lines.length !== scene.lines.length || $('#endline').hidden) return;
    const [me, mood, line] = scene.options[i];
    answer = me;
    if (scene.opening) {
      firstReply = i === 0 ? 'ink' : 'eraser';
      save();
    }
    if (scene.record) remember({ ...scene.record, reply: i });
    const mineSays = document.createElement('span');
    mineSays.textContent = '나　“' + me + '”';
    replies.replaceChildren(mineSays);
    lines.push([mood, line]);
    beat++;
    say.classList.remove('done');
    say.focus({ preventScroll: true });
    pencil();
    speak();
  }
  function speak() {
    const [mood, line] = lines[beat];
    Panel.cut(mood, beat);
    $('#say .actor').setAttribute(
      'aria-label',
      {
        normal: '말을 거는',
        smug: '안경을 올리며 웃는',
        happy: '활짝 웃는',
        shock: '깜짝 놀란',
        annoyed: '이마를 짚은',
        confused: '고개를 갸웃하는',
      }[mood] + ' 한정석',
    );
    const out = $('#speech');
    say.setAttribute('aria-label', '한정석. ' + line + (beat < lines.length - 1 ? ' 대화 계속' : ''));
    const shown = document.createTextNode('');
    const rest = document.createElement('span');
    rest.style.visibility = 'hidden';
    rest.setAttribute('aria-hidden', 'true');
    out.replaceChildren(shown, rest);
    let i = 0;
    function draw() {
      shown.data = line.slice(0, ++i);
      rest.textContent = line.slice(i);
      if (i < line.length) {
        typing = setTimeout(draw, /[.?!…]/.test(line[i - 1]) ? 110 : 44);
      } else completeLine();
    }
    if (reduced()) completeLine();
    else typing = setTimeout(draw, beat ? 105 : 160);
  }
  function completeLine() {
    clearTimeout(typing);
    typing = null;
    $('#speech').textContent = lines[beat][1];
    if (beat !== lines.length - 1) return;
    say.classList.add('done');
    if (!$('#endline').hidden) return;
    $('#endline').hidden = $('.nextActions').hidden = false;
    $('#advance').hidden = true;
    if (scene.grade) {
      const won = $('#verdict').dataset.win === 'true';
      tone(won ? 523 : 330, 0.14);
      tone(won ? 784 : 247, 0.19, 0.11);
    }
  }
  function advance() {
    if (typing) return completeLine();
    if (beat < lines.length - 1) {
      tone(630, 0.05);
      beat++;
      speak();
    }
  }
  function back() {
    clearTimeout(typing);
    if (scene.ending && !$('#endline').hidden) {
      afterBell = true;
      save();
    }
    tone(660);
    Atlas.show();
  }
  $('#skipLines').onclick = () => {
    if (!scene.grade) return back();
    beat = lines.length - 1;
    clearTimeout(typing);
    speak();
    completeLine();
    say.focus({ preventScroll: true });
  };
  $('#continueLine').onclick = say.onclick = advance;
  note.onclick = () => {
    if (typing) completeLine();
    Cut.yearbook(Atlas.marks(), lines, answer);
  };
  $('#saveCut').onclick = () => {
    if (typing) completeLine();
    Cut.open(run, lines, answer);
  };
  $('#next').onclick = back;
  nextRound.onclick = () => {
    clearTimeout(typing);
    const n = Atlas.nextOpen(level.no);
    if (n) Atlas.pick(n);
    else begin(Classmate.chat(last, questions.length, keepsake, firstReply));
  };
  $('#retry').onclick = () => {
    clearTimeout(typing);
    tone(400);
    revise(run.world);
  };
  $('#replay').onclick = () => {
    clearTimeout(typing);
    run.seek(0);
    film();
  };
  jump.onclick = () => {
    clearTimeout(typing);
    run.seek(scene.moment.tick);
    film(false);
    Editor.notice(scene.moment.label + ' · 여기서 그림을 바꿔도 돼요.');
  };
  return { refresh, chat, record, reveal, advance, reply, back };
})();
