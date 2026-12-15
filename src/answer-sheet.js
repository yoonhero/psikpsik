// The keepsake is rebuilt from the two students' actual solutions. A blank
// number only gets its starting diagram, never a canonical solution.
const AnswerSheet = (() => {
  const dialog = $('#sheetDialog'), canvas = $('#sheetImage'), save = $('#saveSheet');
  const c = canvas.getContext('2d', { alpha: false });
  const ink = '#161513', grey = '#65625f', red = '#b32c21';
  const serif = 'ExamSerif, serif', pen = 'Writing, cursive', sans = 'ExamSans, sans-serif';
  const fmt = Margin.fmt;
  let generation = 0;
  const frame = () => new Promise(requestAnimationFrame);
  const status = (text) => { $('#sheetStatus').textContent = text; };
  function text(message, x, y, size, family, align = 'left', color = ink, width = 960) {
    c.font = (family === pen ? 400 : family === serif ? 700 : 500) + ' ' + size + 'px ' + family;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.fillText(message, x, y, width);
  }
  function line(x, y, w, h, color = ink) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function ring(x, y, w, h) {
    c.beginPath();
    c.ellipse(x, y, w, h, -0.16, -1.9, 4.87);
    c.strokeStyle = red;
    c.lineWidth = 4;
    c.stroke();
  }
  function header(score) {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, canvas.width, canvas.height);
    text('제 4 교시', 53, 93, 29, serif);
    text('과학탐구 영역  (물리학Ⅰ)', 540, 94, 31, serif, 'center');
    text('공동 답안지', 1027, 93, 29, serif, 'right');
    line(52, 135, 976, 4);
    line(52, 146, 976, 2);
    text('시험지를 망쳐라!', 54, 221, 69, serif);
    c.save();
    c.translate(882, 218);
    c.rotate(-0.04);
    text(score + ' / 10', 0, 0, 80, pen, 'center', red);
    ring(0, 0, 123, 53);
    c.restore();
    line(52, 303, 976, 3);
    line(539, 305, 2, 1310, '#bfbcb7');
  }
  function caption(n, a, record, other) {
    const s = record.sim, result = Puzzles.evaluate(record);
    switch (n) {
      case 1: return '수평면에 사포 ' + a.length + ' m   →   ' + fmt(s.hits[0].x) + ' m';
      case 2: return fmt(a.when) + '초에 ' + s.kickTarget + '를 튕겨 ' + fmt(s.value) + ' m/s';
      case 3: return 'A와 B는 ' + record.level.m + ' kg, ' + record.level.second.m + ' kg   ·   ↑ ' + fmt(s.value) + ' m';
      case 4: return 'B에서 ' + a.arm + ' m   ·   ' + fmt(s.value) + ' rad/s';
      case 5: return '꼭대기에서 ' + Puzzles.controls[5][0].labels[a.dir] + '   ·   ' + fmt(s.t) + '초';
      case 6: return other ? '두 높이   ' + fmt(Puzzles.evaluate(other).peak) + ' m, ' + fmt(result.peak) + ' m' :
        '한 길 발견   ·   높이 ' + fmt(result.peak) + ' m';
      case 7: return fmt(a.when) + '초에 튕겨 ' + fmt(s.t) + '초에 착지';
      case 8: return a.distance + ' m, ' + a.stiffness + ' N/m   ·   ↑ ' + fmt(s.value) + ' m/s';
      case 9: return '최고 ' + fmt(result.peak) + '   ·   Q에서 ' + fmt(s.value) + ' m/s';
      case 10: return 'B ' + fmt(s.landings.B.t) + '초, A ' + fmt(s.landings.A.t) + '초   ·   5 m';
    }
  }
  function diagram(n, solved, record, input, other) {
    const x = n % 2 ? 54 : 554, y = 310 + Math.floor((n - 1) / 2) * 262;
    const title = Margin.problems[n].title;
    text(n + '.', x + 37, y + 36, 34, serif, 'center');
    if (solved) ring(x + 34, y + 35, 28, 24);
    text(title, x + 82, y + 36, 31, serif, 'left', ink, 372);
    c.save();
    c.translate(x + 8, y + 59);
    c.beginPath();
    c.rect(0, 0, 450, 151);
    c.clip();
    if (!record.sim) c.globalAlpha = 0.46;
    const peak = n === 9 && record.sim ? Puzzles.evaluate(record).peak : null;
    const peakIndex = peak != null ? record.poses.findIndex((p) => Puzzles.speed(p) === peak) : null;
    PuzzleInk.draw(c, 450, 151, { trial: record, input, compact: true, sheet: true, compare: other, peakIndex });
    c.restore();
    const detail = record.sim ? caption(n, input, record, other) : '남겨 둔 문제';
    text(detail, x + 233, y + 228, 26, sans, 'center', solved ? red : grey, 436);
    if (n <= 8) line(x, y + 256, 469, 1.5, '#bfbcb7');
    return n + '번 ' + title + '. ' + detail;
  }
  function footer(image, all, club) {
    line(52, 1615, 976, 3);
    if (image.naturalWidth) {
      c.drawImage(image, 567, 520, 402, 402, 63, 1651, 158, 158);
      c.strokeStyle = ink;
      c.lineWidth = 3;
      c.strokeRect(63, 1651, 158, 158);
    }
    text(all ? '뒤에 한 칸 더 그리자. 이번엔 우리가 문제 낼 차례야.' :
      '둘 다 5 m. 조금 늦게 와도 같은 답이네.', 264, 1697, 39, pen, 'left', ink, 740);
    if (club) {
      c.save();
      c.translate(376, 1776);
      c.rotate(-0.04);
      text('사진부 검수', 0, 0, 33, pen, 'center', red);
      ring(0, 0, 110, 36);
      ring(0, 0, 103, 33);
      c.restore();
    }
    text('나와 옆자리 한정석이 함께 풀었음.', 1000, 1776, 38, pen, 'right', red, 483);
  }
  async function open(book, club) {
    const token = ++generation;
    const live = () => token === generation && dialog.open;
    save.disabled = true;
    dialog.showModal();
    status('풀이를 다시 그리고 있습니다.');
    header(Notebook.count(book));
    const image = Studio.portrait();
    const captions = [];
    const run = async (n, input) => {
      const r = Puzzles.prepare(n, input);
      r.start();
      while (!r.seek(Infinity, performance.now() + 8)) {
        await frame();
        if (!live()) return null;
      }
      return r;
    };
    await Promise.all([document.fonts.ready, image.decode().catch(() => {})]);
    if (!live()) return;
    header(Notebook.count(book));
    for (const n of Notebook.pages) {
      const { win, low, high } = book.answers[n] ?? {};
      const input = win ?? high ?? low;
      const a = input ?? Puzzles.defaults(n);
      const trial = input ? await run(n, a) : Puzzles.prepare(n, a);
      if (!live()) return;
      const other = low && high ? await run(n, low) : null;
      if (!live()) return;
      captions.push(diagram(n, Notebook.passed(book, n), trial, a, other));
    }
    footer(image, Notebook.count(book) === 10, club);
    canvas.ariaLabel = captions.join('. ') + (club ? '. 사진부 검수 완료' : '');
    // Finish encoding before enabling the button. Download synchronously
    // in the click handler so it retains the user's activation on phones.
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!live()) return;
    if (!blob) return status('그림을 저장할 수 없습니다.');
    status('1080 × 1920 · 공동 답안지');
    save.onclick = () => Studio.saveFile(blob, 'psikpsik-' + Notebook.count(book) + '-answers.png', status);
    save.disabled = false;
  }
  dialog.addEventListener('close', () => { if (!dialog.open) save.onclick = null; });
  return { open };
})();
