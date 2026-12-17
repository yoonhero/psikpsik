// Input events are the source of truth. Poses are an expendable cache for the playhead.
// The solver stays at the furthest computed instant, even when the player rewinds.
class Experiment {
  static inkDuration = 9;
  constructor(level) {
    this.level = level;
    if (level.free && level.links) {
      level.wheels ??= [];
      level.gears ??= [];
      level.induction ??= 0;
      level.fieldBox ??= null;
      level.joined ??= false;
    }
    // Only painted cells occupy storage, including on the far side of the ledge.
    this.world = {
      paint: {},
      wallGrip: {},
      groundGrip: {},
      pads: {},
      fans: [],
      motors: [],
      springs: [],
      lines: [],
      magnets: [],
      sand: [],
      patches: [],
    };
    this.kick = null;
    this.tick = 0;
    this.log = [];
    this.undo = [];
    this.redo = [];
    this.nextId = 1;
    this.poses = [];
    this.path = [];
    this.impacts = [];
  }
  get playable() {
    return !this.level.free || this.level.balls.length > 0 || !!this.level.gears?.length ||
      this.world.lines.some((o) => o.kind === 'rod') || this.world.sand.some((o) => !o.fixed);
  }
  get ball() {
    return this.sim ?? Physics.startPoint(this.level);
  }
  get editableKick() {
    return !this.sim || this.kick?.tick === this.tick ? this.kick : null;
  }
  // Long arcs have a nonuniform physical time between recorded poses.
  get kickSeconds() {
    return this.kick ? this.poses[this.kick.tick]?.t ?? this.kick.time ?? this.kick.tick * Physics.dt : 0;
  }
  points(state = this.sim) {
    return state ? (state.id ? [state, ...state.others] : []) : Assembly.design(this.level).balls;
  }
  at(target, state = this.sim) {
    return this.points(state).find((p) => p.id === target);
  }
  // Read the current frame, including any rewinds, or initialise a private
  // copy to resolve fixed bodies, rigid frames and the actual sand packing.
  // These lengths are comparison scales, never a collapse test for a drawing.
  gravitySamples(target = this.level.observe) {
    if (!this.level.free || this.inkSource) return [];
    const state = this.sim ?? Physics.create(structuredClone(this.level), structuredClone(this.world));
    const balls = this.points(state).map(({ id, x, y, vx, vy }) => ({
      id, x, y, vx, vy, m: Assembly.node(this.level, id).m,
    }));
    const focus = balls.find((b) => b.id === target) ?? balls[0];
    const samples = [];
    for (const b of balls) {
      const sample = {
        kind: 'ball', id: b.id, mass: b.m, radius: Physics.radius, speed: Math.hypot(b.vx, b.vy),
      };
      if (b === focus) samples.unshift(sample);
      else samples.push(sample);
    }
    for (const b of balls) {
      if (b === focus) continue;
      // Only compare the two balls, not the Earth or unrelated devices.
      // The lab-frame enclosing circle includes the balls' finite radii.
      samples.push({
        kind: 'pair', id: focus.id + ' · ' + b.id, ...Collapse.pair(focus, b),
        radius: Physics.radius + delta(focus, b) / 2,
      });
    }
    for (const rod of this.world.lines ?? []) {
      if (rod.kind !== 'rod') continue;
      const length = Math.hypot(rod.x2 - rod.x1, rod.y2 - rod.y1);
      samples.push({
        kind: 'rod', id: rod.id, mass: rod.mass,
        radius: Math.hypot(length / 2, Physics.rubberRadius),
      });
    }
    const { grains, grainMass } = state;
    if (grainMass?.length) {
      const mass = grainMass.reduce((sum, m) => sum + m, 0);
      let x = 0, y = 0, far = 0;
      for (let i = 0; i < grainMass.length; i++) {
        x += grains[2 * i] * grainMass[i] / mass;
        y += grains[2 * i + 1] * grainMass[i] / mass;
      }
      for (let i = 0; i < grains.length; i += 2)
        far = Math.max(far, Math.hypot(grains[i] - x, grains[i + 1] - y));
      samples.push({ kind: 'sand', count: grainMass.length, mass, radius: far + Granular.radius });
    }
    return samples;
  }
  blocked(key, rig) {
    const points = this.points();
    return (
      points.some((point) => Physics.overlapsBody(this.level, key, rig, point)) ||
      Physics.apparatusOverlap(this.level, key, rig, points, this.world, this.sim)
    );
  }
  bodyAt(p, gap) {
    let id = null;
    for (const point of this.points()) {
      const d = delta(point, p);
      if (d < gap) {
        gap = d;
        id = point.id;
      }
    }
    return id;
  }
  coordinates(s) {
    const values = [s.x, s.y];
    for (const b of s.others) values.push(b.x, b.y);
    return values;
  }
  get end() {
    return Math.max(0, this.poses.length - 1);
  }
  get trace() {
    return this.path.slice(0, this.sim?.pathCount ?? 0);
  }
  get visibleTrace() {
    const count = this.sim.pathCount;
    if (this.level.links?.some(Couplings.has)) return this.path.slice(Math.max(0, count - 57), count);
    return this.path.slice(this.sim.inFlight ? Math.max(0, count - 420) : 0, count);
  }
  get done() {
    return !!this.poses.at(-1)?.done;
  }
  get durationTicks() {
    const q = this.level;
    const sky = this.poses.at(-1)?.sky;
    if (sky?.ink) return Math.round(Experiment.inkDuration / Physics.dt);
    if (q.duration) return Math.round(q.duration / Physics.dt);
    // A kick can end a trial early. Keep the rest of its rail available
    // so it can still be moved past that early arrival, even after replay.
    if (this.done && !this.kick) return this.end;
    const extent = Math.max(this.end, this.kick?.tick ?? 0);
    const length = q.free ? 15 : q.n === 2 ? 5 : 3;
    const block = (q.free ? 5 : 1) / Physics.dt;
    const margin = this.done ? 0 : 0.5 / Physics.dt;
    return Math.max(length / Physics.dt, Math.ceil((extent + margin) / block) * block);
  }
  // A single impulse belongs to the run, independent of the apparatus log.
  // Removing it invalidates motion from that point, keeping later device edits.
  addKick(jx, jy, target = this.points()[0]?.id) {
    return !this.kick && this.setKick(jx, jy, target, this.tick);
  }
  aimKick(jx, jy) {
    const k = this.editableKick;
    return !!k && this.setKick(jx, jy, k.target, k.tick);
  }
  // A vector, its recipient and its time form one undoable input. During
  // playback the timing diamond owns retiming and the playhead owns edits.
  setKick(jx, jy, target, tick) {
    if (!Number.isFinite(jx) || !Number.isFinite(jy) || (!jx && !jy) || !this.at(target)) return false;
    if (!Number.isSafeInteger(tick) || tick < 0 || (this.sim && tick !== this.tick)) return false;
    const k = this.kick;
    if (k && (!this.editableKick || (jx === k.jx && jy === k.jy && tick === k.tick && target === k.target)))
      return false;
    this.remember(this.snapshot());
    this.kick = { tick, jx, jy, target };
    if (this.sim?.sky) this.kick.time = this.sim.t;
    else if (k?.tick === tick && k.time != null) this.kick.time = k.time;
    if (this.sim) this.trim();
    return true;
  }
  // Scrub the unassisted motion. The tick displayed is the instant just
  // before the impulse. Reuse that path until the pointer is released.
  previewKick(tick, until = Infinity) {
    const kick = this.kick;
    if (this.poses.at(-1).kickUsed) {
      this.seek(kick.tick);
      this.trim();
    }
    // seek(tick) stops immediately before that impulse. Keep its future
    // time visible to the solver while the ball waits on a rough table.
    this.kick = { ...kick, tick };
    const ready = this.seek(tick, until);
    if (this.sim.done) this.seek(this.end - 1);
    this.kick = { ...kick, tick: this.tick };
    if (this.sim.sky) this.kick.time = this.sim.t;
    else delete this.kick.time;
    return ready;
  }
  commitKick(before) {
    if (this.kick.tick === before.kick.tick) {
      this.recall(before);
      this.seek(this.kick.tick);
      return;
    }
    this.remember(before);
    this.trim();
  }
  removeKick(remember = true) {
    if (!this.kick) return;
    if (remember) this.remember(this.snapshot());
    const backTo = this.tick;
    if (this.sim) {
      this.seek(Math.min(this.kick.tick, this.tick));
      // Removing a delayed impulse can restore an earlier stop on the table.
      if (this.sim.waitingSince != null) this.seek(this.sim.waitingSince);
      this.trim();
      this.pending = this.inputs = this.solver = null;
    }
    this.kick = null;
    return backTo;
  }
  snapshot() {
    if (!this.sim) return structuredClone({ world: this.world, level: this.level, kick: this.kick });
    // Immutable frames let adjacent undo points share all unchanged history.
    return {
      tick: this.tick,
      kick: this.kick,
      log: this.log.slice(),
      poses: this.poses.slice(),
      path: this.path.slice(),
      impacts: this.impacts.slice(),
    };
  }
  remember(before) {
    this.undo.push(before);
    if (this.undo.length > 60) {
      this.undo.shift();
      // The oldest remaining drawing is no longer the initial one.
      // Undoing to it must not silently restore a different experiment.
      this.previousPaper = null;
    }
    this.redo.length = 0;
  }
  restore(back) {
    const [from, to] = back ? [this.undo, this.redo] : [this.redo, this.undo];
    if (!from.length) return;
    to.push(this.snapshot());
    this.recall(from.pop());
  }
  recall(state) {
    this.kick = state.kick;
    if (!this.sim) {
      const snapshot = structuredClone(state);
      Object.assign(this.world, snapshot.world);
      if (this.level.free) Object.assign(this.level, snapshot.level);
    } else {
      this.log = state.log;
      this.poses = state.poses;
      this.path = state.path;
      this.impacts = state.impacts;
      this.tick = state.tick;
      this.sim = this.poses[this.tick];
      this.loadWorld();
      this.solver = this.pending = this.inputs = null;
    }
  }
  start() {
    this.design = structuredClone(this.world);
    // Playing is a way to check the drawing, not a destructive edit. Film
    // edits have a different history format from construction edits.
    if (this.level.free && !this.sim) this.drawingHistory = {
      undo: this.undo, redo: this.redo, level: structuredClone(this.level), kick: structuredClone(this.kick),
    };
    this.undo = [];
    this.redo = [];
    this.pending = null;
    this.inputs = null;
    this.solver = Physics.create(this.level, this.world);
    if (this.inkSource) this.solver.sky = { id: this.solver.id, entered: 0, ink: true };
    this.cursor = 0;
    this.capture();
  }
  restoreDrawingHistory(trial) {
    const old = trial.drawingHistory;
    if (!old) return;
    this.undo = old.undo.slice();
    this.redo = old.redo.slice();
    if (trial.log.length || JSON.stringify(trial.kick) !== JSON.stringify(old.kick) ||
        this.world.lines.length !== trial.design.lines.length || this.world.springs.length !== trial.design.springs.length)
      this.remember({ world: trial.design, level: old.level, kick: old.kick });
  }
  // Store just the inputs for a completed paper, never its solver, undo
  // history or per-tick poses (which can contain thousands of grains).
  paper() {
    return { design: this.design, log: this.log.slice(), kick: this.kick, nextId: this.nextId };
  }
  // A blank experiment is a real attempt. If the student only changes
  // the answer, preserve when each device appeared, moved or vanished.
  // Editing the starting drawing forks it. Undoing to the original
  // drawing brings back its timed inputs as well.
  answerDraft(destination = this.level) {
    const draft = new Experiment(destination);
    // Also accept a not-yet-played copy or a drawing already returned
    // for an answer. A laboratory copy owns its editable starting world.
    const paper = this.retainedPaper ?? (this.sim && this.log.length ? this.paper() : null);
    draft.previousPaper = paper;
    const first = paper?.log[0];
    draft.world = structuredClone(first?.tick === 0 ? first.world : this.design ?? this.world);
    draft.kick = structuredClone(this.kick);
    draft.nextId = this.nextId;
    return draft;
  }
  get retainedPaper() {
    return !this.sim && !this.undo.length ? this.previousPaper : null;
  }
  static replay(level, paper) {
    const trial = new Experiment(level);
    trial.world = structuredClone(paper.design);
    trial.nextId = paper.nextId;
    trial.kick = paper.kick;
    trial.log = paper.log.slice();
    trial.start();
    trial.applyEdit();
    return trial;
  }
  matches(paper) {
    // Recorded worlds and impulses are immutable. Revising even a single
    // device replaces its log entry, while scrubbing changes none of them.
    return this.kick === paper.kick && this.log.length === paper.log.length &&
      this.log.every((entry, i) => entry === paper.log[i]);
  }
  // A separately requested cartoon borrows the initial drawing and clock.
  // It never advances the physics solver or consumes a scheduled impulse.
  inkPreview() {
    if (!this.level.free || !this.level.balls.length || this.sim) return null;
    const demo = new Experiment(structuredClone(this.level));
    demo.world = structuredClone(this.world);
    demo.inkSource = this;
    demo.start();
    return demo;
  }
  // Save only render information. In particular, never share the solver's mutable contact arrays.
  capture(contactIndex) {
    const { step, hits, impacts, compression, ...state } = this.solver;
    const previous = this.poses[this.tick - 1];
    state.hits = previous?.hits.length === hits.length ? previous.hits : hits.slice();
    state.compression = compression.slice();
    state.others = state.others.map((p) => ({ ...p }));
    if (state.sky) state.sky = { ...state.sky };
    state.cursor = this.cursor;
    state.pathCount = this.path.length;
    // Ink on the incoming leg should remain readable when the outgoing
    // centre retraces it. Only the bodies at this contact change their trail.
    state.departures = previous?.departures;
    const hit = state.lastContact;
    if (contactIndex != null && hit.approach > 0.2 && !state.done) {
      for (const p of this.points(state)) {
        if (p.id !== hit.who && p.id !== hit.other) continue;
        const q = this.at(p.id, previous);
        if (hit.kind !== 'ball' && p.vx * q.vx + p.vy * q.vy >= 0) continue;
        state.departures = { ...state.departures, [p.id]: contactIndex };
      }
    }
    this.poses[this.tick] = this.sim = state;
  }
  trim() {
    if (this.end > this.tick) {
      this.solver = null;
      if (this.pending?.tick > this.tick) this.pending = null;
    }
    this.poses.length = this.tick + 1;
    this.path.length = this.sim.pathCount;
    while (this.impacts.at(-1) > this.tick) this.impacts.pop();
  }
  remapSprings(prev) {
    const c = this.sim.compression;
    this.sim.compression = this.world.springs.map((rig) => {
      const i = prev.findIndex(
        (s) =>
          s.id === rig.id &&
          s.x === rig.x &&
          s.y === rig.y &&
          s.angle === rig.angle &&
          s.length === rig.length,
      );
      return c[i] ?? 0;
    });
  }
  remapRotors(previous) {
    if (!this.sim.rotors) return;
    const keep = {};
    for (const [id, rotation] of Object.entries(this.sim.rotors)) {
      const a = previous.find((l) => l.id === +id),
        b = this.world.lines.find((l) => l.id === +id);
      const motion = Physics.remapRotor(a, b, rotation);
      if (motion) keep[id] = motion;
    }
    this.sim.rotors = keep;
  }
  remapReadings() {
    const values = {};
    for (const m of this.world.motors) {
      const value = this.sim.motors[m.id];
      if (value) values[m.id] = m.enabled ? value : { ...value, torque: 0 };
    }
    this.sim.motors = values;
    if (this.sim.axial) {
      const axial = { ...this.sim.axial };
      for (const j of this.level.links) if (axial[j.id] && (!Rigging.point(this.level, this.world, j.a) ||
        !Rigging.point(this.level, this.world, j.b))) delete axial[j.id];
      this.sim.axial = axial;
    }
    if (!this.sim.cords) return;
    // Removing a support takes effect on the edit frame itself, including
    // when the same frame is reconstructed from a saved input log.
    const cords = { ...this.sim.cords };
    for (const j of this.level.links) {
      if (!cords[j.id]) continue;
      if (!Rigging.point(this.level, this.world, j.a) || !Rigging.point(this.level, this.world, j.b) ||
          Rigging.via(this.level, this.world, j).some((w) => !w)) delete cords[j.id];
    }
    this.sim.cords = cords;
  }
  change(key) {
    if (this.level.free && (!key || key === 'lines')) Hinges.prune(this.world);
    if (!this.sim) {
      if (this.level.free && this.level.links && (!key || key === 'lines')) Rigging.prune(this.level, this.world);
      return;
    }
    this.trim();
    this.poses[this.tick] = this.sim = { ...this.sim };
    const prior = this.log[this.cursor - 1]?.world ?? this.design;
    if (!key || key === 'springs') this.remapSprings(prior.springs);
    if (!key || key === 'lines') this.remapRotors(prior.lines);
    if (!key || key === 'motors' || key === 'lines') this.remapReadings();
    if (this.log[this.cursor - 1]?.tick === this.tick) this.cursor--;
    this.log.length = this.cursor;
    const world = key ? { ...prior, [key]: structuredClone(this.world[key]) } : structuredClone(this.world);
    this.log.push({ tick: this.tick, world });
    this.sim.cursor = ++this.cursor;
  }
  loadWorld() {
    this.cursor = this.log.findLastIndex((e) => e.tick <= this.tick) + 1;
    Object.assign(this.world, structuredClone(this.log[this.cursor - 1]?.world ?? this.design));
  }
  // A new branch needs the solver's full contact and joint state. Reconstruct it in
  // small batches while the presentation can continue to scrub the immutable poses.
  prepare(until = Infinity) {
    if (this.solver) return true;
    if (!this.pending) {
      const world = { ...this.design };
      this.pending = { tick: 0, cursor: 0, world, solver: Physics.create(this.level, world) };
    }
    const job = this.pending;
    while (job.tick < this.end) {
      if (job.tick % 8 === 0 && performance.now() >= until) return false;
      if (this.log[job.cursor]?.tick === job.tick) Object.assign(job.world, this.log[job.cursor++].world);
      job.solver.step(this.kick, this.log[job.cursor]?.tick);
      job.tick++;
    }
    this.solver = job.solver;
    this.inputs = job.world;
    this.pending = null;
    return true;
  }
  seek(tick, until = Infinity) {
    tick = Math.max(0, Math.round(tick));
    this.tick = Math.min(tick, this.end);
    this.sim = this.poses[this.tick];
    if (this.cursor !== this.sim.cursor) this.loadWorld();
    if (this.tick >= tick || this.sim.done) return true;
    if (!this.prepare(until)) return false;
    while (this.tick < tick && !this.sim.done) {
      if (this.tick % 8 === 0 && performance.now() >= until) return false;
      this.step();
    }
    return true;
  }
  step() {
    if (this.sim.done) return;
    if (this.tick < this.end) {
      this.tick++;
      this.sim = this.poses[this.tick];
      if (this.sim.cursor !== this.cursor) this.loadWorld();
      return;
    }
    if (!this.solver) this.prepare();
    if (this.inputs) Object.assign(this.inputs, this.world);
    const s = this.solver;
    if (s.sky?.ink) {
      s.t = ++this.tick * Physics.dt;
      if (this.tick === this.durationTicks) {
        s.done = true;
        s.sky.result = 'ink';
      }
      this.capture();
      return;
    }
    if (this.kick?.tick === this.tick && this.tick % 8) this.path.push(this.coordinates(s));
    s.step(this.kick, this.log[this.cursor]?.tick);
    let contactIndex;
    if (s.impacts.length) {
      if (!this.impacts.length || this.tick - this.impacts.at(-1) > 10) this.impacts.push(this.tick + 1);
      this.path.push(...s.impacts);
      contactIndex = this.path.length - 1;
    }
    this.tick++;
    // Resolve fast rotation without filling a long, straight flight with samples.
    if (
      s.id &&
      (this.tick % 8 === 0 || Math.abs(s.omega) > 5 || s.others.some((p) => Math.abs(p.omega) > 5))
    )
      this.path.push(this.coordinates(s));
    this.capture(contactIndex);
    this.applyEdit();
  }
  applyEdit() {
    if (this.log[this.cursor]?.tick === this.tick) {
      const prev = this.world.springs,
        oldLines = this.world.lines;
      this.loadWorld();
      this.remapSprings(prev);
      this.remapRotors(oldLines);
      this.remapReadings();
      this.sim.cursor = this.cursor;
    }
  }
}
