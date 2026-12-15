// Optional offline renderer. No screen capture, server, upload, or user
// profile. Advance the game's own film by frame number, not wall time.
const fs = require('node:fs');
const { resolve, join } = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { once } = require('node:events');
const { writeLibrary } = require('./reel-index.cjs');
const { photoCards } = require('./photo-cards.cjs');

const campaign = [
  'P2-1-02', 'P2-2-16', 'P2-3-102', 'P2-4-1', 'P2-5-0',
  'P2-6-33', 'P2-7-02', 'P2-8-40', 'P2-9-65', 'P2-A-34',
];
const fps = 30;
const built = join(__dirname, '../dist/index.html');

async function snapshot(page, t, still = false) {
  const bytes = await page.evaluate(([t, still]) => {
    Studio.seek(t, still);
    return document.querySelector('#movie').toDataURL('image/png').split(',')[1];
  }, [t, still]);
  return Buffer.from(bytes, 'base64');
}

async function video(page, output, duration) {
  const frames = Math.ceil(duration * fps - 1e-8);
  const encoder = spawn('ffmpeg', [
    '-v', 'error', '-nostdin', '-n', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png',
    '-threads', '2', '-i', 'pipe:0', '-an', '-filter_threads', '1',
    '-vf', 'scale=in_range=full:out_range=limited:out_color_matrix=bt709:flags=accurate_rnd,format=yuv420p',
    '-c:v', 'libx264', '-crf', '15', '-preset', 'veryfast', '-threads', '2', '-profile:v', 'high',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-g', String(fps * 2), '-movflags', '+faststart', output,
  ], { stdio: ['pipe', 'ignore', 'inherit'] });
  async function* source() {
    for (let i = 0; i < frames; i++) yield await snapshot(page, i / fps);
  }
  try {
    const [[code]] = await Promise.all([
      once(encoder, 'close'),
      pipeline(Readable.from(source(), { highWaterMark: 1 }), encoder.stdin),
    ]);
    if (code !== 0) throw new Error('FFmpeg failed with code ' + code);
  } finally {
    if (encoder.exitCode === null) encoder.kill();
  }
  const metadata = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-show_streams', '-of', 'json', output,
  ], { encoding: 'utf8' }));
  const v = metadata.streams[0];
  if (metadata.streams.length !== 1 || v.codec_name !== 'h264' || v.pix_fmt !== 'yuv420p' ||
    v.avg_frame_rate !== fps + '/1' || +v.nb_frames !== frames || v.width !== 1080 || v.height !== 1920)
    throw new Error('Unexpected video format or frame count in ' + output);
  return +(frames / fps).toFixed(2);
}

// Run inside the built game so the question, its foil, physics, grading
// precision and imagery are identical to the player's version.
async function openFilm(code) {
  const { n, input, version } = Prediction.decode(code);
  const record = Puzzles.replay(n, input);
  const question = Prediction.create(record, input, version);
  const result = Puzzles.evaluate(record);
  let other;
  if (n === 6 && result.pass) {
    const alt = result.route === 'low' ? { bounce: 1, grip: 0.15 } : { bounce: 0.5, grip: 0 };
    const second = Puzzles.replay(n, alt);
    if (!Puzzles.evaluate(second).pass || Puzzles.evaluate(second).route === result.route)
      throw new Error('Missing second trajectory');
    other = { record: second, input: alt };
  }
  Studio.open(record, input, other, false, version);
  await Studio.portrait().decode();
  const { title, facts, hook } = Margin.problems[n];
  // A host can use the same bonus question a correct prediction unlocks.
  // Keep its solution in the closed section of the offline guide only.
  const alt = version === 2 && SecondTry.task(question, question.correct);
  const follow = alt && {
    target: alt.value + ' ' + question.unit, clue: alt.clue, setup: Prediction.setup(n, alt.input),
    code: Prediction.encode(n, alt.input),
  };
  return {
    ...question, title, facts, hook, follow, subject: record.level.title,
    answer: Prediction.numbers[question.correct] + ' ' + question.choices[question.correct] + ' ' + question.unit,
    comparison: !document.querySelector('#moviePair').hidden,
  };
}

async function render(page, code, dir, stills) {
  const row = await page.evaluate(openFilm, code);
  const id = row.id = row.code;
  const folder = join(dir, 'media', id);
  fs.mkdirSync(folder, { recursive: true });
  const name = (suffix) => join(folder, id + '-' + suffix);
  const length = () => page.locator('#movieSeek').evaluate((el) => +el.max);
  if (!stills && row.comparison) {
    row.compare = await video(page, name('compare.mp4'), await length());
    console.log(id, 'compare', row.compare, 's');
  }
  await page.locator('#movieQuiz').click();
  const duration = await length();
  fs.writeFileSync(name('question.png'), await snapshot(page, 0, true));
  fs.writeFileSync(name('answer.png'), await snapshot(page, duration, true));
  if (!stills) row.quiz = await video(page, name('quiz.mp4'), duration);
  console.log(id, stills ? 'PNG' : 'quiz ' + row.quiz + ' s', row.answer);
  await page.locator('#studio form button').click();
  return row;
}

async function main(args) {
  const stills = args.includes('--stills');
  const [target, ...requests] = args.filter((a) => a !== '--stills');
  if (!target || !requests.length || target.startsWith('--')) {
    console.log('node tools/render-reels.cjs OUT [--stills] (--campaign | P2-6-33 [P2-9-65 ...])');
    if (target !== '--help') process.exitCode = 1;
    return;
  }
  const codes = [...new Set(requests.flatMap((arg) => arg === '--campaign' ? campaign : [arg.toUpperCase()]))];
  const dir = resolve(target);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length)
    throw new Error('출력 폴더가 비어 있지 않습니다. 새 폴더를 지정하세요.');
  if (!stills) for (const command of ['ffmpeg', 'ffprobe'])
    execFileSync(command, ['-version'], { stdio: 'ignore' });
  const html = fs.readFileSync(built);
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN });
  try {
    const errors = [];
    async function game(width, height, deviceScaleFactor) {
      const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width, height }, deviceScaleFactor });
      page.on('pageerror', (err) => errors.push(err));
      const url = 'https://exam.invalid/';
      await page.route('**/*', (route) => route.request().url() === url ?
        route.fulfill({ contentType: 'text/html; charset=UTF-8', body: html }) : route.abort());
      await page.goto(url);
      await page.evaluate(async () => {
        await Promise.all(Array.from(document.fonts, (f) => f.load()));
        await document.fonts.ready;
      });
      return page;
    }
    const page = await game(1100, 840, 1);
    const invalid = await page.evaluate((codes) => codes.filter((code) => !Prediction.decode(code)), codes);
    if (invalid.length) throw new Error('잘못된 문제 코드 ' + invalid.join(', '));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(join(dir, 'game.html'), html);
    let photos = [];
    if (requests.includes('--campaign')) {
      const desk = await game(540, 960, 2);
      photos = await photoCards(desk, dir);
      await desk.close();
      if (errors.length) throw errors[0];
      console.log('사진부', photos.length, '문항');
    }
    const rows = [];
    for (const code of codes) {
      rows.push(await render(page, code, dir, stills));
      if (errors.length) throw errors[0];
      writeLibrary(dir, rows, photos);
    }
    console.log(join(dir, 'index.html'));
  } finally {
    await browser.close();
  }
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
