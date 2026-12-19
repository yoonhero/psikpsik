// Small diagrams use the same gray faces, dotted paths and vectors as the question.
const toolArt = (() => {
  const diagram = (body) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80" fill="white" stroke="#171717" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const rough = diagram(`
    <path d="M22 54 66 36 95 54 51 72Z" fill="#c6c6c6"/>
    <path d="M19 23 63 5C82-2 93 30 75 37L31 55Z" fill="#ddd"/>
    <path d="M37 43 81 25q0 9-6 12L31 55Z" fill="#bcbcbc" stroke="none"/>
    <ellipse cx="23" cy="39" rx="14" ry="17" transform="rotate(-23 23 39)"/>
    <path d="M51 72 21 54C9 47 9 31 20 28 31 25 39 47 27 49 18 51 14 35 22 34 26 33 28 38 26 41" fill="none"/>
    <path d="M50 66 84 52M47 62 79 49M44 58 75 45" stroke-width="1.3" stroke-dasharray="2 4"/>
  `);
  const sand = diagram(`
    <path d="M5 39 18 7Q22 4 25 7L29 9C47 8 58 15 62 29L69 33 62 44 52 42C37 54 25 52 9 44Z" fill="#ddd"/>
    <path d="M10 42 23 9M53 42Q57 33 62 29M55 40 45 42M57 35 48 32M59 31 54 23" fill="none"/>
    <path d="M11 39 22 12M17 42Q34 49 46 44" stroke-width="1.25" stroke-dasharray="3 3" fill="none"/>
    <path d="M29 31h.2M35 31h.2M41 31h.2M32 26h.2M38 26h.2M35 21h.2" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M69 33Q72 41 62 44Q60 37 69 33Z" fill="#555"/>
    <path d="M36 73C48 71 56 64 65 62 73 60 81 70 94 73Z" fill="#c6c6c6"/>
    <path d="M66 41 67 42M64 47h.1M70 46v1M67 51h.3M74 52h.2M61 54h.2M70 57h.2M64 59v.2M76 61h.1M60 68h.2M66 66h.1M72 69h.2M50 71h.1M32 73h.2M87 68h.1" stroke-width="3" stroke-linecap="round"/>
  `);
  const magnet = diagram(`
    <g transform="translate(39 42) rotate(38)">
      <path d="M-23 15Q11 26 26 3V-24L33-21V6a26 26 0 0 1-45 18Z" fill="#888"/>
      <path d="M-12-24-5-21V15L-16 11Z" fill="#999"/>
      <path d="M-26-24H-12V3a12 12 0 0 0 24 0V-24H26V3a26 26 0 0 1-52 0Z" fill="#ccc"/>
      <path d="M-26-24H-12V-13H-26ZM12-24H26V-13H12Z"/>
      <path d="M-12-13-5-10M26-13 33-10M-22-10V3Q-22 18-6 24" stroke-width="1.35" fill="none"/>
      <path d="M27-7 32-4M27-2 32 1M27 3 32 6M26 8 31 11M25 13 29 16M22 17 27 20M19 21 24 24M15 24 20 27M10 27 15 30M4 29 9 31" stroke-width="1.1"/>
    </g>
    <path d="M56 2 47 8 54 9 47 17 65 7 58 6 64 2ZM85 22 77 33 85 32 80 42 96 27 87 29 93 21Z" stroke="none" fill="#191919"/>
  `);
  const hand = diagram(`
    <path d="M4 53 14 43C18 35 18 25 23 18L27 8C29 3 35 5 35 12L32 25Q31 32 38 30L60 17C68 13 72 21 66 25L47 38 72 34C80 33 82 42 74 44L49 48 70 51C77 53 76 60 69 60L47 57 60 63C67 66 64 73 58 72L39 66Q34 65 30 69L23 76" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M16 43Q22 39 25 24L28 17Q29 34 16 43ZM30 63Q38 59 42 62L58 70 40 64Q34 63 30 67Z" stroke="none" fill="#ccc"/>
    <path d="M26 35Q38 38 32 55M35 35Q43 40 42 53M18 53Q19 58 26 61M25 20 31 22M54 24 57 28M60 39 61 44M56 52 56 56M50 61 49 64" stroke-width="1.35" fill="none"/>
    <path d="M56 5 67 10M51 11 61 12M72 28 79 23M80 29 86 23" fill="none" stroke-linecap="round" stroke-width="2.1"/>
    <circle cx="83" cy="12" r="9" fill="#bbb" stroke-width="2.2"/>
    <path d="M77 12Q78 7 83 7" stroke="white" stroke-linecap="round" fill="none" stroke-width="3"/>
    <path d="M82 18Q88 18 89 12" stroke-width="1.4" fill="none"/>
  `);
  const fan = diagram(`
    <path d="M13 71q2-6 16-8V39h9v24q13 2 15 8Z" fill="#ccc"/>
    <path d="M36 19H17a11 13 0 0 0 0 26h19Z" fill="#ddd"/>
    <path d="M44 5h-9a18 26 0 0 0 0 52h9Z" fill="#bbb"/>
    <ellipse cx="44" cy="31" rx="18" ry="26"/>
    <g transform="translate(44 31) scale(.7 1)" fill="#bbb">
      ${[0, 120, 240].map((a) => `<path transform="rotate(${a})" d="M-2 0C-19-15-5-29 7-19S2-11 2 0Z"/>`).join('')}
      <circle r="5" fill="white"/>
    </g>
    ${[18, 31, 44].map((y) => `<path d="M67 ${y}h24"/><path d="M96 ${y}l-11-4 3 4-3 4Z" stroke="none" fill="#111"/>`).join('')}
  `);
  const spring = diagram(`
    <path d="M4 40H9q0-14 9-14${'c17 0 16 28 4 28s-13-28 7-28'.repeat(6)}q8 0 8 14h5"
          stroke-width="2.6" fill="none"/>
  `);
  const pad = diagram(`
    <path d="M8 57H92V70H8Z" fill="#ccc"/>
    <path d="M16 13 50 48 84 13" stroke-dasharray="5 4" fill="none"/>
    <path d="M50 48 70 27" fill="none"/>
    <path d="M74 23l-5 12-1-6h-6Z" fill="#111" stroke="none"/>
    <circle cx="16" cy="13" r="9" stroke-dasharray="3 3"/>
    <circle cx="50" cy="48" r="9" fill="#ddd"/>
    <circle cx="84" cy="13" r="9" stroke-dasharray="3 3"/>
  `);
  const erase = diagram(`
    <path d="m10 47 44-38q4-3 9 1l23 22q4 4 0 8L51 70H30L10 53Q7 50 10 47Z"/>
    <path fill="#bbb" d="M27 32 54 9q4-3 9 1l23 22q4 4 0 8L60 62Z"/>
    <path fill="#888" d="M60 62 86 40q4-4 0-8l-4-4L55 56Z"/>
    <path d="M38 70l18-15M51 70h39M71 63l6-2M62 66l4-1"/>
  `);
  const rod = diagram(`
    <path d="M13 49L78 17l8 14-65 32z" fill="#ccc" stroke-width="2.4"/>
    <path d="M17 51 79 20" stroke="white" stroke-width="2"/>
    <g stroke-width="2.5"><circle cx="17" cy="56" r="10"/><circle cx="82" cy="24" r="10"/></g>
    <g fill="#222"><circle cx="17" cy="56" r="3"/><circle cx="82" cy="24" r="3"/></g>
    <circle cx="49.5" cy="40" r="3.6"/>
  `);
  const pin = diagram(`
    <path d="M14 60H86M30 60 43 26h14L70 60Z" stroke-width="2.7"/>
    <path d="M18 71l10-11m3 11 10-11m3 11 10-11m3 11 10-11m3 11 10-11" stroke-width="2"/>
    <circle cx="50" cy="26" r="16" stroke-width="2.7"/><circle cx="50" cy="26" r="6" fill="#222"/>
  `);
  const motor = diagram(`
    <circle cx="50" cy="40" r="30" stroke-width="2.6"/>
    <path d="M55 15 33 46H49L44 66 68 34H52Z" fill="#181818" stroke-width="1.4"/>
  `);
  return { rough, sand, fan, spring, pad, rod, pin, motor, magnet, hand, erase };
})();
