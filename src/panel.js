// Ink accents between the classroom and the foreground drawing. Their
// origin follows each camera cut so the face and speech stay unobscured.
const Panel = (() => {
  const say = $('#say'),
    accents = $('#accents'),
    actor = $('#say .actor');
  const rnd = (i) => {
    const n = 2458 * Math.sin(i * 47.237 + 1.851);
    return n - Math.floor(n);
  };
  const pen = (d, w = 2.7) =>
    `<path d="${d}" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" fill="none"/>`;
  const star = `<path d="M0-17Q1-1 11 0Q1 1 0 17Q-1 1-11 0Q-1-1 0-17Z" fill="white" stroke="#171717" stroke-width="1.6"/>`;
  const at = (x, y, art, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})">${art}</g>`;
  function emphasis(mood) {
    switch (mood) {
      case 'shock':
        return pen('M121 131L96 101M110 149L69 132M105 170L81 171', 4.1);
      case 'annoyed':
        return pen('M88 128q-13 24-2 45M77 119q-20 30-5 57');
      case 'smug':
        return at(115, 194, star, 1.35) + at(95, 211, star, 0.63);
      case 'confused':
        return pen('M364 81q14 -18 28 -6t-9 31l-4 11M377 130l-1 2', 4.2);
      case 'happy':
        return at(90, 236, star) + at(66, 218, star, 0.6) + pen('M390 90l15 -20M401 100l22-9', 3.6);
      default:
        return pen('M416 181q13 21 5 39M426 177q12 16 8 32', 2.25);
    }
  }
  function cut(mood, beat) {
    say.dataset.pose = mood;
    say.classList.toggle('answered', beat >= 2);
    say.dataset.cut = beat ? 'near' : 'wide';
    actor.dataset.mood = mood;
    let strokes = '';
    if (mood === 'shock' || mood === 'annoyed') {
      for (let i = 0; i < 129; i++) {
        const a = (360 * (i + 0.91 * rnd(i))) / 129;
        const r = 243 + 104 * rnd(i + 394);
        const w = 0.42 + rnd(i + 62) ** 2 * 3.2;
        strokes += `<path transform="rotate(${a} 237 206)" d="M${237 + r} 206l550 ${-w}v${2 * w}Z"/>`;
      }
    }
    accents.innerHTML = `<g class="rays" fill="#191919">${strokes}</g>` + emphasis(mood);
    // The sprite changes on a cut. Camera motion never interpolates between faces.
    if (!reduced()) {
      for (const layer of [actor, $('.room'), $('.balloon')])
        for (const a of layer.getAnimations()) a.cancel();
      const frames =
        mood === 'shock'
          ? [
              { transform: 'translateY(1.4%) scale(.945)' },
              { transform: 'translateY(-.7%) scale(1.013)', offset: 0.55 },
              { transform: 'none' },
            ]
          : [
              { transform: beat ? 'translate(1%,1%) scale(.967)' : 'translateX(1.6%)' },
              { transform: 'none' },
            ];
      actor.animate(frames, { duration: mood === 'shock' ? 235 : 370, easing: 'cubic-bezier(.16,.7,.25,1)' });
      $('.room').animate([{ transform: 'translateX(-1.2%) scale(1.035)' }, { transform: 'none' }], {
        duration: 500,
        easing: 'ease-out',
      });
      $('.balloon').animate(
        [
          { opacity: 0, transform: 'scale(.96)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 155, easing: 'ease-out' },
      );
    }
  }
  return { cut };
})();
