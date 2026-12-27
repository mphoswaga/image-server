import { growth, milestones, roomName, settlement } from './class-cup-growth.mjs';
const asset = '/assets/colonyquest/';
// Coordinates are in the two original 720 × 480 ColonyQuest illustrations.
// Keep a single copy of each layer stack per scene and share it across workers.
export function cast(prefix) {
  const id = (key) => prefix + '-' + key;
  const defs = [];
  function layer(source, part, path, x, y, action) {
    const clip = id(part);
    defs.push(`<clipPath id="${clip}"><path d="${path}"/></clipPath>`);
    return `<g transform="translate(${x} ${y})"><g class="${action}"><g transform="translate(${-x} ${-y})" clip-path="url(#${clip})"><use href="#${id(source)}"/></g></g></g>`;
  }
  const blink = (x, y, rx, ry) =>
    `<g transform="translate(${x} ${y})"><g class="lid"><ellipse rx="${rx}" ry="${ry}" fill="url(#${id('lid')})"/><path d="M-${rx - 3} 0q${rx - 3} 23 ${2 * rx - 6} 0" stroke="#411610" stroke-width="8" fill="none" stroke-linecap="round"/></g></g>`;
  const pip = `<g id="${id('pip')}" class="pip">
 <ellipse cx="350" cy="445" rx="219" ry="21" fill="#200e08" opacity=".35"/>
 ${layer('worker', 'rear', 'M125 455V360L258 303L269 293L285 311L250 460Z', 270, 305, 'stride')}
 ${layer('worker', 'middle', 'M285 463V364L319 333L336 340L374 381L353 460Z', 326, 346, 'stride back')}
 ${layer('worker', 'near', 'M376 345L404 338L509 446V470H420Z', 399, 354, 'stride')}
 ${layer('worker', 'front', 'M477 322L617 341V452L517 426L477 347Z', 490, 337, 'stride back')}
 ${layer('worker', 'pack', 'M105 166H416L558 239L486 341L421 338L404 361L374 355L374 328L332 353L312 341L311 323L280 318L273 303L261 310L238 348H105Z', 341, 286, 'pack')}
 ${layer('worker', 'face', 'M404 136L458 110L503 107L568 133V251L461 235L424 214L400 196Z', 429, 213, 'pipFace')}
 ${layer('worker', 'leftFeeler', 'M436 116V1H580V45L499 64L468 115Z', 456, 116, 'feeler')}
 ${layer('worker', 'rightFeeler', 'M481 116L509 75L548 52L677 53V110L522 104L498 119Z', 494, 113, 'feeler other')}
 ${blink(494, 172, 26, 30)}
 </g>`;
  const queen = `<g id="${id('queen')}" class="queen">
 <ellipse cx="325" cy="431" rx="288" ry="24" fill="#200e08" opacity=".4"/>
 ${layer('royal', 'feet', 'M35 448L153 354L235 275L293 296L440 278L495 274L661 302V469H35Z', 360, 310, 'feet')}
 ${layer('royal', 'abdomen', 'M0 106H387L331 294L258 331L240 305L190 376H0Z', 326, 287, 'breath')}
 ${layer('royal', 'cape', 'M296 293L348 210L461 200L535 279L504 332L459 301L414 326L362 293L296 335Z', 452, 254, 'cape')}
 <g transform="translate(460 230)"><g class="royalHead"><g transform="translate(-460 -230)">
 ${layer('royal', 'royalFace', 'M423 52H521L519 97L556 108L635 140V272L501 261L446 222L420 210Z', 460, 230, 'portrait')}
 ${layer('royal', 'royalLeft', 'M516 116L514 0H671V31L573 44L543 91L533 123Z', 526, 112, 'feeler')}
 ${layer('royal', 'royalRight', 'M545 112L570 60L619 46L720 52V110H575L559 125Z', 559, 117, 'feeler other')}
 ${blink(562, 188, 30, 35)}
 </g></g></g></g>`;
  return {
    defs: `<defs>
 <image id="${id('worker')}" href="${asset}pip-worker.webp" width="720" height="480"/>
 <image id="${id('royal')}" href="${asset}queen.webp" width="720" height="480"/>
 <linearGradient id="${id('lid')}" x2="0" y2="1"><stop stop-color="#a7370e"/><stop offset="1" stop-color="#f88321"/></linearGradient>
 ${defs.join('')}${pip}${queen}</defs>`,
    worker: `<g transform="scale(.092) translate(-360 -320)"><use href="#${id('pip')}"/></g>`,
    queen: `<g transform="scale(.19) translate(-360 -270)"><use href="#${id('queen')}"/></g>`,
  };
}
const seed =
  '<ellipse rx="10" ry="7" fill="#fac14f" stroke="#aa541f" stroke-width="2"/>';
export const art = [
  `<path fill="#90d772" d="M-34-6Q-16-28 20 16Q-23 29-34-6"/>`,
  [-32, -10, 12, 34, -21, 1, 22, -9, 11]
    .map(
      (x, i) =>
        `<g transform="translate(${x} ${18 - (i < 4 ? 0 : i < 7 ? 12 : 24)}) rotate(-15)">${seed}</g>`,
    )
    .join(''),
  [-34, -12, 12, 35]
    .map(
      (x, i) =>
        `<ellipse cx="${x}" cy="11" rx="10" ry="14" fill="#fff4c1" stroke="#e9ac59" stroke-width="2"/>`,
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
  `<path fill="#ffb741" stroke="#ffefa4" stroke-width="3" d="M-36 14L-44-24L-15-7L0-38L15-7L44-24L36 14Z"/>`,
];
export function drawColony(el, ms, before = ms) {
  const { level, crowns } = growth(ms);
  const actors = cast('map');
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
      <path class="tunnel" d="${route}" pathLength="100" stroke="${settlement(ms,0).color}" stroke-width="14" fill="none"/>
      <g transform="translate(${x} ${y})"><g class="interior">
      <image x="-122" y="-65" width="244" height="122" href="${asset}living-chamber.webp"/>
      ${open ? (base ? matureArt : art)[i] : `<text y="8">Level ${base + i + 1}</text>`}
      </g><rect x="-128" y="40" width="256" height="31" rx="15" fill="#301910" opacity=".94"/><text y="62">${roomName(base+i)}</text></g></g>`;
    })
    .join('');
  el.innerHTML = `<svg viewBox="0 0 600 520" aria-hidden="true" class="burrow">${actors.defs}
    <image href="${asset}living-underground.webp" width="600" height="520" preserveAspectRatio="xMidYMid slice"/>
    <path d="M300 28V${rooms[Math.max(0, level - base - 1)][1] - 45}" stroke="#381b11" stroke-width="32" stroke-linecap="round"/>
    ${built}
    <path d="M300 30V${rooms[Math.max(0, level - base - 1)][1] - 50}" stroke="${settlement(ms,0).color}" stroke-width="14" stroke-linecap="round"/>

    <g transform="translate(300 42) scale(.8)">${actors.queen}</g>
    <g class="scout"><g transform="translate(300 106) scale(1.12)">${actors.worker}</g></g>
    </svg>`;
  el.setAttribute('role', 'img');
  el.setAttribute(
    'aria-label',
    `Colony level ${level}, ${crowns} completed districts. ${milestones
      .slice(0, level - base)
      .map((m,i) => roomName(base+i))
      .join(', ')}`,
  );
}

const shelter = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-21" y="-13" width="42" height="34" rx="5" fill="#e19c52"/><path d="M-29-10L0-33L29-10Z" fill="#6abd78" stroke="#284632" stroke-width="3"/><path d="M-6 21V7a6 6 0 0 1 12 0v14" fill="#4e281a"/><path d="M-15-4h7v8h-7zm23 0h7v8H8z" fill="#fff89e"/></g>`;
export const matureArt = [
  shelter(-28,5)+shelter(27,0),
  '<g stroke="#68371d" stroke-width="4"><path d="M-45 30V7H45V30M-51 7H51" stroke="#efa957" stroke-width="9"/><g class="mallet"><path d="M-13 3L5-32" stroke="#d49b51" stroke-width="8"/><path d="M-12-39L22-22" stroke="#d8e8e9" stroke-width="13"/></g><path d="M14-3h28" stroke="#ffcf64" stroke-width="9"/></g>',
  '<rect x="-50" y="-29" rx="8" width="100" height="56" fill="#542e1b" stroke="#eeb363" stroke-width="6"/>'+art[1]+'<path d="M-48 12H48M-30 12v15M30 12v15" stroke="#e5a04e" stroke-width="6"/>',
  '<g stroke="#c48b4d" stroke-width="5"><path d="M-48-8L-39 26H39L48-8Z" fill="#3087ad"/><ellipse cy="-8" rx="48" ry="13" fill="#63def2"/></g><path d="M-30-8Q-16-15 7-10" stroke="#ebffff" fill="none" stroke-width="4"/>',
  '<path fill="#b35435" stroke="#f6be7a" stroke-width="4" d="M-44 25V-30h17v13h18v-13H9v13h18v-13h17v55Z"/><image href="/assets/colonyquest/guardian.webp" x="-49" y="-32" width="98" height="66"/>',
  '<path d="M-60 23H60M-45 14H45" stroke="#d2923e" stroke-width="9"/>'+art[5]
];
