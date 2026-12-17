const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

const css = `
*{box-sizing:border-box}
body{word-break:keep-all;margin:auto;max-width:1160px;padding:clamp(18px,4vw,50px);font:16px/1.6 Pretendard,system-ui,sans-serif;color:#191714;background:white}
header{display:flex;justify-content:space-between;align-items:baseline;gap:12px;border-bottom:4px double;padding-bottom:13px}
header b{font:700 clamp(16px,3vw,25px) serif}
a{color:inherit;text-decoration-thickness:1px;text-underline-offset:4px}
a:hover,summary:hover{color:#ae271f}
h1{font-size:clamp(30px,6vw,63px);letter-spacing:-.06em;line-height:1.2;margin:34px 0 10px}
h1 i{color:#ad2920;font-size:.45em;display:inline-block;transform:rotate(-6deg);margin-left:.5em;text-decoration:underline}
.intro{max-width:800px;margin:16px 0 22px;font-size:17px}
.tools{display:flex;flex-wrap:wrap;gap:8px}
.tools a{display:inline-block;padding:10px 18px;border:1px solid;font-weight:600;text-decoration:none}
.tools a:first-child{background:#171510;color:white}
.tools a:hover{color:#ad2920;background:white}
main,.photos{display:grid;grid-template-columns:1fr 1fr;column-gap:34px;border-top:2px solid;margin-top:35px}
.photos{margin-top:10px}
h2.bonus{margin-top:35px;font-size:28px}
article{display:grid;grid-template-columns:31% 1fr;padding:32px 0;gap:22px;border-bottom:1px solid #c3beb9;align-items:start}
img{width:100%;height:auto;display:block;border:1px solid #aaa;box-shadow:3px 3px 0 #ddd}
.no,footer,.conditions{color:#645d57;font-size:14px}
.no{font-weight:700;color:#a92a20}
h2{font-size:22px;line-height:1.36;letter-spacing:-.035em;margin:7px 0}
p{margin:8px 0}
.videos{margin:13px 0}
.videos a{display:flex;justify-content:space-between;align-items:center;gap:12px;color:#595451;padding:7px 0;text-decoration:none;font-size:14px;border-bottom:1px dashed #aaa}
.videos span{font-size:16px;font-weight:700;color:#191714}
.videos a:hover span{color:#ae271f}
nav{display:flex;flex-wrap:wrap;gap:10px 14px;font-size:14px}
details{margin-top:14px}
summary{cursor:pointer;font-size:15px}
details b{color:#a92720}
.follow{margin-top:13px;border-left:2px solid #a92720;padding-left:13px}
body>footer{margin:25px 0}
#lab{margin-top:32px;border-block:2px solid;grid-template-columns:145px minmax(0,1fr);gap:28px}
#lab+main{margin-top:0;border-top:0}
#lab .launch{color:#a92720;font-weight:700}
#lab .videos{max-width:450px}
#lab summary{margin-bottom:8px}
#lab nav a{display:inline-flex;align-items:center;min-height:32px}
@media(max-width:640px){#lab{grid-template-columns:minmax(0,1fr);gap:0}#lab>a{display:none}}
@media(max-width:960px){main,.photos{grid-template-columns:1fr}article{grid-template-columns:min(31%,185px) 1fr}}
@media(max-width:480px){article{gap:14px;padding-block:23px}h2{font-size:19px}.tools a{font-size:14px;padding:9px 11px}nav{gap:5px 12px}header{font-size:13px}.videos span{font-size:15px}}
`;

function episode(q, i) {
  const path = 'media/' + q.id + '/' + q.id + '-';
  const clip = (mode, title) => q[mode] ?
    `<a href="${path + mode}.mp4"><span>▶　${title}</span>${q[mode]}초</a>` : '';
  const turn = q.follow;
  const follow = turn ? `<div class="follow"><b>꼬리 문제</b>　${turn.target}도 가능할까?
    <p>${turn.clue}</p><p class="conditions">풀이 예시　${turn.setup}</p>
    <a href="game.html#11=${turn.code}">바꾼 문제 열기 · ${turn.code}</a></div>` : '';
  return `<article>
  <a href="${path}question.png"><img alt="${q.title} 문제 그림" loading="lazy" width="1080" height="1920" src="${path}question.png"></a>
  <section>
    <span class="no">${String(i + 1).padStart(2, '0')}　${q.subject}　·　${q.code}</span>
    <h2>${q.ask}</h2>
    <p class="conditions">${q.setup}</p>
    <div class="videos">${clip('quiz', '5지선다')}${clip('compare', '반전 비교')}</div>
    <nav><a href="${path}question.png">문제 PNG</a><a href="${path}answer.png">정답 PNG</a>
    <a href="game.html#11=${q.code}">직접 풀기 ↗</a></nav>
    <details><summary>정답과 해설</summary><p><b>${q.answer}</b>　${q.insight}</p>
    <p class="conditions">${q.facts}</p>${follow}</details>
  </section>
</article>`;
}

function photoCard(q) {
  const prefix = 'photos/photo-' + q.id + '-';
  return `<article>
  <a href="${prefix}question.png"><img alt="${q.title}" loading="lazy" width="1080" height="1920" src="${prefix}question.png"></a>
  <section><span class="no">사진부 ${q.id}</span><h2>${q.title}</h2><p>${q.goal}</p>
    <nav><a href="${prefix}question.png">문제 PNG</a><a href="${prefix}answer.png">정답 PNG</a></nav>
    <details><summary>정답과 해설</summary><p><b>${q.answer}</b>　${q.line}</p></details>
  </section>
</article>`;
}

function machineCard({ examples, count, seconds }) {
  const cover = 'lab/scene-1.png';
  const links = examples.map(({ slug, name }) =>
    `<a class="${slug === 'coupled' ? 'launch' : ''}" href="game.html#lab=${slug}">${name} ↗</a>`);
  const images = Array.from({ length: count }, (_, i) =>
    `<a href="lab/scene-${i + 1}.png">장면 ${i + 1}</a>`);
  return `<article id="lab">
    <a href="${cover}"><img width="1080" height="1920" src="${cover}" alt="모터와 추 AC가 표시된 실험 도판"></a>
    <section><span class="no">자유 실험　·　연결 실험실</span>
      <h2>모터를 켠 실험과 끈 실험, 3초 뒤 추 AC의 두 위치는 얼마나 떨어질까?</h2>
      <p>아래에서 장치를 열어 보세요. 용수철을 빼거나 모터의 방향을 바꾸고 다시 돌릴 수 있습니다.</p>
      ${seconds ? `<div class="videos"><a href="lab/machines.mp4"><span>▶　모터와 추</span>${seconds}초</a></div>` : ''}
      <nav aria-label="실험 도판 열기">${links.reverse().join('')}</nav>
      <details><summary>장면별 PNG와 실험 결과</summary>
        <nav>${images.join('')}${seconds ? '<a href="lab/positions.csv">좌표 CSV</a>' : ''}</nav>
        <p>장치 사이 용수철 여섯 개를 빼면 두 위치가 겹칩니다. 다시 이으면 <b>약 2.51 m</b> 차이가 납니다.</p>
      </details>
    </section>
  </article>`;
}

function writeLibrary(dir, rows, photos = [], lab) {
  const films = rows.some((q) => q.quiz);
  const intro = films ? '5지선다 영상에는 보기와 풀이가 차례로 나옵니다. 반전 비교에서는 조건을 달리한 두 실험을 이어서 봅니다.' :
    '문제와 정답을 따로 저장해 두었습니다. 먼저 문제 그림을 보고 답을 예상해 보세요.';
  const html = `<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>시험지를 망쳐라! · 물리학 자료실</title>
<style>${css}</style></head>
<body><header><b>제 4 교시　과학탐구 영역 (물리학Ⅰ)</b><span>물리학 자료실</span></header>
<h1>시험지를 망쳐라! <i>${rows.length}문항</i></h1>
<p class="intro">${intro} 직접 풀기를 열고 ‘이 배치로 자유 실험’을 누르면 영상 속 장치를 바꿔 볼 수 있어요. 표지의 시험 시작에서는 답도 직접 쓸 수 있습니다.</p>
<div class="tools"><a href="game.html">게임 시작 →</a><a href="episodes.csv">문제 목록 CSV</a>
${photos.length ? '<a href="#club">사진부 3문항 ↓</a>' : ''}</div>
${lab ? machineCard(lab) : ''}
<main>${rows.map(episode).join('\n')}</main>
${photos.length ? '<h2 class="bonus" id="club">방과 후 사진부</h2><p>표지의 별책 부록에서 바로 열 수 있어요. 사진을 보고 순서, 시간, 운동량을 추리해 보세요.</p><div class="photos">' +
    photos.map(photoCard).join('\n') + '</div>' : ''}
<footer>${films ? 'MP4 · 무음 · H.264 · 30 fps　/　' : ''}PNG · 1080 × 1920<br>
모의고사 정답은 실험값을 소수 둘째 자리까지 반올림한 값입니다. 모의고사의 중력 가속도는 10 m/s²이며 자석은 실험실 모형을 사용합니다.</footer>
</body></html>`;
  const fields = ['번호', '제목', '문제', '조건', '설정', '보기', '정답', '해설', '문제 코드', '비교 시간(초)', '문제 시간(초)',
    '꼬리 문제 목표', '꼬리 문제 힌트', '풀이 예시', '바꾼 문제 코드', '영상 첫 질문'];
  const values = rows.map((q, i) => [i + 1, q.title, q.ask, q.facts, q.setup, q.choices.join(' / '),
    q.answer, q.insight, q.code, q.compare ?? '', q.quiz ?? '',
    q.follow?.target ?? '', q.follow?.clue ?? '', q.follow?.setup ?? '', q.follow?.code ?? '', q.hook]);
  const csv = [fields, ...values].map((row) =>
    row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(',')).join('\r\n');
  writeFileSync(join(dir, 'episodes.csv'), '\ufeff' + csv + '\r\n');
  writeFileSync(join(dir, 'index.html'), html);
}

module.exports = { writeLibrary };
