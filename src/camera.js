// The SVG always uses the same printed coordinates; only the view changes.
class Camera {
  constructor(svg) {
    this.svg = svg;
    this.x = this.y = 0;
    this.ox = this.oy = 0;
    this.framing = null;
    this.zoom = 1;
    this.atHome = true;
    this.auto = true;
  }
  attach(board, reset) {
    this.cancelMove();
    this.board = board;
    if (reset) this.fit();
    else this.paint();
  }
  point(clientX, clientY) {
    const m = this.svg.getScreenCTM();
    return { x: (clientX - m.e) / m.a, y: (clientY - m.f) / m.d };
  }
  get bounds() {
    const rect = this.svg.getBoundingClientRect();
    const a = this.point(rect.left, rect.top),
      b = this.point(rect.right, rect.bottom);
    return {
      left: (a.x - this.x) / this.zoom,
      top: (a.y - this.y) / this.zoom,
      right: (b.x - this.x) / this.zoom,
      bottom: (b.y - this.y) / this.zoom,
    };
  }
  get localBounds() {
    const b = this.bounds;
    return { left: b.left - this.ox, right: b.right - this.ox, top: b.top - this.oy, bottom: b.bottom - this.oy };
  }
  // SVG stores transforms and paths in single precision. Retain the absolute
  // camera in doubles and project the drawing relative to a nearby grid point.
  paint() {
    const span = this.tileSize;
    const tile = (offset, center) => {
      if (!span || Math.abs(center) < span / 2) return 0;
      return Math.abs(center - offset) > span ? Math.round(center / span) * span : offset;
    };
    const x = tile(this.ox, (460 - this.x) / this.zoom);
    const y = tile(this.oy, (192 - this.y) / this.zoom);
    const changed = x !== this.ox || y !== this.oy;
    this.ox = x;
    this.oy = y;
    const dx = this.x + x * this.zoom, dy = this.y + y * this.zoom;
    this.board.setAttribute('transform', `translate(${dx} ${dy}) scale(${this.zoom})`);
    if (changed) this.onRebase?.();
    $('#fit').hidden = this.auto ? this.zoom === 1 : this.atHome && !this.framing;
    this.onMove?.();
  }
  cancelMove() {
    this.framing = null;
    if (this.motion) cancelAnimationFrame(this.motion);
    this.motion = 0;
  }
  travel(x, y, z, done) {
    this.cancelMove();
    const from = { x: (460 - this.x) / this.zoom, y: (192 - this.y) / this.zoom, z: this.zoom };
    const distance = Math.hypot(from.x - x, from.y - y) * Math.min(from.z, z);
    const pull = clamp(Math.log1p(distance / 800) * 0.64, 0, 1.65);
    const duration = reduced() ? 0 : clamp(220 + Math.log1p(distance / 160) * 110, 220, 780);
    const start = performance.now();
    this.atHome = false;
    this.auto = false;
    const frame = (now) => {
      const u = duration ? clamp((now - start) / duration, 0, 1) : 1;
      const t = u * u * (3 - 2 * u);
      // Interpolate in paper space. Back away slightly on a long journey so
      // the departure point is still visible as the next region comes in.
      const dip = 4 * t * (1 - t) * pull;
      this.zoom = Math.max(0.25, (from.z + (z - from.z) * t) * Math.exp(-dip));
      this.x = 460 - (from.x + (x - from.x) * t) * this.zoom;
      this.y = 192 - (from.y + (y - from.y) * t) * this.zoom;
      this.paint();
      if (u < 1) this.motion = requestAnimationFrame(frame);
      else {
        this.motion = 0;
        done?.();
      }
    };
    frame(start);
  }
  fit() {
    this.cancelMove();
    this.locked = this.showTarget = false;
    this.zoom = 1;
    this.x = this.y = 0;
    this.atHome = true;
    this.auto = true;
    this.paint();
  }
  setZoom(factor, anchor = { x: 460, y: 192 }) {
    this.cancelMove();
    this.atHome = false;
    this.auto = false;
    const z = clamp(this.zoom * factor, 0.25, 6);
    this.x = anchor.x - ((anchor.x - this.x) * z) / this.zoom;
    this.y = anchor.y - ((anchor.y - this.y) * z) / this.zoom;
    this.zoom = z;
    this.paint();
  }
  pan(dx, dy) {
    this.showTarget = false;
    this.framing = null;
    this.atHome = false;
    this.auto = false;
    this.x += dx;
    this.y = this.plan ? this.y + dy : Math.max(this.y + dy, 48 - 322 * this.zoom);
    this.paint();
  }
  centerAt(x, y, zoom) {
    this.zoom = zoom;
    this.pan(460 - x * zoom - this.x, 192 - y * zoom - this.y);
  }
  follow(minX, maxX, minY, x, y, radius, track) {
    if (this.motion || this.locked) return;
    const ease = (t) => {
      const p = clamp(t, 0, 1);
      return p * p * (3 - 2 * p);
    };
    if (!this.auto) {
      if (!track) return;
      // Use the original close-up as the reference rather than the last
      // rendered frame. Scrubbing through the same place gives the same pan.
      const home = (this.framing ??= { x: this.x, y: this.y });
      const gap = Math.min(88, 20 + radius * this.zoom);
      const a = home.x + this.zoom * x - 460,
        b = home.y + this.zoom * y - 192;
      const view = this.svg.viewBox.baseVal;
      // The initial lab close-up already fits the whole apparatus. Use the
      // physical viewport including SVG letterboxing, and don't follow a
      // counterweight while it is still safely inside this composition.
      const aspect = this.aspect || this.svg.clientWidth / this.svg.clientHeight || view.width / 384;
      const half = this.atHome ? Math.max(view.width / 2, 192 * aspect) : view.width / 2;
      const height = this.atHome ? Math.max(192, half / aspect) : 192;
      const horizontal = Math.max(32, half - gap - 90 * ease((-y - 50) / 145));
      const vertical = height - gap;
      const edge = this.atHome ? 0.9 : 0.58;
      const far = ease((Math.max(Math.abs(a) / half, Math.abs(b) / height) - (this.atHome ? 0.96 : 0.56)) / 0.71);
      const soft = (v, space) => {
        const d = Math.abs(v),
          m = edge * space,
          n = space - m;
        return Math.sign(v) * (d <= m ? d : m + n * Math.tanh((d - m) / n)) * (1 - far);
      };
      const tx = home.x + soft(a, horizontal) - a;
      const ty = home.y + soft(b, vertical) - b;
      if (Math.abs(tx - this.x) + Math.abs(ty - this.y) > 1e-7) {
        this.x = tx;
        this.y = ty;
        this.paint();
      }
      return;
    }
    // A soft shoulder starts the dolly a few millimetres before an object
    // reaches an edge. A top-down experiment also has room below the paper.
    const excess = (v, w = 14) => (v <= -w ? 0 : v >= w ? v : (v + w) ** 2 / (4 * w));
    const left = -excess(radius + 16 - Math.max(minX, x - 550));
    const right = 920 + excess(Math.min(maxX, x + 550) + radius + 32 - 920);
    const ceiling = -excess(radius + 26 - Math.max(minY, y - 280));
    const bottom = 384 + (this.plan ? excess(y + radius + 30 - 384) : 0);
    const z = Math.max(0.72, Math.min(920 / (right - left), 384 / (bottom - ceiling)));
    if (z === 1) {
      if (this.zoom !== 1 || this.x || this.y) this.fit();
      return;
    }
    const horizontal = 460 + (x - (left + right) / 2) * z;
    const vertical = this.plan ? 192 + (y - (ceiling + bottom) * 0.5) * z : 384 + (y - 384) * z;
    // Start centering as A leaves the sheet, keeping it clear of the height
    // scale and the Moon even on a near-vertical launch. No time-based lag on seek.
    const ascent = ease((this.plan ? Math.abs(y - 192) - 140 : 0 - y) / 285);
    const travel = Math.max(ascent, ease((Math.abs(x - 460) - 460) / 470));
    const focus = 460 + 72 * Math.tanh((x - 460) / 360);
    const tx = clamp(horizontal + (focus - horizontal) * travel, 44, 872) - x * z;
    const ty = clamp(vertical + (183 - vertical) * ascent, 48, 336) - y * z;
    if (z === this.zoom && tx === this.x && ty === this.y) return;
    this.zoom = z;
    this.x = tx;
    this.y = ty;
    this.paint();
  }
}
