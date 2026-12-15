// Print the same solver-backed photographs as the after-school scene.
// Keep the blank and the solution at identical coordinates for a clean cut.
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');

const printCSS = `
#photoDesk {padding:0;display:block;background:white}
#photoDesk .folio {
  display:grid;width:540px;height:960px;margin:0;padding:59px 47px 86px 35px;
  grid-template-rows:50px 185px 341px 64px 103px 72px;
}
#photoDesk .paperTop {width:100%;border-width:5px;align-items:center}
#photoDesk .paperTop>* {font:700 18px var(--serif)}
#photoDesk .paperTop strong {font-size:25px}
#photoDesk .paperTop em {font-size:23px}
#photoDesk .questionHead {display:contents}
#photoDesk .challenge {grid-row:2;display:flex;flex-direction:column;justify-content:center}
#photoDesk .challenge h2 {font:800 32px/1.35 var(--sans);margin:0}
#photoDesk #photoGoal {font:700 22px/1.44 var(--serif);margin:9px 0 0}
#photoDesk #photoFacts {font:500 16px/1.45 var(--sans);color:#504d49;margin:7px 0 0}
#photoDesk[data-case='3'] #photoGoal {font-size:21px}
#photoDesk[data-case='3'] #photoFacts {font-size:15px}
#photoDesk #prints {grid-row:3;align-self:center;margin:0 auto;gap:11px;width:100%}
#photoDesk[data-case='2'] #prints {width:385px}
#photoDesk #prints small {font-size:14px}
#photoDesk #prints i {font-size:31px}
#photoDesk #prints b {font-size:19px}
#photoDesk #photoPanel {grid-row:4;justify-content:center;padding:0;align-self:stretch;margin:0}
#photoDesk #photoPanel button {display:none}
#photoDesk #photoNote {width:100%;text-align:center;font:700 22px/1.4 var(--serif)}
#photoDesk .marginComic {grid-row:5;display:grid;grid-template-columns:94px 1fr;align-items:center;gap:16px;margin:0}
#photoDesk .marginComic b {display:none}
#photoDesk #photoLine {font:500 20px/1.42 var(--sans)}
#photoDesk footer {
  grid-row:6;align-self:end;justify-self:center;transform:rotate(-5deg);
  color:var(--red);font:400 36px/1.3 var(--pen);border-bottom:2px solid;
}
`;

// Runs in the local game. Find a solution using the game's grading rule,
// with no second set of hard-coded times, positions or answer indices.
function develop({ id, reveal }) {
  const item = PhotoCases.pages.find((q) => q.id === id);
  const records = PhotoCases.negatives(id);
  for (const r of records) { r.start(); r.seek(Infinity); }
  const shots = PhotoCases.develop(id, records);
  function find(picks) {
    if (picks.length === item.need) {
      const result = PhotoCases.judge(item, shots, picks);
      if (result.pass) return { picks, line: result.line };
      return null;
    }
    for (const i of shots.keys()) {
      if (picks.includes(i)) continue;
      const match = find([...picks, i]);
      if (match) return match;
    }
  }
  const { picks, line } = find([]);
  const answer = id === 2 ? picks.map((i) => Margin.fmt(shots[i].t) + '초').join(' · ') :
    picks.map((i) => PhotoPrints.names[i]).join(' → ');
  const prompt = ['먼저 찍은 사진부터 기호를 적어 보세요.', '높이가 같은 두 순간은 몇 초일까요?', '충격이 빠진 한 장은 무엇일까요?'];
  const root = $('#photoDesk'), grid = $('#prints');
  root.dataset.case = id;
  root.dataset.solved = String(reveal);
  $('#photoDesk .paperTop em').textContent = String(id).padStart(2, '0');
  $('#photoTitle').textContent = item.title;
  $('#photoGoal').textContent = item.goal;
  $('#photoFacts').textContent = item.facts;
  $('#photoDesk .actor').dataset.mood = reveal ? 'happy' : 'normal';
  $('#photoLine').textContent = reveal ? line : item.line;
  PhotoPrints.print(grid, item, records[0], shots);
  PhotoPrints.select(grid, item, shots, reveal ? picks : [], reveal);
  $('#photoNote').textContent = reveal ? '정답　' + answer : prompt[id - 1];
  const boxes = ['.paperTop', '.challenge', '#prints', '#photoPanel', '.marginComic', 'footer']
    .map((q) => root.querySelector(q).getBoundingClientRect());
  if (boxes.some((b, i) => i && boxes[i - 1].bottom > b.top + 0.5) ||
    root.scrollWidth > innerWidth || root.scrollHeight > innerHeight) throw new Error('Photo overflow ' + id);
  return { id, title: item.title, goal: item.goal, facts: item.facts, answer, line };
}

async function photoCards(page, dir) {
  await page.addStyleTag({ content: printCSS });
  const ids = await page.evaluate(async () => {
    screen('photoDesk');
    $('#photoDesk .paperTop').innerHTML = '<b>방과 후 사진부</b><strong>물리학 Ⅰ</strong><em></em>';
    const footer = document.createElement('footer');
    footer.textContent = '시험지를 망쳐라!';
    $('#photoDesk .folio').append(footer);
    const image = new Image();
    image.src = getComputedStyle($('#photoDesk .actor')).backgroundImage.slice(5, -2);
    await image.decode();
    return PhotoCases.pages.map((item) => item.id);
  });
  const output = join(dir, 'photos');
  mkdirSync(output, { recursive: true });
  const pages = [];
  for (const id of ids) {
    for (const reveal of [false, true]) {
      const data = await page.evaluate(develop, { id, reveal });
      const name = 'photo-' + id + (reveal ? '-answer' : '-question') + '.png';
      await page.screenshot({ path: join(output, name), animations: 'disabled' });
      if (reveal) pages.push(data);
    }
  }
  return pages;
}
module.exports = { photoCards };
