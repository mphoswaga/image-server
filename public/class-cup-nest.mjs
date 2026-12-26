import { worker, art } from './class-cup-art.mjs';
import { growth, helperLimit } from './class-cup-growth.mjs';
const clamp = (x) => Math.max(0, Math.min(1, x));
const asset = '/assets/colonyquest/';
export function buildState(ms, state, ratio = 1) {
  const { level, fraction, crowns } = growth(ms);
  const speed =
    state === 'lit'
      ? ratio < 0.55
        ? 1.45
        : 1
      : state === 'dim'
        ? 0.32
        : state === 'preview'
          ? 0.72
          : 0;
  const royal = ms > 0 && ms === crowns * 1800000;
  return { speed, room: royal ? 6 : level % 6, fraction, level, crowns };
}
const crystal = `<g stroke="#c8fff8" stroke-width="1.1"><path fill="#3d9ca8" d="M-10 4L-17-13L-10-18L0-4L4-30L12-34L16-20L8 6Z"/><path fill="#70edd9" d="M4 4L4-30L12-34L9-19Z"/><path fill="#8ae5fb" d="M-9 3L-17-13L-10-18Z"/></g>`;
const dirt =
  '<path fill="#c58242" stroke="#5d3019" stroke-width="2" d="M-21-12L-24-20L-15-26L-4-23L-2-15L-12-11Z"/>';
const queen = `<g class="queen" stroke="#492017" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
 <ellipse cy="20" rx="64" ry="7" fill="#190a08" stroke="none" opacity=".62"/>
 <path d="M-13 5l-13 14h-7M-4 4l-5 17h-7M5 6l7 15h8M12 2l16 16h8" fill="none" stroke-width="4"/>
 <g class="breath"><ellipse cx="-29" cy="1" rx="31" ry="16" fill="url(#ruby)"/>
 <path d="M-46-11q8 10-1 22M-30-14q9 14 0 30" fill="none" stroke="#ffb646" stroke-width="4"/>
 <ellipse rx="17" ry="13" fill="url(#ruby)"/><path d="M-10-6Q-31-27-56 8Q-29 0-11 9Z" fill="#8d51b7" stroke="#ffc963"/>
 <circle cx="6" cy="-5" r="6" fill="#74ffdf" stroke="#ffcb49"/></g>
 <g class="royalHead">
 <g class="feeler" fill="#ffd67b"><path d="M12-23Q-2-49-18-30M39-24Q60-46 65-28" fill="none" stroke="#fc9b39" stroke-width="3"/><circle cx="-18" cy="-30" r="4"/><circle cx="65" cy="-28" r="4"/></g>
 <ellipse cx="27" cy="-10" rx="24" ry="21" fill="url(#amber)"/>
 <g class="eye blink"><ellipse cx="20" cy="-12" rx="5.5" ry="7" fill="#321928"/><ellipse cx="39" cy="-12" rx="5" ry="7" fill="#321928"/><path d="M21-15h1m17 0h1" stroke="white" stroke-width="4"/></g>
 <path class="shut" d="M14-10q6 6 12 0m7 0q6 6 12 0" fill="none"/>
 <path d="M24-2q6 7 12-1" fill="none"/>
 <path d="M11-28L5-45L18-38L25-53L33-38L46-46L41-29Z" fill="#ffc12e" stroke="#fff39a"/><path d="M25-44l5 7-5 5-5-5Z" fill="#db2456" stroke="none"/>
 </g></g>`;
// Only constant artwork and numeric coordinates are inserted into the SVG.
function landscape(width) {
  const mid = width / 2,
    span = width * 0.31,
    size = Math.min(1.18, width / 730);
  const sites = art
    .map((contents, i) => {
      const sign = i % 2 ? 1 : -1;
      const y = 119 + Math.floor(i / 2) * 148 + (i % 2) * 36;
      const route = `M0 0 Q${span * 0.38} -30 ${span * 0.63} -6 T${span} 0`;
      return `<g class="site" transform="translate(${mid} ${y})">
   <g transform="scale(${sign} 1)">
    <path d="${route}" fill="none" stroke="#ffdda0" stroke-dasharray="2 12" stroke-linecap="round" stroke-width="3" opacity=".32"/>
    <g class="bore" fill="none" stroke-linecap="round">
     <path d="${route}" pathLength="100" stroke="#ba7843" stroke-width="46"/>
     <path d="${route}" pathLength="100" stroke="#381b11" stroke-width="40"/>
     <path d="${route}" pathLength="100" stroke="#82411c" stroke-width="6" transform="translate(0 13)"/>
    </g>
   </g>
   <g transform="translate(${sign * span} 0) scale(${size})">
   <g class="room"><image href="${asset}living-chamber.webp" x="-135" y="-68" width="270" height="136"/>
   <g class="goods">${contents}</g></g>
   <g class="gem" transform="translate(${-sign * 99} -34) scale(.8)">${crystal}</g>
   </g>
   <g class="runner"><g class="body">${worker}<g class="load">${dirt}</g></g>
   <g class="chips" fill="#ffcc68"><circle r="3" cx="21" cy="4"/><circle r="2.5" cx="27" cy="-4"/><circle r="2" cx="24" cy="10"/></g>
   <text class="zzz" x="-14" y="-25" font-size="19" fill="#fff3c4" font-weight="bold">z Z</text></g>
   </g>`;
    })
    .join('');
  return `<svg viewBox="0 0 ${width} 540" aria-hidden="true">
 <defs>
 <radialGradient id="amber" cx=".35" cy=".25" r=".78"><stop stop-color="#ffde7f"/><stop offset=".6" stop-color="#ff8c32"/><stop offset="1" stop-color="#c54119"/></radialGradient>
 <radialGradient id="ruby" cx=".3" cy=".15" r=".9"><stop stop-color="#ffb72a"/><stop offset=".5" stop-color="#df4923"/><stop offset="1" stop-color="#702030"/></radialGradient>
 <radialGradient id="pool"><stop stop-color="#ffb94c" stop-opacity=".64"/><stop offset="1" stop-color="#ff962c" stop-opacity="0"/></radialGradient>
 <linearGradient id="shade" x2="0" y2="1"><stop stop-color="#271109" stop-opacity="0"/><stop offset="1" stop-color="#130a0b" stop-opacity=".76"/></linearGradient>
 </defs>
 <image href="${asset}living-underground.webp" width="${width}" height="540" preserveAspectRatio="xMidYMid slice"/>
 <rect width="100%" height="100%" fill="url(#shade)"/>
 <path d="M-10 517Q${mid} 498 ${width + 10} 517" fill="none" stroke="#150e0c" stroke-width="56"/>
 <path d="M-10 517Q${mid} 498 ${width + 10} 517" fill="none" stroke="#673917" stroke-width="3"/>
 ${Array.from({ length: 16 }, (_, i) => `<circle class="mote" cx="${(i * 137 + 43) % width}" cy="${(i * 83 + 77) % 460}" r="${1.4 + (i % 3)}" fill="#ffdb75" opacity=".5"/>`).join('')}
 <path class="shaft" d="M${mid} 30V470" stroke="#ae6e3c" stroke-width="56" stroke-linecap="round" pathLength="440"/>
 <path class="shaft" d="M${mid} 30V470" stroke="#2d150e" stroke-width="48" stroke-linecap="round" pathLength="440"/>
 <ellipse id="glow" rx="204" ry="145" fill="url(#pool)"/>
 ${sites}
 <g transform="translate(${mid} 58)">
 <ellipse rx="165" ry="98" fill="url(#pool)"/>
 <image href="${asset}living-chamber.webp" x="-126" y="-67" width="252" height="126"/>
 ${queen}</g>
 ${Array.from(
   { length: helperLimit + 1 },
   () => `<g class="helper" display="none">
 <g class="shine">
 <ellipse rx="63" ry="55" fill="url(#pool)"/>
 ${Array.from({ length: 8 }, (_, i) => `<path transform="rotate(${45 * i}) translate(0 -32)" d="M0-6L1-1L5 0L1 1L0 6L-1 1L-5 0L-1-1Z" fill="#fff0aa"/>`).join('')}
 </g>
 <g class="newAnt"><g class="body">${worker}<path d="M-8-6L-4 3" stroke="#9fecd6" stroke-width="5"/><g class="load">${dirt}</g></g></g>
 <g class="egg" fill="#ffebb3" stroke="#bb7a34" stroke-width="1.5">
 <path class="top" d="M-14 0Q-12-24 0-24T14 0L7-6L0 0L-7-6Z"/>
 <path class="bottom" d="M-14 0L-7-6L0 0L7-6L14 0C14 22-14 22-14 0Z"/></g></g>`,
 ).join('')}
 <g class="royal"><ellipse cx="${mid}" cy="265" rx="235" ry="218" fill="url(#pool)"/>
 <path transform="translate(${mid} 260) scale(2)" fill="#ffbd29" stroke="#fff9bd" stroke-width="3" d="M-36 14L-44-24L-15-7L0-38L15-7L44-24L36 14Z"/>
 ${Array.from({ length: 14 }, (_, i) => `<path transform="translate(${mid + Math.cos((i * 3.14) / 7) * 166} ${257 + Math.sin((i * 3.14) / 7) * 126})" d="M-7 0Q0 0 0-13Q0 0 7 0Q0 0 0 13Q0 0-7 0" fill="#ffe79c"/>`).join('')}</g></svg>`;
}
export function createNest(el) {
  let override = false,
    hatchClock = 0,
    demoStart = 0;
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = {
    get matches() {
      return preference.matches && !override;
    },
  };
  let width = 0,
    frame = 0,
    last = 0,
    phase = 0,
    sites = [],
    data,
    active = false,
    celebrate = 0;
  let helpers = [],
    birth = -1,
    birthTime = 0;
  let glow, royal, shaft, descent;
  function layout() {
    if (!active || !el.clientHeight) return;
    const w = Math.round(
      Math.max(420, Math.min(1550, (540 * el.clientWidth) / el.clientHeight)),
    );
    if (w === width) return;
    width = w;
    el.innerHTML = landscape(w);
    sites = [...el.querySelectorAll('.site')].map((node) => ({
      node,
      chips: node.querySelector('.chips'),
      bore: node.querySelector('.bore'),
      room: node.querySelector('.room'),
      goods: [...node.querySelector('.goods').children],
      gem: node.querySelector('.gem'),
      ant: node.querySelector('.runner'),
      load: node.querySelector('.load'),
      path: node.querySelector('.bore path'),
      length: node.querySelector('.bore path').getTotalLength(),
    }));
    helpers = [...el.querySelectorAll('.helper')].map((node) => ({
      node,
      ant: node.querySelector('.newAnt'),
      shine: node.querySelector('.shine'),
      egg: node.querySelector('.egg'),
      load: node.querySelector('.load'),
      top: node.querySelector('.top'),
      bottom: node.querySelector('.bottom'),
    }));
    glow = el.querySelector('#glow');
    royal = el.querySelector('.royal');
    shaft = el.querySelectorAll('.shaft');
    construct();
    move();
  }
  function construct() {
    if (!width) return;
    const { room, fraction, crowns } = data;
    helpers.forEach(({ node }, i) => {
      if (i < data.helpers) node.removeAttribute('display');
      else node.setAttribute('display', 'none');
    });
    const i = Math.min(room, 5);
    const y = 119 + Math.floor(i / 2) * 148 + (i % 2) * 36;
    // Begin near the centre, opening space below as the first chamber grows.
    const shift = room === 0 ? 126 * (1 - fraction) : 0;
    descent = y + shift;
    shaft.forEach((p) =>
      p.setAttribute('stroke-dasharray', descent - 25 + ' 500'),
    );
    glow.setAttribute(
      'cx',
      width / 2 + (i % 2 ? 1 : -1) * width * 0.31 * clamp(fraction * 2 + 0.15),
    );
    glow.setAttribute('cy', descent);

    sites.forEach((s, j) => {
      if (j > room && s.hidden) return;
      s.hidden = j > room;
      s.node.style.display = s.hidden ? 'none' : '';
      if (s.hidden) return;
      const rowY = 119 + Math.floor(j / 2) * 148 + (j % 2) * 36 + shift;
      s.y = rowY;
      s.node.setAttribute('transform', `translate(${width / 2} ${rowY})`);
      const progress = j < room ? 1 : j === room ? fraction : 0;
      s.reach = clamp(0.28 + progress * 1.6);
      s.bore.setAttribute('stroke-dasharray', 100 * s.reach + ' 120');
      s.room.setAttribute(
        'transform',
        'scale(' + clamp((progress - 0.22) * 1.9) + ')',
      );
      s.gem.style.opacity = progress > 0.68 && (j + crowns) % 3 === 1 ? 1 : 0;
      s.ant.style.display = j === i ? '' : 'none';
      s.goods.forEach((item, k) => {
        const amount = clamp((progress - 0.44) / 0.56);
        item.style.opacity = amount >= (k + 1) / s.goods.length ? 1 : 0;
        if (j === 3) {
          item.style.opacity = amount > 0 ? 1 : 0;
          item.style.scale = String(clamp(amount * 1.35 - k * 0.17));
        }
      });
    });
  }
  function move() {
    if (!width) return;
    const t = reduced.matches ? 0.22 : phase;
    sites.forEach((s, j) => {
      if (s.hidden || j !== Math.min(5, data.room)) return;
      const cycle = (t / 5.4 + 0.22) % 1;
      const back = cycle > 0.64,
        digging = cycle > 0.36 && !back;
      const f = back ? (1 - cycle) / 0.36 : clamp(cycle / 0.36);
      const sign = j % 2 ? 1 : -1;
      const pt = s.path.getPointAtLength(
        f * Math.max(4, s.reach * s.length - 11),
      );
      const tilt = digging ? Math.sin(t * 15) * 17 : 0;
      s.ant.setAttribute(
        'transform',
        `translate(${sign * pt.x} ${pt.y + 2 * Math.sin(t * 13)}) scale(${sign * (back ? -1 : 1) * 1.15} 1.15) rotate(${tilt})`,
      );
      s.load.style.opacity = back ? 1 : 0;
      s.chips.style.display = digging ? '' : 'none';
    });
    // Use a separate, unscored actor on the setup screen.
    const preview = data.preview && !reduced.matches && override;
    const previewAge = (hatchClock - demoStart) % 11;
    const demo = helpers[helperLimit];
    if (preview && previewAge < 5.8) demo.node.removeAttribute('display');
    else demo.node.setAttribute('display', 'none');
    // Send the newest recruits along the active branch and spread older ones
    // across the previous tunnels. Carry soil only on the trip home.
    helpers.forEach(({ node, ant, egg, load, top, bottom, shine }, i) => {
      const sample = i === helperLimit;
      if (sample ? !preview || previewAge >= 5.8 : i >= data.helpers) return;
      const branches = Math.min(6, data.room + 1);
      const j = branches - 1 - (sample ? 0 : i % branches);
      const site = sites[j];
      const sign = j % 2 ? 1 : -1;
      const age = sample
        ? previewAge
        : i === birth && !reduced.matches
          ? hatchClock - birthTime
          : 10;
      const burst = clamp((age - 1.35) / 1.1);
      const u = clamp((age - 3.35) / 1.85);
      const travel = u * u * (3 - 2 * u);
      const startY = 268;
      const scale = 1 + (1 - travel) * 2.8;
      const wiggle = age < 1.35 ? Math.sin(age * 19) * 9 : 0;
      const pop = Math.sin(Math.PI * burst);
      shine.style.opacity = (1 - travel) * (0.52 + 0.48 * pop);
      shine.setAttribute(
        'transform',
        `rotate(${Math.min(5, age) * 8}) scale(${0.84 + 0.23 * pop})`,
      );
      if (sample) node.style.opacity = clamp((5.8 - age) / 0.6);
      const cycle = (t / 8 + (i + 0.5) * 0.381966) % 1;
      const back = cycle > 0.5;
      const distance = 1 - Math.abs(2 * cycle - 1);
      const point = site.path.getPointAtLength(
        distance * Math.max(0, site.reach * site.length - 22),
      );
      const y = site.y + point.y + (back ? -10 : 10);
      const x =
        width / 2 +
        sign * point.x * travel -
        sign * Math.min(152, width * 0.19) * (1 - travel);
      node.setAttribute(
        'transform',
        `translate(${x} ${startY + (y - startY) * travel - 30 * Math.sin(Math.PI * travel)}) rotate(${wiggle}) scale(${scale})`,
      );
      egg.style.opacity = 1 - burst;
      top.setAttribute(
        'transform',
        `translate(0 ${-burst * 20}) rotate(${-burst * 36})`,
      );
      bottom.setAttribute('transform', `translate(0 ${burst * 8})`);
      const size = burst * (0.78 + 0.14 * pop);
      ant.setAttribute(
        'transform',
        `translate(0 ${-6 * pop}) scale(${sign * (back ? -1 : 1) * size} ${size})`,
      );
      load.style.opacity = back && travel === 1 ? 1 : 0;
    });
    royal.style.opacity =
      celebrate > 0 ? clamp(Math.min(celebrate, 4 - celebrate) * 2) : 0;
  }
  function animate(now) {
    frame = 0;
    if (now - last >= 40) {
      const delta = Math.min(0.1, (now - last) / 1000);
      phase += delta * data.speed;
      if (data.speed) hatchClock += delta;
      if (override && hatchClock - demoStart >= 5.8) override = false;
      celebrate = Math.max(0, celebrate - delta);
      last = now;
      move();
    }
    schedule();
  }
  function schedule() {
    if (
      active &&
      !frame &&
      !document.hidden &&
      !reduced.matches &&
      (data.speed || celebrate)
    )
      frame = requestAnimationFrame(animate);
  }
  function stop() {
    active = false;
    cancelAnimationFrame(frame);
    frame = 0;
    celebrate = 0;
  }
  new ResizeObserver(layout).observe(el);
  document.addEventListener('visibilitychange', schedule);
  preference.addEventListener('change', () => {
    override = false;
    celebrate = 0;
    move();
    schedule();
  });
  return {
    stop,
    replay() {
      override = true;
      demoStart = hatchClock;
      move();
      schedule();
    },
    show(ms, state, ratio, count = 0) {
      const next = buildState(ms, state, ratio);
      next.population = count;
      next.helpers = Math.min(count, helperLimit);
      next.preview = state === 'preview';
      if (!next.preview || count !== data?.population) override = false;
      if (next.preview && !data?.preview) demoStart = hatchClock;
      if (
        state === 'preview' ||
        !active ||
        reduced.matches ||
        count < data.population
      )
        birth = -1;
      else if (count > data.population) {
        birth = (count - 1) % helperLimit;
        birthTime = hatchClock;
      }
      const changed =
        !active ||
        next.preview !== data.preview ||
        next.level !== data.level ||
        next.fraction !== data.fraction ||
        next.room !== data.room;
      if (
        active &&
        state !== 'preview' &&
        next.crowns > data.crowns &&
        !reduced.matches
      )
        celebrate = 4;
      if (state === 'preview') celebrate = 0;
      data = next;
      active = true;
      if (el.dataset.state !== state) el.dataset.state = state;
      if (el.dataset.speed !== String(data.speed))
        el.dataset.speed = String(data.speed);
      if (!width) layout();
      if (changed) {
        construct();
        if (reduced.matches || !data.speed || next.preview) move();
      }
      schedule();
    },
  };
}
