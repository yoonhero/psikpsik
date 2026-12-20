const $ = (selector) => document.querySelector(selector);
const iconPaths = {
  lab: 'M8 3h8M10 3v6L3.5 19Q3 21 5 21h14q2 0 1.5-2L14 9V3M7 14q2-1 5 0t5 0M10 17h.1M14 18h.1',
  pages: 'M12 6Q8 3 2 4v15q5-1 10 2 5-3 10-2V4q-6-1-10 2v15M5 9l4 1m6 0 4-1M5 13l4 1m6 0 4-1',
  envelope: 'M2 5h20v14H2ZM3 6l9 7 9-7M3 18l6-7m6 0 6 7',
  chat: 'M5 4q7-2 14 0 5 3 2 11-2 3-9 3l-6 3v-4q-6-1-4-9 .5-3 3-4ZM7 10h.01M12 10h.01M17 10h.01',
  toolbox: 'M2 8h20v12H2ZM8 8V5h8v3M2 13h7m6 0h7M10 12h4v3h-4Z',
  graph: 'M3 3v17h18M5 15l5-7 4 4 6-9',
  list: 'M3 4h3v3H3zm0 6h3v3H3zm0 6h3v3H3zM10 5.5h11M10 11.5h11M10 17.5h11',
  camera: 'M3 7H7L9 4H15L17 7H21V20H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  undo: 'M9 4 3 10l6 6M3 10h10q8 0 8 8v1',
  redo: 'M15 4 21 10l-6 6M21 10H11Q3 10 3 18v1',
  edit: 'M4 16 17 3l4 4L8 20l-5 1ZM14 6l4 4m-14 6 4 4',
  locate:'M5 19V3M3 17h18M12 10h7m-3.5-3.5v7M11 17v-2M5 11h2M5 5h2m10 12v-2',
  grid: 'M3 3h18v18H3ZM9 3v18m6-18v18M3 9h18M3 15h18',
  expand: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  shrink: 'M9 3v6H3m12-6v6h6m-6 12v-6h6M9 21v-6H3',
  fit: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 1v6m0 10v6M1 12h6m10 0h6',
  more: 'M4 12h.01M12 12h.01M20 12h.01',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  folder: 'M3 20V4h7l2 3h9v13ZM3 10h18',
  trace: 'M2 16l1-2m2-3 2-2m3-2h3m3 2 2 2m1.5 3 1 2M1 20h22',
  close: 'M5 5l14 14M19 5 5 19',
  back: 'M15 5 8 12l7 7',
  home: 'M3 10 12 3 21 10M5 9v12h5v-7h4v7h5V9',
  map: 'M2 4H8V10H2ZM16 4H22V10H16ZM9 15H15V21H9ZM5 10l7 5 7-5',
  speaker: 'M3 9v6h4l6 5V4L7 9ZM16 8q4 4 0 8m3-11q7 7 0 14',
  mute: 'M3 9v6h4l6 5V4L7 9ZM17 9l5 6M22 9l-5 6',
  mirror: 'M12 3v3m0 4v4m0 4v3M2 19l6-14v14ZM22 19 16 5v14Z',
  copy: 'M8 8h13v13H8ZM5 16H3V3h13v2',
  controls:
    'M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11M12 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM10 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  trash: 'M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6M10 10v7m4-7v7',
  clear: 'M10 20 3 13 14 2l8 8-10 10ZM8 8l8 8M12 20h10',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9.3 9a2.7 2.7 0 1 1 4.2 2.3Q12 12 12 14m0 2.5v.1',
  play: 'M6 3l14 9-14 9Z',
  pause: 'M6 4h3v16H6Zm9 0h3v16h-3Z',
  prev: 'M3 4h2v16H3Zm16 0L7 12l12 8Z',
  next: 'M21 4h-2v16h2ZM5 4l12 8L5 20Z',
  replay: 'M4 10a8.5 8.5 0 1 1 .8 7M3 4v7h7',
  go: 'M3 12h17m-7-7 7 7-7 7',
  draw: 'M4 18 12 5l8 11M3 18h2M11 5h2M19 16h2',
  tick: 'm3 12 6 6L21 5',
};
function icon(el, name, title) {
  if (el.dataset.icon !== name || !el.firstElementChild) {
    const fill = ['play', 'pause', 'next', 'prev'].includes(name);
    el.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${iconPaths[name]}" stroke-width="${name === 'more' ? 3.3 : fill ? 1 : 1.7}" fill="${fill ? 'currentColor' : 'none'}"/></svg>`;
    el.dataset.icon = name;
  }
  if (title && el.title !== title) {
    el.title = title;
    el.setAttribute('aria-label', title.split(' (')[0]);
  }
}
for (const el of document.querySelectorAll('[data-icon]')) icon(el, el.dataset.icon);
