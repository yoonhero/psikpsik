// Static engravings in the same ink as the worksheet. The actual projection,
// labels, trajectory, vents and moving pieces are supplied by the playhead.
const Engravings = (() => {
  const times = (n, make) => Array.from({ length: n }, (_, i) => make(i)).join('');
  const n = (x) => +x.toFixed(2);
  const hash = (i) => {
    const v = 43758.54531 * Math.sin(83.1 * i + 31.5);
    return v - Math.floor(v);
  };
  const pen = (d, width = 1, attr = '') =>
    `<path d="${d}" fill="none" stroke="#181818" stroke-width="${width}" ${attr}/>`;
  const star = (x, y, r) =>
    `<path transform="translate(${x} ${y}) scale(${r})" d="M0-1Q.04-.05.76 0Q.06.07 0 1Q-.06.08-.76 0Q-.07-.05 0-1"/>`;
  function stars() {
    return times(376, (i) => {
      const x = n(1040 * hash(i)),
        y = n(870 * hash(i + 123));
      return i % 17
        ? `<circle cx="${x}" cy="${y}" r="${n(0.33 + hash(i + 780) ** 2 * 1.05)}"/>`
        : star(x, y, n(3 + 4 * hash(i + 303)));
    });
  }
  function globe() {
    const coast = `M-97-23L-93-36-90-38-87-44-81-46-78-43-72-46-73-50-78-53-72-55-69-65-60-64-59-68-52-68-51-73-45-81-40-81-39-76-34-76-33-70-38-71-43-68-42-61-38-59-31-63-27-64-26-69-15-75-14-80-8-84-7-81-1-82-1-85 6-83 10-84 19-80 26-80 25-77 34-77 42-73 46-75 52-70 62-69 67-65 74-59 68-57 64-57 61-52 56-51 59-44 63-41 61-38 57-43 52-50 45-49 40-45 39-42 45-38 44-30 39-26 41-21 39-17 36-21 37-25 32-24 28-18 31-16 33-10 31-5 26-2 24 1 19 1 16 7 18 10 17 15 12 17 8 13 6 17 7 22 15 27 10 28 5 25 2 18-2 16-4 8-10 7-13 12-16 20-20 18-23 11-29 6-30 0-33-2-37-5-43-9-48-10-48-6-44 1-49 5-58 9-62 0-65-8-70-10-73-14-77-13-81-17-86-16-88-12-84-10-77-7-71-6-65 5-61 11-56 11-62 22-69 26-70 30-68 34-66 42-69 49-73 56-75 60-85 49-86 41-91 34-98 17-99 9-94 7-93 3-86-4-88-8-93-8-96-11Z
    M51-30l3 7-2 6-6 3-4 4 4 1 5-4 4-1 3-8-3-7Z M32 6l4 3 1 7-2-2-2-4Z M32 18l-6 3-4 3 4 6 6-2 2-4Z M9 31l5 3 12 1 4 2-7-1-11-1Z M47 29l10-1 5 4 7 3-1 4-6-2-4 1-5-5-3 1Z M32 48l3-6 8-3 3 2 4-3 5 4 6 2 2-2 1-6 5 11 7 6-3 7-5 7-3 4-5-1-3-6-7-2-9 3-8 2-2-7Z M55 74l4 1-2 4-3-1Z M-50 34l-2 11-4 3-2-4 4-8Z`;
    return `<g id="worldPrint" stroke="#171717" stroke-linejoin="round">
    <circle r="102.8" stroke-width=".8" fill="white"/>
    <g clip-path="url(#limb)">
      <circle r="100" fill="url(#ocean)" stroke-width="1.6"/>
      <g transform="rotate(-14)">
        <path d="${coast}" fill="#fff" stroke-width="1.25"/>
        <path d="${coast}" fill="url(#paperGrain)" stroke-width=".44" transform="translate(-.8 -1.15)"/>
        <g stroke-width=".53" fill="none" opacity=".9">
          ${times(5, (i) => `<path d="M-14 -99Q${(i - 2) * 91} 0 -14 99"/>`)}
          ${times(7, (i) => {
            const y = (i - 3) * 25,
              r = n(Math.sqrt(1e4 - y * y));
            return `<path d="M-${r} ${y}Q0 ${y + 25 - 2 * Math.abs(i - 3)} ${r} ${y}"/>`;
          })}
        </g>
      </g>
      <g stroke-width=".55" fill="#fff" transform="rotate(-8)">
        <path d="M-98 4Q-79 0-61 5L-75 6Q-28 13-10 2L-13 6-1 3C-23 16-73 10-99 13M-8-68Q17-62 36-68L31-70Q61-72 72-67L61-68Q51-73 28-63L36-64Q11-61-8-68M7 22Q27 22 49 13L39 20Q61 14 71 6L69 10Q89-6 104-5Q67 11 78 10Q56 25 7 22M-85 48C-67 43-29 54-19 44L-21 47-14 45Q-26 55-65 50L-61 52-82 51M-85-37Q-76-34-58-39L-61-36-45-36Q-68-30-85-37"/>
      </g>
      <g transform="rotate(-39)" fill="#111" stroke="none">
        ${times(84, (i) => {
          const y = 9 + 1.1 * i,
            r = Math.sqrt(Math.max(0, 1e4 - y * y)),
            bias = 1.1 * (y - 7);
          return `<path d="M-${n(r)} ${n(y)} Q0 ${n(y + Math.min(bias, r * 0.4))} ${n(r)} ${n(y)} Q0 ${n(y + Math.min(bias, r * 0.4) + 0.3 + i * 0.035)} -${n(r)} ${n(y)}"/>`;
        })}
        <path d="M-97-25C-99 89 94 89 98-25L110 126H-110Z" opacity=".34"/>
        <path d="M-97-25C-112 112 112 112 98-25L110 126H-110Z"/>
      </g>
    </g>
    <circle r="100" fill="none" stroke-width="1.8"/>
    <path d="M-101-38A108 108 0 0 1-18-106M-14-106l6-1M6 108Q59 104 87 63" stroke-width=".9" fill="none"/>
    </g>`;
  }
  // The satellite is still the player's marble, with four springy aerials.
  function aerials() {
    return `<g id="aerials" stroke="#141414" fill="#fff" stroke-width="1.4">
      <path d="M-7-5L-41-17M-8-2L-45-3M-8 2L-45 3M-7 5L-40 18"/>
      <path d="M-12-5L-7-7V7L-12 5Z"/>
      <path d="M14-6Q17 0 14 6M19-10Q25 0 19 10M25-13Q33 0 25 13" fill="none" stroke-width="1.1"/>
    </g>`;
  }
  function moonMarks() {
    return `<g id="moonFlag" stroke="#111" fill="white" stroke-linecap="round">
       <path d="M0 1V-53" stroke-width="2"/><circle cy="-54" r="2" fill="#111"/>
       <path d="M0-51Q8-54 17-51T35-51V-29Q27-26 17-29T0-29Z" stroke-width="1.6"/>
       <path d="M10-41l6 7 11-12" fill="none" stroke="var(--red)" stroke-width="2.7"/>
       <path d="M-10 1Q-1-3 8 1M6 3h9m-26 0h5M19-1l3-2" fill="none"/>
    </g>
    <g id="smallRabbit" stroke="#121212" stroke-linejoin="round" stroke-width="1.55" fill="white">
      <path d="M-4-17Q-19-37-14-38T-1-21Q-6-46 0-42T4-20Q15-16 7-9L9-4Q9 1 4-1Q-4 2-9 0Q-13-5-5-11Q-9-14-4-17Z"/>
      <circle cx="-10" cy="-4" r="3"/><circle cx="6" cy="-16" r="1.2" fill="#111"/>
      <path d="M-3-6Q3-7 0-1M3-9L7-7" fill="none" stroke-width="1.1"/>
    </g>`;
  }
  function definitions() {
    return `<defs>
    <pattern id="starsInk" width="1040" height="870" patternUnits="userSpaceOnUse" fill="#1c1c1c">${stars()}</pattern>
    <pattern id="ocean" width="4.6" height="4.6" patternUnits="userSpaceOnUse" patternTransform="rotate(24)"><path d="M1 0V5" stroke="#181818" stroke-width="1.25"/><path d="M3 0V5" stroke="#181818" stroke-width=".44"/></pattern>
    <pattern id="paperGrain" width="16" height="15" patternUnits="userSpaceOnUse" stroke="none">
      ${times(8, (i) => `<circle cx="${n(hash(i) * 16)}" cy="${n(hash(i + 45) * 15)}" r="${n(0.32 + 0.34 * hash(i + 412))}" fill="#151515"/>`)}
    </pattern>
    <clipPath id="limb"><circle r="100"/></clipPath>
    <marker id="fineHead" viewBox="0 0 12 10" markerWidth="10" markerHeight="8" refX="11" refY="5" orient="auto"><path d="M0 1L12 5 0 9 3 5Z" fill="#171717"/></marker>
    ${globe()}${aerials()}${moonMarks()}
    <g id="skyBall">${Plate.sphere(9.2, 6)}</g>
    </defs><g id="plot"></g>`;
  }
  return { definitions, hash, times, star };
})();
