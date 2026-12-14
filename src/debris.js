// Turn the *current* worksheet into movable pieces. Only vector apparatus,
// text and printed ink are collected. No network requests or screen capture.
const Debris = (() => {
  const box = (e) => e.getBoundingClientRect();
  const inside = (v, min, max) => Math.min(max, Math.max(min, v));
  const point = (p) => {
    const a = Plate.paperPoint(p);
    return new DOMPoint(a.x, a.y).matrixTransform($('#board').getScreenCTM());
  };
  const svg = (el) => new XMLSerializer().serializeToString(el);
  const link = (el) => {
    const m = el.getScreenCTM(),
      copy = el.cloneNode(true);
    copy.removeAttribute('transform');
    copy.removeAttribute('opacity');
    copy.removeAttribute('style');
    copy.querySelectorAll('[data-wind],[data-handle],title').forEach((a) => a.remove());
    return `<g transform="matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})">${svg(copy)}</g>`;
  };
  // One SVG atlas holds the fixed scenery and a separate crop for every
  // device, mass and tool icon. This is rasterised only once per shot.
  async function collect(W, H, origin) {
    const plate = $('#diagram'),
      bounds = box(plate);
    const sheet = plate.cloneNode(true);
    sheet.setAttribute('width', bounds.width);
    sheet.setAttribute('height', bounds.height);
    sheet.setAttribute('x', bounds.x);
    sheet.setAttribute('y', bounds.y);
    sheet.removeAttribute('style');
    sheet
      .querySelectorAll('#devices,#marble,[data-ball],#ghost,#guides,#hover,#impulse,#shadow')
      .forEach((n) => n.remove());
    for (const el of plate.querySelectorAll('[data-wind]')) {
      const parent = el.closest('[data-rig]');
      const air = parent.cloneNode(true);
      const trails = air.querySelector('[data-wind]');
      const group = trails.parentNode;
      const rig = group.parentNode;
      rig.replaceChildren(group);
      sheet.querySelector('#board').append(air);
    }
    for (const el of sheet.querySelectorAll('text')) {
      if (el.tagName !== 'text') continue;
      el.setAttribute('text-anchor', 'middle');
      if (!el.hasAttribute('font-size'))
        el.setAttribute('font-size', el.classList.contains('ticks') ? 19 : 23);
      if (el.classList.contains('halo'))
        el.setAttribute('style', 'paint-order:stroke;stroke:white;stroke-width:5px;stroke-linejoin:round;');
    }
    const pieces = [];
    let x = 0,
      y = H + 2,
      row = 0;
    function sprite(x0, y0, x1, y1, kind, content) {
      const left = inside(Math.floor(x0), 0, W),
        top = inside(Math.floor(y0), 0, H);
      const w = inside(Math.ceil(x1), 0, W) - left,
        h = inside(Math.ceil(y1), 0, H) - top;
      if (w < 1 || h < 1) return;
      if (x + w > W) {
        x = 0;
        y += row + 2;
        row = 0;
      }
      const part = { x: left + w * 0.5, y: top + h * 0.5, w, h, sx: x, sy: y, kind, content };
      x += w + 2;
      row = Math.max(row, h);
      pieces.push(part);
    }
    for (const el of plate.querySelectorAll('#devices > [data-rig],[data-ball]')) {
      const ball = el.dataset.ball;
      if (ball === origin.id) continue;
      const r = box(el);
      const gap = el.dataset.rig === 'lines' ? Plate.ppm * Physics.rubberRadius + 3 : 3;
      let left = r.left - gap,
        top = r.top - gap,
        right = r.right + gap,
        bottom = r.bottom + gap;
      if (el.dataset.rig === 'fans') {
        const f = run.world.fans.find((o) => o.id === +el.dataset.id),
          p = point(f);
        const d = Math.max(48, Plate.scale * f.width * 0.55) * $('#board').getScreenCTM().a;
        left = p.x - d;
        top = p.y - d;
        right = p.x + d;
        bottom = p.y + d;
      }
      sprite(
        Math.max(bounds.left, left),
        Math.max(bounds.top, top),
        Math.min(bounds.right, right),
        Math.min(bounds.bottom, bottom),
        ball ? 'ball' : 'device',
        link(el),
      );
    }
    for (const el of document.querySelectorAll(
      '#tray button svg,#utilities > button svg,#utilities .viewActions svg,#utilities .history svg',
    )) {
      const r = box(el);
      if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
      const copy = el.cloneNode(true);
      if (el.closest('#utilities')) {
        copy.setAttribute('stroke', getComputedStyle(el).color);
        copy.setAttribute('stroke-linecap', 'round');
        copy.setAttribute('stroke-linejoin', 'round');
        if (el.closest('button').disabled) copy.setAttribute('opacity', '.26');
      }
      copy.setAttribute('width', r.width);
      copy.setAttribute('height', r.height);
      copy.setAttribute('x', r.x);
      copy.setAttribute('y', r.y);
      sprite(r.left - 1, r.top - 1, r.right + 1, r.bottom + 1, 'tool', svg(copy));
    }
    const high = y + row + 1;
    const scale = Math.min(1.6, Math.sqrt(3800000 / (W * high)), 3600 / high, 3900 / W);
    const content = pieces
      .map(
        ({ sx, sy, x, y, w, h, content }) =>
          `<svg x="${sx}" y="${sy}" width="${w}" height="${h}" viewBox="${x - w / 2} ${y - h / 2} ${w} ${h}" overflow="hidden">${content}</svg>`,
      )
      .join('');
    const root = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(W * scale)}" height="${Math.ceil(high * scale)}" viewBox="0 0 ${W} ${high}" style="--red:#b32c21;--ink:#141414;color:#171717">${svg(sheet)}${content}</svg>`;
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(root);
    const stamp = document.createElement('canvas');
    stamp.width = Math.ceil(W * scale);
    stamp.height = Math.ceil(high * scale);
    const c = stamp.getContext('2d', { willReadFrequently: true });
    const labels = [],
      unbroken = [];
    const addText = (el, text = el.textContent) => {
      const r = box(el);
      if (!r.width || !text || getComputedStyle(el).visibility === 'hidden') return;
      const style = getComputedStyle(el);
      if (!el.closest('#tray'))
        unbroken.push({
          x: Math.max(0, Math.floor(r.left - 6)),
          y: Math.max(0, Math.floor(r.top - 2)),
          w: Math.ceil(r.width + 12),
          h: Math.ceil(r.height + 4),
        });
      labels.push({
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
        text,
        ink: style.color,
        font: style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily,
      });
    };
    for (const node of document.querySelectorAll(
      '#tray button span,#labHead h2,#labData,#meter,#reading,#coordinateNote',
    ))
      addText(node);
    addText($('#watch'), '관찰　' + $('#watchBall').selectedOptions[0]?.textContent);
    const rule = box($('#labHead'));
    await img.decode();
    c.scale(scale, scale);
    c.fillStyle = 'white';
    c.fillRect(0, 0, W + 1, high + 1);
    c.drawImage(img, 0, 0, W, high);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const o of labels) {
      c.font = o.font;
      c.fillStyle = o.ink;
      c.fillText(o.text, o.x, o.y);
    }
    c.fillStyle = '#181818';
    c.fillRect(rule.x, rule.bottom - 1, rule.width, 1);
    const mask = c.getImageData(0, 0, stamp.width, stamp.height);
    const bytes = mask.data;
    // Separate ink from the paper so a white rectangle never appears
    // around a rotating sprite when the page becomes a photographic negative.
    for (let i = 0; i < bytes.length; i += 4) {
      const a = 255 - Math.min(bytes[i + 2], bytes[i + 1], bytes[i]);
      const red = bytes[i] > bytes[i + 1] + 22;
      bytes[i] = red ? 180 : 13;
      bytes[i + 1] = red ? 36 : 13;
      bytes[i + 2] = red ? 28 : 14;
      bytes[i + 3] = a;
    }
    // The readback canvas is CPU-backed. Publish two cached drawing
    // surfaces instead of re-uploading that atlas for every scrap in WebKit.
    const day = document.createElement('canvas');
    day.width = stamp.width;
    day.height = stamp.height;
    day.getContext('2d').putImageData(mask, 0, 0);
    const night = document.createElement('canvas');
    night.width = stamp.width;
    night.height = stamp.height;
    for (let i = 0; i < bytes.length; i += 4) {
      const red = bytes[i] > 100;
      bytes[i] = 255;
      bytes[i + 1] = red ? 127 : 254;
      bytes[i + 2] = red ? 105 : 251;
    }
    night.getContext('2d').putImageData(mask, 0, 0);
    // Keep headings and units intact long enough to read as they lift off.
    for (const a of unbroken) {
      const w = Math.min(a.w, W - a.x),
        h = Math.min(a.h, H - a.y);
      if (w <= 0 || h <= 0) continue;
      pieces.push({ kind: 'letters', x: a.x + w * 0.5, y: a.y + h * 0.5, w, h, sx: a.x, sy: a.y });
    }
    const cell = Math.max(22, Math.round(W / 25));
    for (let y = 0; y < H; y += 25) {
      for (let x = 0; x < W; x += cell) {
        const w = Math.min(cell, W - x),
          h = Math.min(25, H - y);
        let empty = true;
        const right = Math.floor((x + w) * scale),
          bottom = Math.floor((y + h) * scale);
        for (let j = Math.floor(y * scale); empty && j < bottom; j++)
          for (let i = Math.floor(x * scale); i < right; i++)
            if (bytes[(i + j * stamp.width) * 4 + 3] > 18) {
              empty = false;
              break;
            }
        if (unbroken.some((a) => a.x < x + w && a.x + a.w > x && a.y < y + h && a.y + a.h > y)) continue;
        if (!empty) pieces.push({ kind: 'paper', x: x + w * 0.5, y: y + h * 0.5, sx: x, sy: y, w, h });
      }
    }
    for (const o of pieces) {
      delete o.content;
      o.sx *= scale;
      o.sy *= scale;
      o.sw = o.w * scale;
      o.sh = o.h * scale;
    }
    return { stamp: day, night, pieces };
  }
  return { collect, point };
})();
