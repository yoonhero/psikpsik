// The release is a self-contained document. Preserve literal $ sequences in inline code.
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { join } = require('node:path');
const read = (dir, file) => readFileSync(join(__dirname, dir, file), 'utf8');
const src = (file) => read('src', file);
const asset = (file) => read('assets', file);
const image = (name) =>
  'data:image/webp;base64,' + readFileSync(join(__dirname, 'src', name + '.webp')).toString('base64');
const css = ['styles', 'bench', 'student', 'atlas', 'lab', 'assembly', 'sky', 'collapse', 'duel', 'photo-club', 'title', 'play'];
const js = [
  'icons',
  'questions',
  'assembly',
  'rigging',
  'hinges',
  'couplings',
  'gears',
  'tension',
  'motors',
  'mechanics',
  'orbit',
  'collapse',
  'coast',
  'fields',
  'granular',
  'physics',
  'timeline',
  'measures',
  'objects',
  'tools',
  'rigs',
  'machine-examples',
  'examples',
  'flight',
  'camera',
  'figures',
  'machine-ink',
  'lab-drawing',
  'printing',
  'field-ink',
  'diagram',
  'inspector',
  'drive-editor',
  'editor',
  'dialogue',
  'classmate',
  'panel',
  'game',
  'desk',
  'contest',
  'timing',
  'workspace',
  'lab',
  'connections',
  'history-plot',
  'parts',
  'navigator',
  'celestial-art',
  'horizon',
  'debris',
  'singularity',
  'sky',
  'collapse-lab',
  'atlas',
  'puzzles',
  'puzzle-script',
  'evidence',
  'puzzle-ink',
  'second-try',
  'prediction',
  'studio',
  'answer-sheet',
  'yearbook',
  'cut',
  'photo-cases',
  'photo-club',
  'afterword',
  'duel',
];
const fonts = ['myeongjo', 'pen', 'pretendard'].map((name) => asset(name + '.txt')).join('\n');
const planck = require('./planck.cjs');
const scripts = js.map((name) => src(name + '.js')).join('\n');
const revision = createHash('sha256').update(planck).update(scripts).digest('hex').slice(0, 16);
const document = src('index.html')
  .replace('/*FONTS*/', () => asset('fonts.css'))
  .replace('/*CSS*/', () => css.map((name) => src(name + '.css')).join('\n'))
  .replace('/*SCRIPTS*/', () => scripts.replace('/*BUILD_ID*/', revision))
  .replace('/*JEONGSEOK*/', () => image('jeongseok'))
  .replace('/*COVER*/', () => image('cover'))
  .replace('/*FAREWELL*/', () => image('farewell'))
  .replace('/*CLASSROOM*/', () => image('classroom'))
  .replace('</head>', () => '<script>' + planck + '\n</script></head>')
  .replace('</body>', () => '<!-- Font licenses\n' + fonts + '-->\n</body>');
const output = join(__dirname, 'dist');
mkdirSync(output, { recursive: true });
writeFileSync(join(output, 'index.html'), document);
console.log('dist/index.html');
