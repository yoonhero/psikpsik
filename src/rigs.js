function magnetRig(force, selected) {
  const sign = force > 0 ? 'M-2-4H7M2.5-8.5V.5' : 'M-2-4H7';
  return `<g fill="white" stroke="#151515" stroke-width="${selected ? 1.9 : 1.3}" stroke-linejoin="round">
    <g transform="rotate(32)">
      <path d="M-12-13H-5V2a5 5 0 0 0 10 0V-13H12V2a12 12 0 0 1-24 0Z" fill="#aaa"/>
      <path d="M-12-13H-5V-8H-12ZM5-13H12V-8H5Z"/>
      <path d="M-9.7-6V2Q-9.7 10-2 11.5" stroke-width="1.25" stroke="white" fill="none"/>
      <path d="M6-6 11-4M6-3 11-1M6 0 11 2M6 3 10 5M5 6 9 8M3 8 7 10M1 10 4 12" stroke-width=".85"/>
    </g>
    <path d="${sign}" stroke="white" stroke-width="4" stroke-linecap="round"/>
    <path d="${sign}" stroke-width="2.2" stroke-linecap="round"/>
  </g>`;
}

// Local coordinates. Both machines face +x, so their mechanism rotates with the rig.
function fanRig(power, t, selected) {
  const on = power > 0;
  const phase = (18 + 58 * t * power) % 120;
  const blade = `<path d="M-1 2C-7-1-11-9-8-14C-5-19 6-17 9-13Q12-9 7-7C2-6 2-3 2 1Z"/>
      <path d="M-6-6Q-11-18 3-15M-4-5Q-7-12-3-13" fill="none" stroke="white" stroke-width=".85"/>`;

  return `<g fill="white" stroke="#151515" stroke-width="${selected ? 1.8 : 1.25}" stroke-linejoin="round">
    <path d="M-31 24Q-30 21-25 20L-24 3H-19L-18 20Q-11 21-10 24V25H-31Z" fill="#ccc"/>
    <path d="M-23 7V20L-28 22H-14M-30 23.5H-12" stroke-width=".8" fill="none"/>
    <path d="M-18-7H-27C-33-7-33 7-27 7H-18Z"/>
    <path d="M-28-6Q-32 0-28 6M-25-5Q-28 0-25 5M-29 3H-21M-28 5H-20" fill="none" stroke-width=".8"/>
    <path d="M-7-19.5H-13A11 19.5 0 0 0-13 19.5H-7Z" fill="#ddd"/>
    <path d="M-18-16L-11-17M-21-11L-15-12M-23-5L-16-6M-24 0H-17M-23 5L-16 6M-21 11L-14 12M-18 16L-10 17" fill="none" stroke-width=".8"/>
    <g transform="translate(-7 0)">
      <ellipse rx="10.6" ry="19.5"/>
      <g data-blades transform="scale(.54 1) rotate(${phase})" fill="${on ? '#474747' : '#bbb'}" stroke-width="1.05">
        ${blade}<g transform="rotate(120)">${blade}</g><g transform="rotate(240)">${blade}</g>
      </g>
      <g fill="none" stroke-width=".55">
        <ellipse rx="9.5" ry="17.7"/>
        <ellipse rx="6.1" ry="11.5"/>
        <path d="M0-19V19M-10.5 0H10.5M-7.5-13.6 7.5 13.6M-7.5 13.6 7.5-13.6"/>
      </g>
      <ellipse rx="2.6" ry="4.3" stroke-width=".95"/>
      <path d="M-1 1Q0 4 1 1" fill="none" stroke-width=".8"/>
      ${on ? '' : '<path d="M-7 14 7-14" stroke="white" stroke-width="4"/><path d="M-7 14 7-14" stroke-width="2"/>'}
    </g>
  </g>`;
}

function springRig(px, scale, selected, rough) {
  const cap = Physics.cap * scale;
  const half = Physics.halfWidth * scale;
  const free = px - 2 * cap;
  const turns = 8;
  const pitch = free / turns;
  const wire = Math.min(scale * 0.095, pitch * 0.8);
  const r = Physics.shaft * scale - wire / 2;
  const bow = Math.min(r * 0.64, pitch * 0.67);
  const round = (n) => +n.toFixed(2);

  // Each turn is a pair of projected half circles, offset by half a pitch.
  // The spindle must occlude the rear of the helix and pass behind its front.
  let back = '',
    front = '';
  const dy = round(2 * r);
  const frontArc = `c${round(bow + pitch / 6)} 0 ${round(bow + pitch / 3)} ${dy} ${round(pitch / 2)} ${dy}`;
  const backArc = `c${round(-bow + pitch / 6)} 0 ${round(-bow + pitch / 3)} ${-dy} ${round(pitch / 2)} ${-dy}`;
  for (let i = 0; i < turns; i++) {
    const x = i * pitch;
    front += `M${round(x)} ${round(-r)}${frontArc}`;
    back += `M${round(x + pitch / 2)} ${round(r)}${backArc}`;
  }
  let hatch = '';
  for (let y = -half + 2; y < half - cap; y += 4) hatch += `M${cap - 1} ${y}l${2 - cap} ${cap - 2}`;

  return `<g stroke="#141414" fill="none" stroke-linejoin="round">
    <g data-coil transform="translate(${cap} 0)" stroke-linecap="round">
      <path d="${back}" stroke-width="${wire}"/>
      <path d="${back}" stroke="white" stroke-width="${wire * 0.19}"/>
      <path d="M0 -2H${free}V2H0Z" fill="white" stroke-width="1"/>
      <path d="M0 1H${free}" stroke-width=".8"/>
      <path d="${front}" stroke-width="${wire}"/>
      <path d="${front}" stroke="white" stroke-width="${wire * 0.36}" transform="translate(${wire * 0.09} 0)"/>
    </g>
    <rect x="0" y="${-half}" width="${cap}" height="${2 * half}" stroke="none" fill="#141414"/>
    <rect x="1" y="${1 - half}" width="${cap - 2}" height="${2 * half - 2}" stroke="none" fill="white"/>
    <path d="${hatch}" stroke-width="${selected ? 1.4 : 0.8}"/>
    <g data-cap transform="translate(${px} 0)" stroke="white" fill="#141414">
      <rect x="${-cap}" y="${-half}" width="${cap}" height="${2 * half}" stroke="none"/>
      <path d="M${-cap * 0.36} ${2 - half}v${2 * half - 4}" stroke-width="${cap * (selected ? 0.22 : 0.35)}"/>
      <path d="M${-cap * 0.72} ${2 - half}v${2 * half - 4}" stroke-width="${cap * 0.08}"/>
      ${
        rough
          ? `<path d="M${-cap / 2} ${1 - half}v${2 * half - 2}" stroke-width="${cap * 0.72}"/>
        <path d="M${-cap / 2} ${1 - half}v${2 * half - 2}" stroke="#151515" stroke-width="${cap * 0.6}" stroke-dasharray="1.8 2.3"/>`
          : ''
      }
    </g>
  </g>`;
}

// The support is fixed to the paper. Two rings without a foot mean
// a joint between moving bars. The same marks are used while dragging.
function bearingRig(hot = false, joint = false, px = 0) {
  const ink = hot ? 'var(--red)' : '#161616';
  // When editing a bearing, leave a separate grip below the motor case.
  // Keep the shaft and the actual point of contact exactly where they are.
  const base = 16 + 8 * px, reach = Math.max(14, 15 * px);
  const depth = Math.max(14, base + 12 * px - 12);
  const support = joint
    ? '<circle r="11" stroke-width="1.7"/>'
    : '<g data-foot data-handle="base"><title>받침을 끌어 막대와 함께 옮기기</title>' +
      `<rect x="-${reach}" y="12" width="${2 * reach}" height="${depth}" fill="transparent" stroke="none"/>` +
      `<path d="M-9 ${base} -3 1H3L9 ${base}ZM-16 ${base}H16" stroke-width="1.6"/>` +
      `<path d="M-15 ${base + 5}l4-5m2 5 4-5m2 5 4-5m2 5 4-5m2 5 4-5" stroke-width="1.1"/></g>`;
  return `<g fill="white" stroke="${ink}" stroke-linejoin="round">${support}
    <circle r="${joint ? 6.8 : 9}" stroke-width="1.8"/>
    <circle r="${joint ? 2.1 : 3}" fill="${ink}"/></g>`;
}
// A shaft on a bearing, with the rotating collar distinct from the fixed motor case.
function motorRig(m, picked) {
  const colour = picked ? 'var(--red)' : '#191919';
  const way =
    m.enabled && m.spin
      ? `<g transform="scale(${Math.sign(m.spin)} 1)" fill="${colour}" stroke="${colour}">
    <path d="M18 -5 A19 19 0 0 0 -12 -15" stroke-width="1.7" fill="none"/>
    <path d="M-16 -11L-13 -19L-11 -16L-7 -14Z"/></g>`
      : '';
  return `<g stroke="${colour}" stroke-linejoin="round" fill="white">
    <title>모터 · ${m.enabled ? m.spin + '°/s' : '꺼짐'} · ${m.torque} N·m</title>
    <circle r="18" stroke="none" fill="transparent"/>
    <circle r="13.5" stroke-width="${picked ? 2.35 : 1.75}"/>
    <circle r="10.4" stroke-width=".92"/>
    <g data-spindle stroke-width="2.6"><path d="M0 -10.3V-13M0 10.3V13"/></g>
    <path d="M2-8 -5 2H0L-2 8 5-2H0Z" fill="${colour}" stroke-width="1"/>
    ${m.enabled ? '' : '<path d="M-10 10L10-10" stroke="white" stroke-width="4"/><path d="M-10 10L10-10" stroke-width="1.7"/>'}
  </g>${way}`;
}
