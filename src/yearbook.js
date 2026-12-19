// The saved closing scene keeps the actual circles from the paper. The
// same player can finish with ten shared answers or ten solo victories.
async function makeYearbook(room, actor, marks, lines, answer) {
  const wins = marks.filter(mark => mark === 'me').length;
  const shared = marks.length - wins;
  const result = '내 승리 ' + wins + '　공동 정답 ' + shared;
  const conversation = answer ? [['나', answer], ['한정석', lines.at(-1)[1]]] :
    lines.map(([, line]) => ['한정석', line]);
  const title = '시험지를 망쳐라!';
  const signature = '짝꿍 한정석';
  const transcript = conversation.map(([who, line]) => who + '　' + line).join('　');
  await Promise.all([
    room.decode(), actor.decode(),
    document.fonts.load('800 60px ExamSans', title + '종례 열 문제 완주! 0123456789 ' + result + transcript),
    document.fonts.load('500 48px ExamSans', transcript),
    document.fonts.load('400 64px Writing', title + signature + '열 문제 완주!'),
  ]);
  const page = document.createElement('canvas');
  page.width = 1080;
  page.height = 1920;
  const c = page.getContext('2d', { alpha: false });
  const ink = '#161514', crimson = '#ae261e';
  c.textBaseline = 'middle';
  c.lineCap = c.lineJoin = 'round';

  function text(s, x, y, size, color, max, weight = 800, face = 'ExamSans') {
    c.fillStyle = color;
    c.font = weight + ' ' + size + 'px ' + face + ',sans-serif';
    c.fillText(s, x, y, max);
  }
  function box(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function circled(x, y, width, height, twice) {
    c.strokeStyle = crimson;
    c.lineWidth = 6;
    c.beginPath();
    c.ellipse(x, y, width, height, -.23, -.4, Math.PI * 1.99);
    c.stroke();
    if (!twice) return;
    c.beginPath();
    c.ellipse(x + 1, y - 1, width - 7, height - 6, -.45, .1, Math.PI * 2.13);
    c.stroke();
  }
  box(0, 0, 1080, 1920, '#fff');
  text('제 4 교시', 56, 85, 32, ink, 196);
  c.textAlign = 'center';
  text('물리학Ⅰ　채점표', 540, 79, 54, ink, 540);
  c.textAlign = 'right';
  text('종례', 1024, 85, 33, ink, 140);
  box(54, 137, 972, 4, ink);
  box(54, 146, 972, 2, ink);
  c.save();
  c.beginPath();
  c.rect(54, 200, 972, 786);
  c.clip();
  c.drawImage(room, -342, 200, 1572, 786);
  const pale = c.createLinearGradient(54, 200, 952, 550);
  pale.addColorStop(0, '#ffffff1f');
  pale.addColorStop(.62, '#ffffffaa');
  pale.addColorStop(1, '#fff');
  c.fillStyle = pale;
  c.fillRect(54, 200, 972, 786);
  c.globalCompositeOperation = 'multiply';
  const mood = ['normal', 'smug', 'shock', 'annoyed', 'happy', 'confused'].indexOf(lines.at(-1)[0]);
  c.drawImage(actor, mood % 3 * 512 + 8, Math.floor(mood / 3) * 512 + 4, 496, 496, 246, 233, 806, 806);
  c.restore();
  c.strokeStyle = ink;
  c.lineWidth = 4;
  c.strokeRect(54, 200, 972, 786);
  c.save();
  c.translate(100, 385);
  c.rotate(-.19);
  c.textAlign = 'left';
  text(title, 0, 0, 73, crimson, 501, 400, 'Writing');
  c.restore();
  c.textAlign = 'left';
  text('열 문제 완주!', 55, 1098, 57, crimson, 348, 400, 'Writing');
  c.textAlign = 'right';
  text(result, 1024, 1098, 41, ink, 547);
  c.textAlign = 'center';
  marks.forEach((mark, i) => {
    const x = 104 + i * 97;
    text(String(i + 1), x, 1230, 44, ink, 60);
    circled(x, 1230, 42, 47, mark === 'me');
  });
  c.textAlign = 'left';
  conversation.forEach(([who, line], i) => {
    const y = 1420 + i * 164;
    const color = who === '나' ? crimson : ink;
    box(54, y - 39, 168, 78, color);
    c.textAlign = 'center';
    text(who, 138, y, 37, 'white', 144);
    c.textAlign = 'left';
    text(line, 252, y, 46, ink, 767, 500);
  });
  c.save();
  c.translate(1024, 1784);
  c.rotate(-.09);
  c.textAlign = 'right';
  text(signature, 0, 0, 76, crimson, 518, 400, 'Writing');
  c.strokeStyle = crimson;
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(-340, 57);
  c.quadraticCurveTo(-205, 33, 3, 45);
  c.stroke();
  c.restore();
  return {
    page, name: 'psikpsik-after-school.png',
    alt: '한정석과 함께 쓴 물리학 채점표. ' + result + '. ' + transcript,
    caption: answer ? '두 사람의 마지막 대화까지 담았어요.' : '대답을 고르면 마지막 한마디도 담을 수 있어요.',
  };
}
