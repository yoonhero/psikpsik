const fs = require('node:fs'),
  path = require('node:path');
const planck = {};
Function('module', 'exports', require('../planck.cjs'))({ exports: planck }, planck);
const code = [
  'questions',
  'dialogue',
  'classmate',
  'assembly',
  'rigging',
  'hinges',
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
  'puzzles',
  'puzzle-script',
  'evidence',
  'photo-cases',
  'second-try',
  'prediction',
  'objects',
  'printing',
  'rigs',
  'examples',
]
  .map((name) => fs.readFileSync(path.join(__dirname, '..', 'src/' + name + '.js'), 'utf8'))
  .join('\n');
const {
  Classmate,
  SecondTry,
  PhotoCases,
  Evidence,
  Puzzles,
  Notebook,
  Margin,
  Prediction,
  practiceExamples,
  Experiment,
  Physics,
  questions,
  Mechanics,
  Assembly,
  Rigging,
  Hinges,
  Measures,
  Orbit,
  Collapse,
  Motors,
  Objects,
  Printing,
  Air,
  Occlusion,
  Magnet,
  Routes,
} = Function(
  'planck',
  code +
    '\nreturn {Classmate,practiceExamples,Experiment,Physics,questions,Mechanics,Assembly,Rigging,Hinges,Measures,Orbit,Collapse,Motors,Objects,Printing,Air,Occlusion,Magnet,Routes,Puzzles,Notebook,Margin,Prediction,Evidence,PhotoCases,SecondTry}',
)(planck);
const q = { m: 1, v: 8, h: 5, n: 1, span: 14, kind: 'range', unit: 'm', answers: [4, 6, 8, 10, 12] };
const spring = { id: 1, x: 7, y: -0.43, angle: 90, length: 2, k: 240 };
const ramp = { id: 2, x1: 11.75, y1: 2.2, x2: 12.75, y2: 6.6, e: 0.8 };
function edit(r, fn) {
  r.remember(r.snapshot());
  fn(r.world);
  r.change();
}
module.exports = {
  Classmate,
  SecondTry,
  PhotoCases,
  Evidence,
  Puzzles,
  Notebook,
  Margin,
  Prediction,
  practiceExamples,
  Experiment,
  Physics,
  questions,
  Mechanics,
  Assembly,
  Rigging,
  Hinges,
  Measures,
  Orbit,
  Collapse,
  Motors,
  Objects,
  Printing,
  Air,
  Occlusion,
  Magnet,
  Routes,
  q,
  spring,
  ramp,
  edit,
};
