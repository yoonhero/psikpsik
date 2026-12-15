// Independent calculations for the printed questions. Use only the data
// given to a player, not simulated poses or the game's grading helpers.
function arrival({ offset, when }) {
  // Sliding down a 4 m strip takes 1 s, with speed changing from 6 to 2.
  const reach = offset / 6, end = reach + 1;
  const edge = end + (2 - offset) / 2;
  if (when >= edge) return { t: edge + 1, x: 6 - 4 * (when - edge) };
  if (when >= end) return { t: when + (edge - when) * 2 / 6 + 1, x: 6 };
  const t = when - reach;
  const remaining = 4 - (6 * t - 2 * t ** 2);
  const kicked = (6 - 4 * t) + 8 / 2;
  const exit = Math.sqrt(kicked ** 2 - 8 * remaining);
  return { t: when + (kicked - exit) / 4 + (2 - offset) / exit + 1, x: exit };
}

function shutter({ distance, stiffness }) {
  // A slides from rest down a 30° incline. The end plate has inertia
  // but no weight along the incline. The initial impact has e = 0.
  const acceleration = 10 * Math.sin(Math.PI / 6);
  const impact = Math.sqrt(2 * distance / acceleration);
  const time = 1.5 - impact;
  if (time < 0) return { speed: acceleration * 1.5, freeUphill: false };
  const combined = 1 + 0.04;
  const speed = acceleration * impact / combined;
  const w = Math.sqrt(stiffness / combined);
  const offset = acceleration / stiffness;
  // Compression is offset (1 - cos wt) + (speed/w) sin wt. The
  // first positive zero is separation. Afterwards only gravity acts.
  const contact = (Math.PI + 2 * Math.atan(offset * w / speed)) / w;
  if (time <= contact) return {
    speed: Math.abs(speed * Math.cos(w * time) + offset * w * Math.sin(w * time)), freeUphill: false,
  };
  const velocity = -speed + acceleration * (time - contact);
  return { speed: Math.abs(velocity), freeUphill: velocity < 0 };
}

function pendulum({ position, strength }) {
  // Work along the circular arc, independent of the integrator's clock
  // and measured velocities. The magnet is 3.7 m below the pivot.
  const energy = (t) => -strength * (1 + 1.35 ** 2) ** 2.5 /
    (3 * ((position - 3.2 * Math.cos(t)) ** 2 + (3.7 - 3.2 * Math.sin(t)) ** 2 + 1.35 ** 2) ** 1.5);
  const initial = energy(0);
  const speed = (t) => Math.sqrt(2 * (32 * Math.sin(t) + initial - energy(t)));
  let peak = 0;
  for (let i = 0; i <= 1500; i++) peak = Math.max(peak, speed(i * Math.PI / 3000));
  return { peak, bottom: speed(Math.PI / 2) };
}

function transfer({ extra, when }) {
  const m = 2 + extra;
  const hit = 3.14 / 7.5;
  // If the impulse comes first, B approaches A at 7.5 m/s.
  if (when < hit) return 7.5 * (3 * m - 1) / (m + 1);
  const speed = 2 * m * 7.5 / (m + 1);
  const edge = hit + 2 / speed;
  // Account for the distance travelled in the air before the kick.
  return speed - 7.5 * (1 - Math.max(0, when - edge));
}

function printedValue(n, a, setup) {
  switch (n) {
    case 1: return Math.sqrt(8 ** 2 - (a.surface ? 0 : 2 * 0.7 * 10 * a.length));
    case 2: {
      if (a.when > 1) return 4 + (a.ball ? 1 : 0);
      const u = a.ball ? 6 : 8, v = a.ball ? 1 : 0;
      return (2 * u + v) / 3;
    }
    case 3: {
      const mass = (side, m) => [1, 2, 4].reduce((sum, k) => sum + (a['clip' + k] === side ? k : 0), m);
      const A = mass(1, 3), B = mass(2, 2);
      const distance = 0.5 * 10 * 1.5 ** 2 * (B - A) / (A + B);
      return Math.max(-2.64, Math.min(2.64, distance));
    }
    case 4: return 9 * (3 - a.arm) / ((3 - a.arm) ** 2 + 2 * a.arm ** 2);
    case 5: {
      const tangential = 5 - 10 * Math.cos(a.dir * Math.PI / 4);
      const quarter = Math.PI * 2.5 / 2;
      return quarter / 5 + (tangential < 0 ? 3 : 1) * quarter / Math.abs(tangential);
    }
    case 6: return 6 + (6 - 10 * a.grip * (1 + a.bounce)) * 2 * a.bounce;
    case 7: return arrival(a).t;
    case 8: return shutter(a).speed;
    case 9: return Math.sqrt(2 * (32 + Number(setup.match(/약 ([\d.]+) J/)[1])));
    case 10: return transfer(a);
  }
}

function expectedWin(n, a, value) {
  const cents = (x) => Math.round(100 * x);
  switch (n) {
    case 1: return cents(value) === 600;
    case 2: return cents(value) === 500;
    case 3: return cents(value) === 225;
    case 4: return a.arm === 0.5;
    case 5: return a.dir === 0 && cents(value) === 314;
    case 6: return cents(value) === 1200;
    case 7: return cents(arrival(a).x) === 600 && cents(value) === 250;
    case 8: return shutter(a).freeUphill && Math.abs(cents(value) - 500) <= 15;
    case 9: {
      const { peak, bottom } = pendulum(a);
      return cents(peak) >= 1200 && Math.abs(cents(bottom) - 1000) <= 20;
    }
    case 10: {
      const m = 2 + a.extra;
      const after = 7.5 * (m - (a.when < 3.14 / 7.5 ? 3 : 1)) / (m + 1);
      return cents(after) === 500 && cents(value) === 500;
    }
  }
}

module.exports = { printedValue, expectedWin, pendulum, arrival };
