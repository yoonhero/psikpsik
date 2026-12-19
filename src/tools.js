// Match the paper silhouettes. Keep a heavier outline at tool size.
const toolArt = (() => {
  const diagram = (body) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80" fill="white" stroke="#17213e" stroke-width="2.9" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const rough = diagram(`
    <path d="M22 54 66 36 95 54 51 72Z" fill="#e59151"/>
    <path d="M19 23 63 5C82-2 93 30 75 37L31 55Z" fill="#ffc981"/>
    <path d="M37 43 81 25q0 9-6 12L31 55Z" fill="#d46c53" stroke="none"/>
    <ellipse cx="23" cy="39" rx="14" ry="17" transform="rotate(-23 23 39)"/>
    <path d="M51 72 21 54C9 47 9 31 20 28 31 25 39 47 27 49 18 51 14 35 22 34 26 33 28 38 26 41" fill="none"/>
    <path d="M50 66 84 52M47 62 79 49M44 58 75 45" stroke-width="1.3" stroke-dasharray="2 4"/>
  `);
  const sand = diagram(`
    <path d="M5 39 18 7Q22 4 25 7L29 9C47 8 58 15 62 29L69 33 62 44 52 42C37 54 25 52 9 44Z" fill="#ffda80"/>
    <path d="M10 42 23 9M53 42Q57 33 62 29M55 40 45 42M57 35 48 32M59 31 54 23" fill="none"/>
    <path d="M11 39 22 12M17 42Q34 49 46 44" stroke-width="1.25" stroke-dasharray="3 3" fill="none"/>
    <path d="M29 31h.2M35 31h.2M41 31h.2M32 26h.2M38 26h.2M35 21h.2" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M69 33Q72 41 62 44Q60 37 69 33Z" fill="#84553a"/>
    <path d="M36 73C48 71 56 64 65 62 73 60 81 70 94 73Z" fill="#f2ac46"/>
    <path d="M66 41 67 42M64 47h.1M70 46v1M67 51h.3M74 52h.2M61 54h.2M70 57h.2M64 59v.2M76 61h.1M60 68h.2M66 66h.1M72 69h.2M50 71h.1M32 73h.2M87 68h.1" stroke-width="3" stroke-linecap="round"/>
  `);
  const magnet = diagram(`
    <g transform="translate(39 42) rotate(38)">
      <path d="M-23 15Q11 26 26 3V-24L33-21V6a26 26 0 0 1-45 18Z" fill="#af2a42"/>
      <path d="M-12-24-5-21V15L-16 11Z" fill="#ef7452"/>
      <path d="M-26-24H-12V3a12 12 0 0 0 24 0V-24H26V3a26 26 0 0 1-52 0Z" fill="#ff5547"/>
      <path d="M-26-24H-12V-13H-26ZM12-24H26V-13H12Z"/>
      <path d="M-12-13-5-10M26-13 33-10M-22-10V3Q-22 18-6 24" stroke-width="1.35" fill="none"/>
      <path d="M27-7 32-4M27-2 32 1M27 3 32 6M26 8 31 11M25 13 29 16M22 17 27 20M19 21 24 24M15 24 20 27M10 27 15 30M4 29 9 31" stroke-width="1.1"/>
    </g>
    <path d="M56 2 47 8 54 9 47 17 65 7 58 6 64 2ZM85 22 77 33 85 32 80 42 96 27 87 29 93 21Z" stroke="none" fill="#e76917"/>
  `);
  const hand = diagram(`
    <path fill="#ffdbab" d="M4 53 14 43C18 35 18 25 23 18L27 8C29 3 35 5 35 12L32 25Q31 32 38 30L60 17C68 13 72 21 66 25L47 38 72 34C80 33 82 42 74 44L49 48 70 51C77 53 76 60 69 60L47 57 60 63C67 66 64 73 58 72L39 66Q34 65 30 69L23 76" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M16 43Q22 39 25 24L28 17Q29 34 16 43ZM30 63Q38 59 42 62L58 70 40 64Q34 63 30 67Z" stroke="none" fill="#f3a875"/>
    <path d="M26 35Q38 38 32 55M35 35Q43 40 42 53M18 53Q19 58 26 61M25 20 31 22M54 24 57 28M60 39 61 44M56 52 56 56M50 61 49 64" stroke-width="1.35" fill="none"/>
    <path d="M56 5 67 10M51 11 61 12M72 28 79 23M80 29 86 23" fill="none" stroke-linecap="round" stroke-width="2.1"/>
    <circle cx="83" cy="12" r="9" fill="#ef4124" stroke-width="2.2"/>
    <path d="M77 12Q78 7 83 7" stroke="white" stroke-linecap="round" fill="none" stroke-width="3"/>
    <path d="M82 18Q88 18 89 12" stroke-width="1.4" fill="none"/>
  `);
  const fan = diagram(`
    <path d="M13 71q2-6 16-8V39h9v24q13 2 15 8Z" fill="#6296d4"/>
    <path d="M36 19H17a11 13 0 0 0 0 26h19Z" fill="#a8dafa"/>
    <path d="M44 5h-9a18 26 0 0 0 0 52h9Z" fill="#5397d9"/>
    <ellipse cx="44" cy="31" rx="18" ry="26"/>
    <g transform="translate(44 31) scale(.7 1)" fill="#5ac7ee">
      ${[0, 120, 240].map((a) => `<path transform="rotate(${a})" d="M-2 0C-19-15-5-29 7-19S2-11 2 0Z"/>`).join('')}
      <circle r="5" fill="white"/>
    </g>
    ${[18, 31, 44].map((y) => `<path d="M67 ${y}h24"/><path d="M96 ${y}l-11-4 3 4-3 4Z" stroke="none" fill="#2555ac"/>`).join('')}
  `);
  const spring = diagram(`
    <path d="M4 40H9q0-14 9-14${'c17 0 16 28 4 28s-13-28 7-28'.repeat(6)}q8 0 8 14h5"
          stroke-width="4.4" stroke="#305fba" fill="none"/>
  `);
  const pad = diagram(`
    <path d="M8 57H92V70H8Z" fill="#94d9bc"/>
    <path d="M16 13 50 48 84 13" stroke-dasharray="5 4" fill="none"/>
    <path d="M50 48 70 27" fill="none"/>
    <path d="M74 23l-5 12-1-6h-6Z" fill="#111" stroke="none"/>
    <circle cx="16" cy="13" r="9" stroke-dasharray="3 3"/>
    <circle cx="50" cy="48" r="9" fill="#f34e29"/>
    <circle cx="84" cy="13" r="9" stroke-dasharray="3 3"/>
  `);
  const erase = diagram(`
    <path d="m10 47 44-38q4-3 9 1l23 22q4 4 0 8L51 70H30L10 53Q7 50 10 47Z"/>
    <path fill="#79b0ff" d="M27 32 54 9q4-3 9 1l23 22q4 4 0 8L60 62Z"/>
    <path fill="#4368b7" d="M60 62 86 40q4-4 0-8l-4-4L55 56Z"/>
    <path d="M38 70l18-15M51 70h39M71 63l6-2M62 66l4-1"/>
  `);
  const motor = diagram(`
    <path d="M20 64H81M28 56L33 44H66L73 56" stroke-width="2"/>
    <rect x="18" y="55" width="64" height="8" fill="#9aaaca"/>
    <path d="M22 40Q22 9 50 9H64A21 21 0 0 1 64 51H42Z" fill="#ffa247"/>
    <circle cx="43" cy="31" r="21" fill="#ffcf62"/><circle cx="43" cy="31" r="17.5"/>
    <path d="M68 16l9 1M71 21l10 1M72 26l11 1M73 31l10 1M72 36l10 1M70 41l9 1" stroke-width="1.2"/>
    <path d="M34 39V23L43 34L52 23V39" fill="none" stroke-width="4.5"/>
    <path d="M77 6Q92 11 93 29M87 23L93 30L98 21" fill="none" stroke-width="3.25"/>
    <path d="M18 67h65M26 67l-5 6m15-6-5 6m15-6-5 6m15-6-5 6m15-6-5 6m15-6-5 6" fill="none" stroke-width="1.1"/>
  `);
  return { rough, sand, fan, spring, pad, motor, magnet, hand, erase };
})();
