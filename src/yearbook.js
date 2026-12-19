// The saved closing scene keeps the actual circles from the paper. The
// same player can finish with ten shared answers or ten solo victories.
async function makeYearbook(picture, marks, lines, answer) {
  const wins = marks.filter(mark => mark === 'me').length;
  const shared = marks.length - wins;
  const result = '내 승리 ' + wins + '　공동 정답 ' + shared;
  const conversation = answer ? [['나', answer], ['한정석', lines.at(-1)[1]]] :
    lines.map(([, line]) => ['한정석', line]);
  const title = '시험지를 망쳐라!';
  const signature = '짝꿍 한정석';
  const transcript = conversation.map(([who, line]) => who + '　' + line).join('　');
  await Promise.all([
    picture.decode(),
    document.fonts.load('800 60px ExamSans', title + '종례 열 문제 완주! 0123456789 ' + result + transcript),
    document.fonts.load('500 48px ExamSans', transcript),
    document.fonts.load('400 64px Writing', signature),
  ]);
  const page = document.createElement('canvas');
  page.width = 1080;
  page.height = 1920;
  const c = page.getContext('2d', { alpha: false });
  const ink = '#17213e', gold = '#ffdf46', crimson = '#d13220', blue = '#254eb7';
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
  box(0, 0, 1080, 1920, '#fffbee');
  for (let y = 1065; y < 1920; y += 68) box(0, y, 1080, 2, '#cfddec');
  // Crop the landscape scene toward the desk, keeping the pencil
  // drawing, red marble and his smile together in the print.
  const h = 1000, w = h * picture.naturalWidth / picture.naturalHeight;
  c.drawImage(picture, 1080 - w, 0, w, h);
  c.save();
  c.translate(52, 98);
  c.rotate(-.095);
  c.font = '800 87px ExamSans,sans-serif';
  for (const [i, part] of title.split(' ').entries()) {
    const y = 100 * i;
    c.lineWidth = 20;
    c.strokeStyle = 'white';
    c.strokeText(part, 0, y);
    c.lineWidth = 10;
    c.strokeStyle = ink;
    c.strokeText(part, 0, y + 5);
    c.strokeText(part, 0, y);
    c.fillStyle = i ? '#ff5130' : 'white';
    c.fillText(part, 0, y);
  }
  c.restore();
  box(0, 994, 1080, 7, ink);
  c.save();
  c.translate(46, 989);
  c.rotate(-.047);
  box(0, -44, 386, 94, ink);
  box(-6, -50, 384, 90, gold);
  text('열 문제 완주!', 20, -5, 56, ink, 334);
  c.restore();
  text(result, 445, 1098, 43, ink, 575);
  c.textAlign = 'center';
  marks.forEach((mark, i) => {
    const x = 104 + i * 97;
    text(String(i + 1), x, 1230, 44, ink, 60);
    circled(x, 1230, 42, 47, mark === 'me');
  });
  c.textAlign = 'left';
  conversation.forEach(([who, line], i) => {
    const y = 1420 + i * 164;
    const color = who === '나' ? blue : ink;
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
  text(signature, 0, 0, 76, blue, 518, 400, 'Writing');
  c.strokeStyle = blue;
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(-340, 57);
  c.quadraticCurveTo(-205, 33, 3, 45);
  c.stroke();
  c.restore();
  return {
    page, name: 'psikpsik-after-school.png',
    alt: '해 질 무렵 정석이가 둘이 그린 시험지를 건넨다. ' + result + '. ' + transcript,
    caption: answer ? '두 사람의 마지막 대화까지 담았어요.' : '대답을 고르면 마지막 한마디도 담을 수 있어요.',
  };
}
