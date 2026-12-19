// Fully editable arrangements in the blank notebook, independent of exam scoring.
function practiceExamples() {
  const line = (x1, y1, x2, y2, e = 0.9) => ({ x1, y1, x2, y2, e, mu: 0 });
  const rotor = (x, y, r) => ({ ...line(x - r, y, x + r, y, 0.88), kind: 'rod', pivot: 0.5, mass: 1.2 });
  const spring = (x, length, k) => ({ x, y: -Physics.radius, angle: 90, length, k });
  const arena = [line(14, 0, 14, 7.3, 0.94), line(0.1, 7.3, 14, 7.3, 0.97), line(12, -0.15, 14, 2, 0.94)];
  const preset = (name, art, level, rigs = {}) => {
    const entry = new Experiment(level);
    for (const [key, group] of Object.entries(rigs))
      entry.world[key] = group.map((o) => ({ ...o, id: entry.nextId++ }));
    return { name, art, world: entry.world, level, nextId: entry.nextId };
  };
  // Calibrate the dial so that at r=2.5 m the inward force equals mv²/r.
  const strength = 10 / (2.5 * Physics.magnetScale(2.5 ** 2));
  const orbit = preset(
    '자석 궤도',
    `<circle cx="60" cy="32" r="25" stroke-dasharray="4 3"/><circle cx="35" cy="32" r="6" fill="#333"/>
    <path d="M35 24V7m-4 6 4-6 4 6"/><g transform="translate(60 32) scale(.69)">${magnetRig(strength, false)}</g>`,
    Assembly.paper({ g: 0, balls: [Assembly.ball('A', 4, 3.35, 1, 5, 90)] }),
    { magnets: [{ x: 6.5, y: 3.35, force: strength }] },
  );
  const pinball = preset(
    '용수철 핀볼',
    `<path d="M10 27h14v29h85M92 55l17-18V7H43"/><path d="M14 22Q31 22 39 34Q56 6 84 34" stroke-dasharray="3 3"/><circle cx="39" cy="34" r="5" fill="#333"/>
    <path d="M29 40h23M40 40q14 2 0 4t0 4t0 4v4M66 47l24-24" stroke-width="2.4"/><circle cx="78" cy="35" r="3.5" fill="#fff"/>`,
    Assembly.terrestrial({ groundE: 0.98, balls: [Assembly.ball('A', -6, 4, 1, 5.5)] }),
    {
      lines: [...arena, rotor(8.3, 2.2, 1.6), line(11.7, 4.9, 13.9, 5.8, 0.97)],
      springs: [spring(4.5, 2, 200)],
      motors: [{ target: 4, spin: -180, torque: 24, enabled: true }],
    },
  );
  const windmill = preset(
    '바람개비',
    `<path d="M13 18l30 19M48 25h46" stroke-width="3"/><circle cx="71" cy="25" r="4" fill="#ddd"/>
    <path d="M55 17q10-15 29-6m-3-5 4 6-8 1M79 42v-9m7 7v-9m5 10v-9" stroke-width="1.2"/><circle cx="28" cy="18" r="5" fill="#333"/>
    <g transform="translate(85 43) rotate(-90) scale(.59)">${fanRig(16, 0, false)}</g>`,
    Assembly.terrestrial({ h: 2, balls: [Assembly.ball('A', 2, 6.5)] }),
    {
      lines: [...arena, line(0.1, 2, 0.1, 7.3), line(0.4, 6, 5, 2.5), rotor(8.4, 3, 2.25)],
      fans: [{ x: 9.8, y: 0.4, power: 16, angle: 90, width: 1.25 }],
      springs: [spring(5.25, 1.5, 230)],
    },
  );
  const cradle = Assembly.terrestrial({ h: 0, balls: [] });
  for (let i = 0; i < 5; i++) {
    const x = 2 + 0.88 * i;
    const anchor = Assembly.pin(cradle, x, 6.35);
    const weight = Assembly.addBall(cradle, x - (i ? 0 : 3.36), 6.35 - (i ? 4.2 : 2.52));
    Assembly.connect(cradle, 'rope', anchor, weight);
  }
  const twin = Assembly.terrestrial({ h: 0, balls: [] });
  const origin = Assembly.pin(twin, 3.8, 6.6);
  const a = Assembly.addBall(twin, 1.5, 5, 2),
    b = Assembly.addBall(twin, 2.7, 2.65);
  Assembly.connect(twin, 'rope', origin, a);
  Assembly.connect(twin, 'rope', a, b);
  const icon = (x, y) =>
    `<circle cx="${x}" cy="${y}" r="5.5" fill="#333"/><circle cx="${x - 2}" cy="${y - 2}" r="1.4" stroke="none" fill="white"/>`;
  // A single fixed pulley. Both strands are vertical initially, so
  // the effect of moving or powering the axle can be read directly.
  const lift = Assembly.terrestrial({ h: 0, balls: [], earthX: 2 });
  const weight = Assembly.addBall(lift, 5, 3.57, 1);
  const sheave = Assembly.addWheel(lift, 4, 6.57, 1);
  Assembly.connect(lift, 'rope', { rod: 1, t: 1 }, weight, [sheave]);
  const lever = Assembly.terrestrial({ h: 0, balls: [], earthX: 4.5 });
  const beam = { ...rotor(4.5, 3.57, 3), mass: 2 };
  for (const side of [-1, 1]) {
    const bob = Assembly.addBall(lever, 4.5 + 5 * side, 3.07, side < 0 ? 2 : 3);
    const wheel = Assembly.addWheel(lever, 4.5 + 4 * side, 6.57, 1);
    Assembly.connect(lever, 'rope', bob, { rod: 1, t: side < 0 ? 0 : 1 }, [wheel]);
  }
  const hoist = Assembly.terrestrial({ h: 0, balls: [], earthX: 3 });
  const load = Assembly.addBall(hoist, 3, 2.57, 3);
  const moving = Assembly.addWheel(hoist, load.x, load.y, 1);
  moving.hub = load.id;
  const fixed = Assembly.addWheel(hoist, 5, 6.57, 1);
  Assembly.connect(hoist, 'rope', Assembly.pin(hoist, 2, 6.57), Assembly.addBall(hoist, 6, 2.57, 2), [moving, fixed]);
  return [
    orbit,
    pinball,
    windmill,
    preset(
      '뉴턴의 요람',
      '<path d="M26 8h78M42 8L11 31M54 8V47M66 8V47M78 8V47M90 8V47"/>' +
        '<path d="M13 39Q21 51 38 49" stroke-dasharray="3 3"/>' +
        icon(11, 31) +
        [54, 66, 78, 90].map((x) => icon(x, 47)).join(''),
      cradle,
    ),
    preset(
      '두 줄 진자',
      '<path d="M53 7h34M69 7L37 29 70 49"/><circle cx="69" cy="7" r="3" fill="white"/>' +
        '<path d="M86 35q-9 21-33 23" stroke-dasharray="3 3"/>' +
        icon(37, 29) +
        icon(70, 49),
      twin,
    ),
    preset(
      '200 m 너머',
      '<path d="M7 45h43m14 0h49M49 50l5-10m1 10 5-10M25 31h17m-5-4 5 4-5 4M79 19v24m29-27v27M79 31h5l2 8 4-15 4 15 4-15 4 15 2-8h4"/>' +
        icon(16, 37),
      Assembly.paper({ h: 0, g: 0, plan: true, balls: [Assembly.ball('A', 0.5, 3.1, 1, 12)] }),
      { springs: [{ x: 204.43, y: 3.1, angle: 180, length: 3.5, k: 400 }] },
    ),
    preset(
      '지구 원궤도',
      '<circle cx="60" cy="32" r="17" fill="url(#hatch)"/><circle cx="60" cy="32" r="27" stroke-dasharray="3 3"/>' +
        '<path d="M69 5h18m-6-4 6 4-6 4"/>' + icon(60, 6),
      Assembly.terrestrial({
        h: 0,
        balls: [Assembly.ball('A', 0, 4, 1, Orbit.speeds(Orbit.earthMu, Orbit.earth + 4 + Physics.radius).circular)],
      }),
    ),
    preset(
      '달로 보내기',
      '<path d="M12 58a33 33 0 0 1 60 0M42 39Q49 13 85 13" stroke-dasharray="4 2"/>' +
        '<circle cx="94" cy="14" r="10" fill="#ccc"/>' + icon(43, 33),
      Assembly.terrestrial({ h: 0, withMoon: true, balls: [Assembly.ball('A', -6, 4, 1, 11100, 90)] }),
    ),
    preset(
      '모래시계',
      '<path d="M34 5H86L64 31 86 59H34L56 31Z"/>' +
        '<path fill="#957543" stroke="none" d="M44 13H76L60 32ZM41 56L60 49 79 56Z"/>' +
        '<path d="M60 31V48" stroke-dasharray="1 3"/>',
      Assembly.terrestrial({ h: 0, balls: [] }),
      {
        lines: [
          line(2, 7, 4.55, 3.5), line(8, 7, 5.45, 3.5),
          line(4.55, 3.5, 2, -0.3), line(5.45, 3.5, 8, -0.3),
          line(2, -0.3, 8, -0.3), line(2, 7, 8, 7),
        ],
        sand: [{ points: [[4, 5.95], [6, 5.95]], size: 1.45, strength: 1, fixed: false }],
      },
    ),
    preset(
      '바람에 날리는 모래',
      `<g transform="translate(21 45) rotate(-26) scale(.6)">${fanRig(24, 0, false)}</g>` +
        '<path d="M9 57H111M39 51Q69 5 99 43M43 48Q77 14 93 49" stroke-dasharray="1 4" stroke-width="3"/>',
      Assembly.terrestrial({ h: 0, balls: [] }),
      {
        fans: [{ x: 0, y: 0.05, angle: 24, width: 2.5, power: 26 }],
        sand: [{ points: [[1, 0.4], [2.5, 0.4]], size: 1.25, strength: 0.6, fixed: false }],
        lines: [line(12, -0.3, 12, 3)],
      },
    ),
    {
      ...preset(
        '막대와 추',
        '<path d="M11 43H72" stroke-width="4"/><path d="M72 43V16a11 11 0 0 1 22 0v27"/>' +
          '<circle cx="83" cy="16" r="8.5"/><circle cx="83" cy="16" r="1.8" fill="#333"/>' +
          '<path d="M26 43 19 55h14ZM14 55h24"/><circle cx="26" cy="43" r="4"/>' + icon(94, 43),
        lift, { lines: [{ ...line(-1, 3.57, 3, 3.57, 0.55), kind: 'rod', pivot: 0.25, mass: 1 }] },
      ),
      slug: 'lever',
    },
    preset(
      '지레와 도르래',
      '<path d="M9 48V16a10 10 0 0 1 20 0v22h62V16a10 10 0 0 1 20 0v32"/>' +
        '<circle cx="19" cy="16" r="8"/><circle cx="101" cy="16" r="8"/><path d="M29 41h62"/>' +
        '<circle cx="60" cy="39" r="4" fill="white"/>' + icon(9, 48) + icon(111, 48),
      lever, { lines: [beam] },
    ),
    preset(
      '움직도르래',
      '<path d="M25 8h14m-7 0v33a11 11 0 0 0 22 0V18a11 11 0 0 1 22 0v28"/>' +
        '<circle cx="43" cy="41" r="9"/><circle cx="65" cy="18" r="9"/>' + icon(43, 41) + icon(76, 46),
      hoist,
    ),
    preset(
      '이중진자',
      '<path d="M17 20h48l32 28" stroke-width="5" stroke="#777"/>' +
        '<circle cx="17" cy="20" r="6" fill="white"/><circle cx="65" cy="20" r="5" fill="white"/>' +
        '<path d="M100 53q-26 12-55 3" stroke-dasharray="3 3"/>',
      Assembly.terrestrial({ h: 0, balls: [] }),
      { lines: [
        { ...line(2, 6.57, 5, 6.57), kind: 'rod', mass: 1, pivot: 0 },
        { ...line(5, 6.57, 7, 5.07), kind: 'rod', mass: 1, pivot: 0, parent: 1, seat: 1 },
      ] },
    ),
    ...machineExamples(preset),
  ];
}
