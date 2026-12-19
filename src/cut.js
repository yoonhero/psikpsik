// A paper and its classroom scene, taken from the current open exam.
// Never run a preset, advance the playhead or publish the student's work.
const Cut = (() => {
  const dialog = $('#cutPreview'), photo = $('#cutPhoto'), save = $('#cutDownload');
  const status = (line) => { $('#cutStatus').textContent = line; };
  const room = new Image();
  let generation = 0;
  function diagram(trial) {
    const svg = $('#diagram').cloneNode(true);
    svg.querySelectorAll('#hover, #ghost, #guides, #effects, #lastPath, [data-handle]').forEach((n) => n.remove());
    const style = document.createElementNS(svg.namespaceURI, 'style');
    style.textContent = `
      svg { --red: #b32c21; color: #161616; }
      text { font: 23px serif; text-anchor: middle; fill: #161616; }
      .kr, #impulse text { font: 18px sans-serif; }
      .ticks { font-size: 19px; }
      .red, .script { fill: var(--red); }
      .script { font-size: 27px; }
      .halo { stroke: white; stroke-width: 7; stroke-linejoin: round; paint-order: stroke; }
    `;
    svg.prepend(style);
    // The editor's timing arrow disappears after impact. Mark its actual
    // origin and direction on the print, even when B was hit in mid-flight.
    if (trial.sim.kickUsed) {
      const { tick, target, jx, jy } = trial.kick;
      const p = Plate.localPoint(trial.at(target, trial.poses[tick]));
      const mark = document.createElementNS(svg.namespaceURI, 'g');
      mark.setAttribute('transform', 'translate(' + p.x + ' ' + p.y + ') rotate(' + Math.atan2(-jy, jx) * 180 / Math.PI + ')');
      mark.innerHTML = '<circle r="6" fill="white" stroke="#b32c21" stroke-width="3"/>' +
        '<path d="M6 -2H47V-8L63 0L47 8V2H6Z" fill="#b32c21"/>';
      svg.querySelector('#board').append(mark);
    }
    svg.setAttribute('width', '1940');
    svg.setAttribute('height', '860');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    const ink = new Image();
    ink.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    return ink;
  }

  function draw(sheet, actor, question, lines, answer, values, verdict, note) {
    const page = document.createElement('canvas');
    page.width = 1080;
    page.height = 1920;
    const c = page.getContext('2d', { alpha: false });
    const black = '#161514', red = '#ae261e', grey = '#57534f';
    const book = 'ExamSerif,serif', hand = 'Writing,cursive', sans = 'ExamSans,sans-serif';
    function words(s, x, y, size, font = sans, width = 940, color = black, align = 'center') {
      c.fillStyle = color;
      c.font = (font === book ? '700 ' : font === hand ? '400 ' : '500 ') + size + 'px ' + font;
      c.textAlign = align;
      c.textBaseline = 'middle';
      c.fillText(s, x, y, width);
    }
    function rule(y, h = 3) {
      c.fillStyle = black;
      c.fillRect(55, y, 970, h);
    }
    function panel(y, h, mood, upper) {
      c.save();
      c.beginPath();
      c.rect(55, y, 970, h);
      c.clip();
      c.drawImage(room, 55, y - 12, 1120, 560);
      const glow = c.createLinearGradient(55, y, 1025, y);
      glow.addColorStop(0, upper ? 'white' : '#ffffff44');
      glow.addColorStop(.46, '#ffffffea');
      glow.addColorStop(1, upper ? '#ffffff55' : 'white');
      c.fillStyle = glow;
      c.fillRect(55, y, 970, h);
      const i = ['normal', 'smug', 'shock', 'annoyed', 'happy', 'confused'].indexOf(mood);
      const side = upper ? 383 : 590;
      const x = upper ? 30 : 477;
      c.globalCompositeOperation = 'multiply';
      c.drawImage(actor, i % 3 * 512 + 8, Math.floor(i / 3) * 512 + 3, 496, 496, x, y + 3, side, side);
      c.restore();
      c.strokeStyle = black;
      c.lineWidth = 5;
      c.strokeRect(55, y, 970, h);
    }
    c.fillStyle = 'white';
    c.fillRect(0, 0, page.width, page.height);
    words('제 4 교시　물리학Ⅰ', 57, 92, 33, book, 460, black, 'left');
    words('시험지를 망쳐라!', 1021, 81, 63, hand, 460, red, 'right');
    rule(135, 4);
    rule(146, 2);
    words(question.no + '. ' + question.title, 60, 215, 54, book, 520, black, 'left');
    words(note, 1020, 215, 34, sans, 436, grey, 'right');
    c.drawImage(sheet, 55, 254, 970, 430);
    rule(702, 2);
    values.forEach(([label, value], i) => {
      words(label, 173 + i * 242, 755, 29, sans, 220, grey);
      words(value, 173 + i * 242, 810, 43, book, 223);
    });
    c.save();
    c.translate(902, 777);
    c.rotate(-.085);
    words(verdict, 0, 0, 60, hand, 228, red);
    c.strokeStyle = red;
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(-115, 37);
    c.quadraticCurveTo(28, 24, 115, 36);
    c.stroke();
    c.restore();
    const [mood, line] = lines.at(-1);
    panel(874, 337, lines[answer ? 1 : 0][0], true);
    words(lines[0][1], 683, answer ? 1000 : 1044, 43, sans, 586);
    if (answer) {
      words(lines[1][1], 683, 1080, 43, sans, 586);
      words('나　“' + answer + '”', 540, 1273, 61, hand, 916, red);
    }
    const top = answer ? 1332 : 1240;
    panel(top, 1836 - top, mood, false);
    c.save();
    c.translate(76, top + 59);
    const balloon = new Path2D('M474 169 Q481 180 536 206 Q488 205 452 195 C389 289 4 284 4 131 C4 -44 473 -47 477 126 Q478 157 474 169Z');
    c.fillStyle = 'white';
    c.fill(balloon);
    c.lineWidth = 3;
    c.strokeStyle = black;
    c.stroke(balloon);
    const parts = line.split(' ');
    const mid = parts.reduce((best, _, i) => {
      const gap = (j) => Math.abs(parts.slice(0, j).join(' ').length - line.length / 2);
      return gap(i) < gap(best) ? i : best;
    }, 0);
    const rows = line.length > 10 && mid ? [parts.slice(0, mid).join(' '), parts.slice(mid).join(' ')] : [line];
    rows.forEach((text, i) => words(text, 243, 128 + (i - (rows.length - 1) / 2) * 58, 42, sans, 395));
    c.restore();
    return page;
  }

  // Both personal keepsakes use a local, revocable PNG. A slow encode
  // from a closed preview must not replace the next card.
  async function preview(title, paint) {
    const key = ++generation;
    save.disabled = photo.hidden = true;
    status('그림을 옮겨 그리는 중…');
    dialog.setAttribute('aria-label', title);
    dialog.showModal();
    try {
      const { page, name, alt, caption } = await paint();
      if (generation !== key) return;
      const blob = await new Promise((resolve) => page.toBlob(resolve, 'image/png'));
      if (generation !== key) return;
      photo.src = URL.createObjectURL(blob);
      photo.alt = alt;
      save.disabled = photo.hidden = false;
      status('1080 × 1920　·　' + caption);
      save.onclick = () => Studio.saveFile(blob, name, status);
    } catch {
      if (generation === key) status('그림을 불러오지 못했어요. 창을 닫고 다시 시도해 주세요.');
    }
  }
  function open(trial, lines, answer) {
    const question = trial.level;
    const values = Array.from($('#comparison').children, (b) => [b.firstChild.data.trim(), b.lastChild.textContent]);
    const verdict = $('#verdict').textContent;
    const note = trial.sim.kickUsed
      ? decimal(trial.kickSeconds) + '초에 ' + trial.kick.target + ' 튕기기'
      : question.measure || (question.n === 2 ? '두 번째 착지점' :
        question.kind === 'time' ? '첫 착지까지 걸린 시간' : '첫 착지점');
    return preview('내 풀이 한 컷', async () => {
      const sheet = diagram(trial), actor = Studio.portrait();
      if (!room.src) room.src = getComputedStyle($('#say .room')).backgroundImage.slice(5, -2);
      // The card uses some characters in a different font than the
      // screen. Load those unicode-range subsets before painting once.
      const text = lines.map(([, words]) => words).join(' ') + ' ' + note + ' ' + question.title;
      await Promise.all([
        document.fonts.ready,
        document.fonts.load('400 60px Writing', '시험지를 망쳐라! ' + verdict + ' ' + (answer || '')),
        document.fonts.load('500 43px ExamSans', text),
        document.fonts.load('700 54px ExamSerif', question.title),
        sheet.decode(), actor.decode(), room.decode(),
      ]);
      return {
        page: draw(sheet, actor, question, lines, answer, values, verdict, note),
        name: 'psikpsik-' + question.no + '-desk.png',
        alt: question.no + '번 ' + question.title + '. ' + values.map(v => v.join(' ')).join(', ') + '. ' +
          lines.slice(0, 2).map(v => v[1]).join(' ') +
          (answer ? ' 나. ' + answer + ' 한정석. ' + lines.at(-1)[1] : ''),
        caption: answer ? '내가 고른 대답까지 담았어요.' : '대답을 고르면 그 말도 함께 남길 수 있어요.',
      };
    });
  }
  function yearbook(marks, lines, answer) {
    if (!room.src) room.src = getComputedStyle($('#say .room')).backgroundImage.slice(5, -2);
    return preview('종례 기념사진', () => makeYearbook(room, Studio.portrait(), marks, lines, answer));
  }
  dialog.onclose = () => {
    if (dialog.open) return;
    generation++;
    if (photo.src) URL.revokeObjectURL(photo.src);
    photo.removeAttribute('src');
    save.onclick = null;
  };
  return { open, yearbook };
})();
