import { growth, milestones } from './class-cup-growth.mjs';
const asset = '/assets/colonyquest/';
const worker = `<g fill="#b95323" stroke="#4c2316" stroke-width="2.6" stroke-linecap="round">
  <path class="stride" d="M-9 0l-7 10m14-9 4 9M7 1l9 8"/>
  <path class="stride back" d="M-8 0l6 10M0 0l-8 10m15-8-2 8"/>
  <ellipse cx="-12" cy="-3" rx="10" ry="7"/><ellipse rx="7" ry="5"/>
  <path d="M10-10q-6-13-12-9m16 8q1-11 8-10" fill="none"/>
  <circle cx="12" cy="-6" r="9" fill="#f48939"/><circle cx="15" cy="-8" r="2" fill="#271620" stroke="none"/>
  <path d="M-18-5q3-4 7-2" stroke="#ffc573" fill="none"/>
</g>`;
export function trail(el) {
  el.innerHTML = `<svg viewBox="0 0 600 52"><path d="M45 39H555" stroke="#f8cf88" opacity=".22" stroke-dasharray="3 7"/>
  ${[0, 1, 2]
    .map(
      (i) => `<g class="march ant${i}"><g transform="translate(80 28)">${worker}
  <path d="M-8 -11Q-10-28-32-23Q-26-7-8-11" fill="#91c477" stroke="#39582f" /></g></g>`,
    )
    .join('')}</svg>`;
}
const seed =
  '<ellipse rx="10" ry="7" fill="#fac14f" stroke="#aa541f" stroke-width="2"/>';
const art = [
  `<g transform="translate(0 10)">${worker}</g>`,
  [-32, -10, 12, 34, -21, 1, 22, -9, 11]
    .map(
      (x, i) =>
        `<g transform="translate(${x} ${18 - (i < 4 ? 0 : i < 7 ? 12 : 24)}) rotate(-15)">${seed}</g>`,
    )
    .join(''),
  [-34, -12, 12, 35]
    .map(
      (x, i) =>
        `<ellipse cx="${x}" cy="11" rx="10" ry="14" fill="#fff4c1" stroke="#e9ac59" stroke-width="2"/>${i === 2 ? `<g class="hatch"><g transform="translate(10 -5) scale(.65)">${worker}</g></g>` : ''}`,
    )
    .join(''),
  [-32, 0, 32]
    .map(
      (x, i) =>
        `<g transform="translate(${x} 19) scale(${i === 1 ? 1.1 : 0.7})"><path d="M0 0V-27" stroke="#ffefbe" stroke-width="11" stroke-linecap="round"/><path d="M-23-20Q0-63 23-20Q0-12-23-20" fill="#fb673d"/><circle cy="-31" r="4" fill="#fff6cf"/></g>`,
    )
    .join(''),
  [-40, 0, 40]
    .map(
      (x, i) =>
        `<g transform="translate(${x} 18) scale(${i === 1 ? 1 : 0.7})"><rect x="-18" y="-28" width="36" height="32" rx="6" fill="#eba759"/><path d="M-24-26L0-50 24-26Z" fill="#84b178"/><rect x="-6" y="-14" width="12" height="18" rx="5" fill="#fff5a6"/></g>`,
    )
    .join(''),
  `<image href="${asset}queen.webp" x="-77" y="-59" width="154" height="103"/>`,
];
export function drawColony(el, ms, before = ms) {
  const { level, crowns } = growth(ms);
  const old = growth(before).level;
  // Keep the queen on screen until the next district starts earning time.
  const base = ms > 0 && ms === 1800000 * crowns ? level - 6 : crowns * 6;
  const rooms = [
    [156, 110],
    [444, 148],
    [156, 244],
    [444, 282],
    [156, 378],
    [444, 416],
  ];
  const built = rooms
    .map(([x, y], i) => {
      const open = i + base < level;
      const fresh = open && i + base >= old;
      const route = `M300 ${y - 51} Q300 ${y} ${x} ${y}`;
      return `<g class="${open ? 'built' : 'locked'} ${fresh ? 'newRoom' : ''} stage${i}">
      <path d="${route}" stroke="#351a12" stroke-width="26" fill="none"/>
      <path class="tunnel" d="${route}" pathLength="100" stroke="#da9445" stroke-width="14" fill="none"/>
      <g transform="translate(${x} ${y})"><g class="interior">
      <image x="-122" y="-65" width="244" height="122" href="${asset}living-chamber.webp"/>
      ${open ? art[i] : `<text y="8">${milestones[i][0]} min</text>`}
      </g><rect x="-128" y="40" width="256" height="31" rx="15" fill="#301910" opacity=".94"/><text y="62">${milestones[i][1]}</text></g></g>`;
    })
    .join('');
  el.innerHTML = `<svg viewBox="0 0 600 520" aria-hidden="true" class="burrow">
    <image href="${asset}living-underground.webp" width="600" height="520" preserveAspectRatio="xMidYMid slice"/>
    <path d="M300 28V${rooms[Math.max(0, level - base - 1)][1] - 45}" stroke="#381b11" stroke-width="32" stroke-linecap="round"/>
    ${built}
    <path d="M300 30V${rooms[Math.max(0, level - base - 1)][1] - 50}" stroke="#da9445" stroke-width="14" stroke-linecap="round"/>

    <image href="${asset}pip-worker.webp" x="245" y="0" width="110" height="74"/>
    <g class="scout"><g transform="translate(300 106) rotate(90) scale(.72)">${worker}</g></g>
    </svg>`;
  el.setAttribute('role', 'img');
  el.setAttribute(
    'aria-label',
    `Colony level ${level}, ${crowns} golden queens. ${milestones
      .slice(0, level - base)
      .map((m) => m[1])
      .join(', ')}`,
  );
}
