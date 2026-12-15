// Movie frames are read-only views of a completed run. Exporting or
// scrubbing never seeks the player's experiment, regrades it, or uploads it.
const Studio = (() => {
  const dialog = $('#studio'), canvas = $('#movie'), slider = $('#movieSeek');
  const c = canvas.getContext('2d', { alpha: false });
  const red = '#b42b20', ink = '#161513', grey = '#696560';
  const image = new Image();
  const teasers = {
    1: '사포는 언제부터 공을 늦출 수 있을까?',
    2: '충돌이 먼저일까, 튕기는 게 먼저일까?',
    3: '부호 조심! A가 위로 갈지 아래로 갈지부터 보자.',
    4: '축을 옮기면 두 공이 그리는 원도 바뀌어.',
    5: '꼭대기에서 공은 어느 쪽으로 달리고 있을까?',
    6: '얼마나 높이 튈까? 가로 속력도 변할까?',
    7: '수평면에 머무는 시간부터 생각해 봐.',
    8: '셔터가 닫힐 때까지 용수철이 다시 펴질까?',
    9: '중력과 자석이 공에 해 준 일을 더해 봐.',
    10: 'B가 수평면을 떠날 때 얼마나 빠를까?',
  };
  const status = (line) => { $('#movieStatus').textContent = line; };
  let scene, raf, clock, at, recording, format;
  const sans = 'ExamSans, sans-serif', serif = 'ExamSerif, ExamSans, serif', pen = 'Writing, cursive';
  const secondTake = {
    1: '그대로 위에 붙이면 얼마나 달라질까?',
    2: '같은 공을 충돌이 끝난 뒤에 튕겨 보자.',
    3: '이번엔 양쪽 질량의 비를 뒤집어 보자.',
    4: '힘의 팔을 한 칸만 줄여 볼까?',
    5: '공이 가는 방향과 정반대로 밀자!',
    6: '이번엔 높이를 바꿔 볼까?',
    7: '0.25초만 늦게 튕겨 볼게.',
    8: '용수철을 조금 일찍 만나게 해 보자.',
    9: '자석을 왼쪽으로 옮기면 어떨까?',
    10: 'B가 끝을 지나기 직전에 튕겨 보자.',
  };

  function text(words, x, y, size, family = sans, color = ink, weight = 700, max = 950) {
    c.font = weight + ' ' + size + 'px ' + family;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.fillText(words, x, y, max);
  }
  function paragraph(words, x, y, width, size, lines, weight, family = sans, color = ink) {
    let rows;
    do {
      c.font = weight + ' ' + size + 'px ' + family;
      rows = [''];
      for (const word of words.replace(/(몇|\d) (m|rad|N|kg)/g, '$1\u00a0$2').split(' ')) {
        const line = (rows.at(-1) + ' ' + word).trim();
        if (rows.at(-1) && c.measureText(line).width > width) rows.push(word);
        else rows[rows.length - 1] = line;
      }
      if (rows.length <= lines) break;
      size -= 2;
    } while (size > 24);
    rows.forEach((line, i) => text(line, x, y + (i - (rows.length - 1) / 2) * size * 1.3,
      size, family, color, weight, width));
  }
  function ring(x, y, rx, ry, fraction) {
    c.strokeStyle = red;
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.beginPath();
    c.ellipse(x, y, rx, ry, rx > 200 ? -0.04 : -0.12, -1.95, -1.95 + 6.75 * Math.min(1, fraction));
    c.stroke();
  }
  function friend(mood, message) {
    c.save();
    c.beginPath();
    c.rect(72, 1360, 202, 202);
    c.clip();
    if (image.naturalWidth) c.drawImage(image, (mood % 3) * 512 + 55,
      Math.floor(mood / 3) * 512 + 8, 402, 402, 72, 1360, 202, 202);
    c.restore();
    c.strokeStyle = ink;
    c.lineWidth = 3;
    c.strokeRect(72, 1360, 202, 202);
    paragraph(message, 638, 1461, 625, 43, 3, 600);
  }

  function take(record, settings) {
    const frame = Object.create(record);
    const result = Puzzles.evaluate(record);
    const peakIndex = record.level.no === 9 ? record.poses.findIndex((p) => Puzzles.speed(p) === result.peak) : null;
    return { frame, record, result, settings, peakIndex, length: Math.max(3, Math.min(6, record.sim.t * 1.55)) };
  }
  function render(seconds, still = false) {
    const { n, main, question, quiz, intro, first, cut, duration } = scene;
    at = Math.max(0, Math.min(seconds, duration));
    slider.value = at;
    slider.style.setProperty('--fill', 100 * at / duration + '%');
    const early = first && at < intro + cut - 1.8;
    const second = first && !early;
    const prompt = at < intro || (second && at < intro + cut);
    const { frame, result, settings, length, peakIndex } = early ? first : main;
    const local = at - intro - (second ? cut : 0);
    const progress = Math.min(1, Math.max(0, local / length));
    const end = progress === 1;
    const page = Margin.problems[n];
    frame.tick = Math.floor(progress * frame.end);
    frame.sim = prompt ? null : frame.poses[frame.tick];
    c.fillStyle = 'white';
    c.fillRect(0, 0, 1080, 1920);
    // Keep the question code, rightmost choice and explanation clear of
    // common caption and playback controls in a portrait video.
    c.save();
    c.translate(9, 75);
    c.scale(0.93, 0.93);
    text(quiz ? question.code : '제 4 교시', 183, 132, 34, quiz ? sans : serif);
    text('물리학 Ⅰ', 530, 128, 55, serif);
    text(String(scene.number).padStart(2, '0'), 925, 125, 56, serif);
    c.fillRect(65, 185, 938, 5);
    c.fillRect(65, 197, 938, 2);
    paragraph(quiz ? question.ask : page.hook, 530, 322, 912, 69, 2, 800);
    paragraph(Prediction.setup(n, settings), 532, 469, 916, 41, 2, 500, serif);
    text(page.facts, 530, 561, 31, sans, grey, 500, 895);
    c.save();
    c.translate(58, 583);
    PuzzleInk.draw(c, 936, 522, {
      trial: frame, input: settings, peakIndex, compact: true, quiz,
      compare: second && end && [1, 5, 6, 9, 10].includes(n) ? first.record : null,
    });
    c.restore();
    c.fillStyle = '#c0bdb8';
    c.fillRect(69, 1122, 910, 2);
    c.fillStyle = red;
    c.fillRect(69, 1120, 910 * (prompt ? -local / (second ? 1.8 : intro) : progress), 5);
    const clock = prompt ? (second ? '조건을 바꾸면?' :
      (quiz ? '가장 가까운 보기를 고르세요' : '결과를 예상해 보세요') + (still ? '' : '　' + Math.ceil(-local) + '초')) :
      end ? '실험 결과' : (first ? (early ? '첫 번째 실험   ' : '두 번째 실험   ') : '') + Margin.fmt(frame.sim.t) + ' s';
    text(clock, 524, 1171, 34, sans, grey, 500);
    if (quiz) {
      question.choices.forEach((num, i) => {
        const x = 146 + i * 189;
        const answer = end && i === question.correct;
        text(Prediction.numbers[i] + ' ' + num, x, 1261, 43, serif, answer ? red : ink, 700, 174);
        if (answer) ring(x, 1262, 95, 51, (local - length) * 3);
      });
    } else if (end) {
      text(Margin.measure(n, frame.sim, result.peak), 524, 1261, 59, sans, red, 800, 857);
      if (result.pass) ring(524, 1265, Math.min(457, c.measureText(
        Margin.measure(n, frame.sim, result.peak)).width / 2 + 45), 62, (local - length) * 3);
    } else {
      paragraph(page.goal, 524, 1267, 900, 42, 2, 600);
    }
    if (!end) {
      friend(prompt ? 1 : 0, quiz ? teasers[n] : second ? secondTake[n] : page.opening);
    } else if (quiz) {
      friend(4, '정답은 ' + (question.correct + 1) + '번! ' + question.insight);
    } else if (early && n === 6) {
      friend(5, '12 m! 다른 높이에서도 여기에 떨어질까?');
    } else {
      friend(result.pass ? 2 : 5, Margin.comment(n, frame.sim, result, first ? { low: true, high: true } : {}));
    }
    c.save();
    c.translate(524, 1671);
    c.rotate(-0.06);
    text('시험지를 망쳐라!', 0, 0, 75, pen, red, 400);
    c.fillRect(-193, 46, 385, 4);
    c.restore();
    if (quiz) text('받은 문제에서 풀기   ' + question.code, 524, 1790, 36, sans, grey, 500);
    c.restore();
  }

  function preview() {
    cancelAnimationFrame(raf);
    clock = performance.now();
    render(0);
    raf = requestAnimationFrame(play);
  }
  function play(t) {
    render((t - clock) / 1000);
    if (at < scene.duration) raf = requestAnimationFrame(play);
    else if (recording?.recorder.state === 'recording') recording.recorder.stop();
  }
  function style(mode) {
    cancelAnimationFrame(raf);
    const quiz = mode === 'quiz';
    scene.quiz = quiz;
    scene.first = mode === 'pair' && scene.other;
    scene.intro = quiz ? 5 : 3;
    scene.cut = scene.first ? scene.first.length + 4 : 0;
    scene.duration = scene.intro + scene.main.length + scene.cut + 3.5;
    slider.max = scene.duration;
    $('#movieQuiz').setAttribute('aria-pressed', String(quiz));
    $('#movieStyle').setAttribute('aria-pressed', String(mode === 'single'));
    $('#moviePair').setAttribute('aria-pressed', String(mode === 'pair'));
    $('#filmShare').hidden = !quiz;
    $('#filmCopy').hidden = true;
    $('#filmCode').textContent = '문제 코드  ' + scene.question.code;
    $('#copyFilm').textContent = ProblemLink.label;
    $('#videoSpec').textContent = '1080 × 1920 · 무음 · ' + scene.duration.toFixed(1) + '초';
    status(format ? '저장할 때는 이 창을 열어 두세요.' : '이 브라우저에서는 PNG 저장만 지원합니다.');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) render(0);
    else preview();
  }
  function supported() {
    if (!canvas.captureStream || !window.MediaRecorder?.isTypeSupported) return;
    return ['video/mp4;codecs=avc1.42E028', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']
      .find((mimeType) => MediaRecorder.isTypeSupported(mimeType));
  }
  function enable() {
    for (const b of dialog.querySelectorAll('.studioControls button, input')) b.disabled = !!recording;
    $('#movieRecord').disabled = !!recording || !format;
    $('#movieRecord').textContent = recording ? '녹화 중…' :
      !format ? '영상 저장 불가' : format.includes('mp4') ? 'MP4 저장' : 'WebM 저장';
  }
  function saveFile(blob, name, report = status) {
    const a = document.createElement('a');
    a.download = name;
    a.href = URL.createObjectURL(blob);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    report('저장 요청을 보냈습니다. 다운로드 목록을 확인하세요.');
  }
  const filename = () => 'psikpsik-' + (scene.quiz ? scene.question.code :
    String(scene.n).padStart(2, '0') + (scene.first ? '-compare' : ''));
  function stop() {
    cancelAnimationFrame(raf);
    const active = recording;
    recording = null;
    if (active?.recorder.state === 'recording') active.recorder.stop();
    active?.stream.getTracks().forEach((t) => t.stop());
    enable();
  }
  function record() {
    cancelAnimationFrame(raf);
    const chunks = [];
    let stream;
    const fail = () => {
      stop();
      stream?.getTracks().forEach((t) => t.stop());
      status('녹화를 마치지 못했습니다. 현재 장면은 PNG로 저장할 수 있어요.');
    };
    try {
      render(0);
      stream = canvas.captureStream(30);
      const recorder = new MediaRecorder(stream, { mimeType: format, videoBitsPerSecond: 5400000 });
      recording = { recorder, stream };
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      recorder.onerror = () => { if (recording?.recorder === recorder) fail(); };
      recorder.onstop = () => {
        if (recording?.recorder !== recorder) return;
        if (!chunks.length || at < scene.duration) return fail();
        stop();
        const type = recorder.mimeType || format;
        saveFile(new Blob(chunks, { type }), filename() + (type.includes('mp4') ? '.mp4' : '.webm'));
      };
      recorder.start();
      status('창을 닫으면 녹화가 취소됩니다.');
      enable();
      preview();
    } catch { fail(); }
  }
  function portrait() {
    if (!image.src) image.src = getComputedStyle($('.faceCut .actor')).backgroundImage.slice(5, -2);
    return image;
  }
  function open(trial, input, other, quiz = false, version = 2) {
    portrait();
    scene = {
      n: trial.level.no, number: quiz ? 11 : trial.level.no,
      main: take(trial, input), question: Prediction.create(trial, input, version),
      other: other && take(other.record, other.input),
    };
    if (!scene.other && scene.main.result.pass && !quiz) {
      const alt = Puzzles.contrast(scene.n, input);
      if (alt) {
        scene.other = take(Puzzles.replay(scene.n, alt), alt);
      }
    }
    $('#moviePair').hidden = !scene.other;
    format = supported();
    dialog.showModal();
    enable();
    style(quiz ? 'quiz' : scene.other ? 'pair' : 'single');
  }
  function seek(seconds, still = false) {
    cancelAnimationFrame(raf);
    render(seconds, still);
  }
  slider.oninput = () => seek(+slider.value);
  $('#moviePair').onclick = () => style('pair');
  $('#movieStyle').onclick = () => style('single');
  $('#movieQuiz').onclick = () => style('quiz');
  $('#copyFilm').onclick = () => ProblemLink.copy(scene.question.code, $('#filmCopy'), $('#movieStatus'));
  $('#movieRestart').onclick = preview;
  $('#movieRecord').onclick = record;
  $('#movieStill').onclick = () => {
    cancelAnimationFrame(raf);
    const name = filename() + '-' + Math.round(at * 100) + '.png';
    canvas.toBlob((blob) => {
      if (blob) saveFile(blob, name);
      else status('그림을 저장하지 못했습니다.');
    });
  };
  image.onload = () => { if (dialog.open) render(at); };
  // A close event is queued. Opening the next film in the same frame
  // must not discard the new scene when that old event is delivered.
  dialog.onclose = () => {
    if (dialog.open) return;
    stop();
    scene = null;
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && recording) {
      stop();
      status('다른 창으로 이동해 녹화를 취소했습니다.');
    }
  });
  return { open, saveFile, portrait, seek };
})();
