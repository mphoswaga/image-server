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
const crown =
  '<path d="M-18-12L-24-32L-10-23L0-39L10-23L24-32L18-12Z" fill="#ffcd49" stroke="#ffefa0" stroke-width="3"/>';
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
   <g class="digger"><g class="body">${worker}</g>
    <g class="chips" fill="#e9a759"><circle r="3" cx="21" cy="4"/><circle r="2.5" cx="27" cy="-4"/><circle r="2" cx="24" cy="10"/></g>
   </g>
   <g class="runner"><g class="body">${worker}<g class="load">${dirt}</g></g>
   <text class="zzz" x="-14" y="-25" font-size="19" fill="#fff3c4" font-weight="bold">z Z</text></g>
   </g>`;
    })
    .join('');
  return `<svg viewBox="0 0 ${width} 540" aria-hidden="true">
 <defs>
 <radialGradient id="pool"><stop stop-color="#ffb94c" stop-opacity=".64"/><stop offset="1" stop-color="#ff962c" stop-opacity="0"/></radialGradient>
 <linearGradient id="shade" x2="0" y2="1"><stop stop-color="#271109" stop-opacity="0"/><stop offset="1" stop-color="#130a0b" stop-opacity=".76"/></linearGradient>
 </defs>
 <image href="${asset}living-underground.webp" width="${width}" height="540" preserveAspectRatio="xMidYMid slice"/>
 <rect width="100%" height="100%" fill="url(#shade)"/>
 <path d="M-10 517Q${mid} 498 ${width + 10} 517" fill="none" stroke="#150e0c" stroke-width="56"/>
 <path d="M-10 517Q${mid} 498 ${width + 10} 517" fill="none" stroke="#673917" stroke-width="3"/>
 ${[0, 1, 2]
   .map(
     () => `<g class="forager"><g class="body">${worker}
 <path d="M-2 -13Q-11-43-43-35Q-38-10-2-13" fill="#9fc561" stroke="#446435" stroke-width="2"/>
 <path d="M4-9L-36-31" stroke="#42622c" stroke-width="2"/></g></g>`,
   )
   .join('')}
 <path class="shaft" d="M${mid} 30V470" stroke="#ae6e3c" stroke-width="56" stroke-linecap="round" pathLength="440"/>
 <path class="shaft" d="M${mid} 30V470" stroke="#2d150e" stroke-width="48" stroke-linecap="round" pathLength="440"/>
 <ellipse id="glow" rx="204" ry="145" fill="url(#pool)"/>
 ${sites}
 <g transform="translate(${mid} 38)">
 <image href="${asset}living-chamber.webp" x="-100" y="-48" width="200" height="101"/>
 <image href="${asset}pip-worker.webp" x="-66" y="-51" width="132" height="88"/>
 <g class="crest" transform="translate(64 4) scale(.75)">${crown}</g></g>
 <g class="porter"><g class="body">${worker}<g class="load">${dirt}</g></g></g>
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
 <image href="${asset}queen.webp" x="${mid - 160}" y="142" width="320" height="214"/>
 <g transform="translate(${mid} 156)">${crown}</g>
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
  let foragers, porter, glow, royal, shaft, descent;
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
      digger: node.querySelector('.digger'),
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
    foragers = el.querySelectorAll('.forager');
    porter = el.querySelector('.porter');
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
    el.querySelector('.crest').style.opacity = crowns ? 1 : 0;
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
      const sign = j % 2 ? 1 : -1;
      const tip = s.path.getPointAtLength(s.reach * s.length);
      s.digger.style.display = j === room ? '' : 'none';
      s.digger.setAttribute(
        'transform',
        `translate(${sign * tip.x} ${tip.y}) scale(${sign * 0.9} .9)`,
      );
      s.bore.setAttribute('stroke-dasharray', 100 * s.reach + ' 120');
      s.room.setAttribute(
        'transform',
        'scale(' + clamp((progress - 0.22) * 1.9) + ')',
      );
      s.gem.style.opacity = progress > 0.68 && (j + crowns) % 3 === 1 ? 1 : 0;
      s.ant.style.visibility = s.reach ? 'visible' : 'hidden';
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
      if (s.hidden) return;
      const u = (t / (4 + j * 0.3) + 0.17 + j * 0.23) % 1;
      const back = u > 0.5,
        sign = j % 2 ? 1 : -1;
      const point = s.path.getPointAtLength(
        (1 - Math.abs(2 * u - 1)) *
          Math.max(0, s.reach * s.length - (j === data.room ? 35 : 0)),
      );
      const bob = Math.sin(t * 14 + j) * 1.4;
      s.ant.setAttribute(
        'transform',
        `translate(${sign * point.x} ${point.y + bob}) scale(${sign * (back ? -1 : 1) * 0.84} .84)`,
      );
      s.load.style.opacity = back ? 1 : 0;
    });
    // Use a separate, unscored actor on the setup screen.
    const preview = data.preview && !reduced.matches;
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
    foragers.forEach((ant, i) => {
      const f = (t / 20 + i * 0.33 + 0.1) % 1;
      ant.setAttribute(
        'transform',
        `translate(${f * (width + 110) - 55} ${504 - 38 * f * (1 - f) + Math.sin(t * 11 + i) * 1.6})`,
      );
    });
    const u = (t / 5 + 0.65) % 1;
    porter.setAttribute(
      'transform',
      `translate(${width / 2} ${68 + (descent - 68) * (1 - Math.abs(2 * u - 1))}) rotate(${u > 0.5 ? -90 : 90}) scale(.76)`,
    );
    porter.querySelector('.load').style.opacity = u > 0.5 ? 1 : 0;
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
      next.helpers = count;
      next.preview = state === 'preview';
      if (!next.preview) override = false;
      if (next.preview && !data?.preview) demoStart = hatchClock;
      if (
        state === 'preview' ||
        !active ||
        reduced.matches ||
        count < data.helpers
      )
        birth = -1;
      else if (count > data.helpers) {
        birth = count - 1;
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
