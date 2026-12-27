import { cast, art, matureArt } from './class-cup-art.mjs';
import { growth, helperLimit, settlement } from './class-cup-growth.mjs';
import {
  ecosystemBackdrop,
  ecosystemWildlife,
  createEcosystem,
  colonyView,
  queenRank,
  workerRank,
  antSprite,
  natureSprite,
  setAntFrame,
} from './class-cup-ecosystem.mjs?v=96145322';
const clamp = (x) => Math.max(0, Math.min(1, x));
// Only instantiate the layered puppet for the digger and close-up hatch.
// Distant workers use the same original artwork with a single image draw.
const { defs, worker, queen } = cast('nest');
const sprite = worker.replace('#nest-pip', '#nest-worker');
function pose(node, animated) {
  const ref = animated ? '#nest-pip' : '#nest-worker';
  if (node.getAttribute('href') !== ref) node.setAttribute('href', ref);
}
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
  '<path fill="#c58242" stroke="#5d3019" stroke-width="2" d="M-18-10L-22-16L-13-24L-4-23L-2-15L-10-10Z"/>';

// Only constant artwork and numeric coordinates are inserted into the SVG.
function landscape(width, mature) {
  const mid = width / 2,
    span = width * 0.31,
    size = Math.min(1.18, width / 730);
  const sites = (mature ? matureArt : art)
    .map((contents, i) => {
      const sign = i % 2 ? 1 : -1;
      const y = 119 + Math.floor(i / 2) * 148 + (i % 2) * 36;
      const route = `M0 0 Q${span * 0.38} -30 ${span * 0.63} -6 T${span} 0`;
      return `<g class="site" transform="translate(${mid} ${y})">
   <g transform="scale(${sign} 1)">
    <path d="${route}" fill="none" stroke="#ffdda0" stroke-dasharray="2 12" stroke-linecap="round" stroke-width="3" opacity=".32"/>
    <g class="bore" fill="none" stroke-linecap="round">
     <path d="${route}" pathLength="100" stroke="#ba7843" stroke-width="46"/>
     <path d="${route}" pathLength="100" stroke="url(#eco-earth)" stroke-width="40"/>
     <path d="${route}" pathLength="100" stroke="url(#eco-tunnel-shadow)" stroke-width="37"/>
     <path d="${route}" pathLength="100" stroke="#82411c" stroke-width="6" transform="translate(0 13)"/>
    </g>
   </g>
   <g transform="translate(${sign * span} 0) scale(${size})">
   <g class="room"><image href="${asset}living-chamber.webp" x="-135" y="-68" width="270" height="136"/>
   <g class="goods">${!mature && i === 0 ? `<g>${natureSprite(2, 1, -38, -33, 76)}</g>` : !mature && i === 3 ? [-42, 0, 42].map((x, j) => `<g>${natureSprite(j === 1 ? 1 : 0, 1, x - 25, -40, 50)}</g>`).join('') : contents}</g></g>
   <g class="gem" transform="translate(${-sign * 99} -34) scale(.8)">${crystal}</g>
   </g>
   <g class="runner"><g class="body"><g class="ant-puppet">${sprite}</g>${antSprite()}<g class="load">${dirt}</g></g>
   <g class="chips" fill="#ffcc68"><circle r="3" cx="24" cy="4"/><circle r="2.5" cx="27" cy="-4"/><circle r="2" cx="24" cy="10"/></g>
   <text class="zzz" x="-14" y="-25" font-size="19" fill="#fff3c4" font-weight="bold">z Z</text></g>
   </g>`;
    })
    .join('');
  return `<svg viewBox="0 0 ${width} 540" aria-hidden="true">
 ${defs}
 <defs>
 <radialGradient id="pool"><stop stop-color="#ffb94c" stop-opacity=".64"/><stop offset="1" stop-color="#ff962c" stop-opacity="0"/></radialGradient>
 <linearGradient id="shade" x2="0" y2="1"><stop stop-color="#271109" stop-opacity="0"/><stop offset="1" stop-color="#130a0b" stop-opacity=".76"/></linearGradient>
 </defs>
 ${ecosystemBackdrop()}
 <g class="ant-world" transform="translate(144 130) scale(.7)">
 <g class="guard-road"><path d="M160 517Q${mid} 498 ${width - 160} 517" fill="none" stroke="url(#eco-earth)" stroke-width="52" stroke-linecap="round"/><path d="M160 517Q${mid} 498 ${width - 160} 517" fill="none" stroke="url(#eco-tunnel-shadow)" stroke-width="46" stroke-linecap="round"/></g>
 ${Array.from({ length: 16 }, (_, i) => `<circle class="mote" cx="${(i * 137 + 43) % width}" cy="${(i * 83 + 77) % 460}" r="${1.4 + (i % 3)}" fill="#ffdb75" opacity=".5"/>`).join('')}
 <path class="shaft" d="M${mid} 30V470" stroke="#ae6e3c" stroke-width="56" stroke-linecap="round" pathLength="440"/>
 <path class="shaft" d="M${mid} 30V470" stroke="url(#eco-earth)" stroke-width="48" stroke-linecap="round" pathLength="440"/>
 <path class="shaft" d="M${mid} 30V470" stroke="url(#eco-tunnel-shadow)" stroke-width="43" stroke-linecap="round" pathLength="440"/>
 <ellipse id="glow" rx="204" ry="145" fill="url(#pool)"/>
 ${sites}
 <g class="skyline"></g>
 <g class="patrol">${[-1, 1].map((sign) => `<g transform="translate(${mid} 505) scale(${sign} 1)"><image class="guard" href="${asset}guardian.webp" x="0" y="-36" width="94" height="62"/></g>`).join('')}</g>
 <g class="weather"></g>
 <g class="queen-chamber" transform="translate(${mid} 58)">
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
 <g class="newAnt"><g class="body"><g class="ant-puppet">${sprite}</g>${antSprite()}<g class="load">${dirt}</g></g></g>
 <g class="egg" fill="#ffebb3" stroke="#bb7a34" stroke-width="1.5">
 <path class="top" d="M-14 0Q-12-24 0-24T14 0L7-6L0 0L-7-6Z"/>
 <path class="bottom" d="M-14 0L-7-6L0 0L7-6L14 0C14 22-14 22-14 0Z"/></g></g>`,
 ).join('')}
 <g class="royal"><ellipse cx="${mid}" cy="265" rx="235" ry="218" fill="url(#pool)"/>
 <path transform="translate(${mid} 260) scale(2)" fill="#ffbd29" stroke="#fff9bd" stroke-width="3" d="M-36 14L-44-24L-15-7L0-38L15-7L44-24L36 14Z"/>
 ${Array.from({ length: 14 }, (_, i) => `<path transform="translate(${mid + Math.cos((i * 3.14) / 7) * 166} ${257 + Math.sin((i * 3.14) / 7) * 126})" d="M-7 0Q0 0 0-13Q0 0 7 0Q0 0 0 13Q0 0-7 0" fill="#ffe79c"/>`).join('')}</g></g>
 ${ecosystemWildlife()}</svg>`;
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
  let glow, royal, shaft, descent, eco, world, queenChamber;
  function layout() {
    if (!active || !el.clientHeight) return;
    const w = 960;
    if (w === width) return;
    width = w;
    el.innerHTML = landscape(w, data.mature);
    const scene = el.querySelector('svg');
    eco = createEcosystem(scene);
    world = scene.querySelector('.ant-world');
    queenChamber = scene.querySelector('.queen-chamber');
    decor = null;
    // All six mirrored tunnels follow the same curve. Sample it once per
    // resize so movement does not trigger SVG layout after each DOM write.
    const curve = el.querySelector('.bore path');
    const length = curve.getTotalLength();
    const points = Array.from({ length: 129 }, (_, i) =>
      curve.getPointAtLength((length * i) / 128),
    );
    const path = {
      getPointAtLength(d) {
        const index = clamp(d / length) * 128;
        const i = Math.min(127, Math.floor(index)),
          f = index - i;
        const a = points[i],
          b = points[i + 1];
        return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      },
    };
    sites = [...el.querySelectorAll('.site')].map((node) => ({
      node,
      chips: node.querySelector('.chips'),
      bore: node.querySelector('.bore'),
      room: node.querySelector('.room'),
      goods: [...node.querySelector('.goods').children],
      gem: node.querySelector('.gem'),
      ant: node.querySelector('.runner'),
      load: node.querySelector('.load'),
      path,
      length,
      actor: node.querySelector('.runner use'),
      task: node.querySelector('.ant-task'),
      puppet: node.querySelector('.ant-puppet'),
    }));
    helpers = [...el.querySelectorAll('.helper')].map((node) => ({
      node,
      ant: node.querySelector('.newAnt'),
      actor: node.querySelector('.newAnt use'),
      task: node.querySelector('.ant-task'),
      puppet: node.querySelector('.ant-puppet'),
      shine: node.querySelector('.shine'),
      egg: node.querySelector('.egg'),
      load: node.querySelector('.load'),
      top: node.querySelector('.top'),
      bottom: node.querySelector('.bottom'),
    }));
    helpers.forEach(({ load }, i) => {
      load.innerHTML = [
        '<ellipse cy="-17" rx="12" ry="8" fill="#ffc34b" stroke="#9a5226" stroke-width="2"/>',
        '<path d="M-20-9Q-25-35 15-27Q12-5-20-9" fill="#91ca51" stroke="#325421" stroke-width="2"/>',
        '<path d="M-22-11L15-24M-8-16L-1-28" stroke="#e0a363" stroke-width="6"/>',
      ][i % 3];
    });
    glow = el.querySelector('#glow');
    royal = el.querySelector('.royal');
    shaft = el.querySelectorAll('.shaft');
    eco.set(data.eco, !reduced.matches, data.preview, antNode);
    construct();
    move();
  }
  function antNode(rank) {
    if (rank === queenRank) return queenChamber?.querySelector('use');
    if (rank === workerRank) return sites[Math.min(5, data.room)]?.ant;
    return helpers[rank - workerRank - 1]?.ant;
  }
  function worldVisibility() {
    const demo = data.preview && override;
    world.style.opacity =
      data.eco.rank >= queenRank || demo
        ? '1'
        : eco.hasDepartures()
          ? '.53'
          : '0';
    world.style.visibility =
      data.eco.rank >= queenRank || demo || eco.hasDepartures()
        ? 'visible'
        : 'hidden';
    queenChamber.style.display =
      data.eco.rank >= queenRank || demo ? '' : 'none';
    world.querySelector('.guard-road').style.visibility =
      data.eco.rank >= workerRank ? 'visible' : 'hidden';
    world.querySelector('.patrol').style.visibility =
      data.eco.rank >= workerRank ? 'visible' : 'hidden';
  }
  let decor;
  function decorate() {
    const v = data.village;
    const key = [v.tier, v.guards, v.event, data.crowns].join('/');
    if (decor === key) return;
    decor = key;
    const count = Math.min(data.crowns, Math.floor(width / 44));
    el.querySelector('.skyline').innerHTML = Array.from(
      { length: count },
      (_, i) => {
        const h = 20 + ((i * 13) % 25) + Math.min(30, data.crowns);
        return `<g transform="translate(${width / 2 + (i % 2 ? -1 : 1) * (Math.floor(i / 2) * 42 + 23)} 536)">
        <rect x="-17" y="-${h}" width="34" height="${h}" fill="${v.color}" stroke="#553021" stroke-width="3"/>
        <path d="M-21 -${h}l21 -15 21 15Z" fill="#53936a" stroke="#2c4839" stroke-width="2"/>
        <path d="M-10 -${h - 8}h7m6 0h7" stroke="#fff2a6" stroke-width="8"/></g>`;
      },
    ).join('');
    el.querySelector('.patrol').style.display = v.guards ? '' : 'none';
    el.querySelector('.guard-road').style.display = v.guards ? '' : 'none';
    el.querySelectorAll('.guard')[1].style.display = v.guards > 1 ? '' : 'none';
    el.querySelectorAll('.bore path:first-child,.shaft:first-of-type').forEach(
      (w) => {
        w.setAttribute('stroke', v.color);
        w.setAttribute(
          'stroke-width',
          (w.classList.contains('shaft') ? 56 : 46) + v.tier * 3,
        );
      },
    );
    el.querySelectorAll('.room image:first-child').forEach((w) => {
      w.style.filter = v.tier ? 'drop-shadow(0 2px 2px ' + v.color + ')' : '';
    });
    const kind = v.event.startsWith('Rain')
      ? 'rain'
      : v.event.startsWith('Golden')
        ? 'gold'
        : 'flies';
    el.querySelector('.weather').innerHTML = !v.event
      ? ''
      : Array.from(
          { length: 20 },
          (_, i) =>
            `<g transform="translate(${(i * 137 + 30) % width} ${(i * 71) % 490})"><ellipse class="${kind}" style="animation-delay:-${i * 0.37}s" rx="${kind === 'rain' ? 1.5 : 4}" ry="${kind === 'rain' ? 12 : 6}" fill="${kind === 'rain' ? '#b0ebff' : kind === 'gold' ? '#ffbf39' : '#edff8b'}"/></g>`,
        ).join('');
  }
  function construct() {
    if (!width) return;
    decorate();
    worldVisibility();
    const { room, fraction, crowns } = data;
    helpers.forEach(({ node }, i) => {
      if (i < data.visibleHelpers) node.removeAttribute('display');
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
      pose(s.actor, j === i);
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
      s.ant.style.display =
        j === i && data.eco.rank >= workerRank ? '' : 'none';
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
      s.load.style.opacity = 0;
      s.puppet.style.display = 'none';
      setAntFrame(s.task, digging ? 4 : back ? 5 : Math.floor(t * 6) % 2);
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
    helpers.forEach(
      (
        { node, actor, ant, egg, load, top, bottom, shine, task, puppet },
        i,
      ) => {
        const sample = i === helperLimit;
        if (sample ? !preview || previewAge >= 5.8 : i >= data.visibleHelpers)
          return;
        const branches = Math.min(6, data.room + 1);
        const j = branches - 1 - (sample ? 0 : i % branches);
        const site = sites[j];
        const sign = j % 2 ? 1 : -1;
        const age = sample
          ? previewAge
          : i === birth && !reduced.matches
            ? hatchClock - birthTime
            : 10;
        pose(actor, age < 5);
        const burst = clamp((age - 1.35) / 1.1);
        const u = clamp((age - 3.35) / 1.85);
        const travel = u * u * (3 - 2 * u);
        const startY = 268;
        const scale = 1 + (1 - travel) * (sample ? 4.7 : 3.2);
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
        const young = age < 5.2;
        puppet.style.display = young ? '' : 'none';
        task.style.display = young ? 'none' : '';
        setAntFrame(task, back ? [5, 6, 7][i % 3] : Math.floor(t * 6 + i) % 2);
        load.style.opacity = 0;
      },
    );
    worldVisibility();
    eco.render(performance.now(), data.village.event);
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
      (data.speed || celebrate || data.eco.rank > 0 || eco?.animating())
    )
      frame = requestAnimationFrame(animate);
  }
  function stop() {
    active = false;
    cancelAnimationFrame(frame);
    frame = 0;
    celebrate = 0;
    eco?.reset();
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
    show(ms, state, ratio, count = 0, quiet = 0, response = null) {
      const next = buildState(ms, state, ratio);
      next.village = settlement(ms, quiet);
      next.mature = next.level - next.room >= 6;
      if (next.mature !== data?.mature) width = 0;
      next.population = count;
      next.helpers = Math.min(count, helperLimit);
      next.eco = response || colonyView(ms, count);
      next.visibleHelpers = Math.max(
        0,
        Math.min(next.helpers, next.eco.rank - workerRank),
      );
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
        next.room !== data.room ||
        next.eco.rank !== data.eco.rank;
      if (
        active &&
        state !== 'preview' &&
        next.crowns > data.crowns &&
        !reduced.matches
      )
        celebrate = 4;
      if (state === 'preview') celebrate = 0;
      // Capture the animals' last visible positions before hiding them.
      if (width && eco)
        eco.set(
          next.eco,
          !reduced.matches,
          next.preview,
          antNode,
          next.eco.rank < workerRank && data.eco.rank >= workerRank
            ? [...world.querySelectorAll('.guard')].filter(
                (g) =>
                  g.getBoundingClientRect().width &&
                  g.getBoundingClientRect().height &&
                  getComputedStyle(g).visibility === 'visible',
              )
            : [],
        );
      data = next;
      el.dataset.ecoRank = String(next.eco.rank);
      active = true;
      if (el.dataset.state !== state) el.dataset.state = state;
      if (el.dataset.speed !== String(data.speed))
        el.dataset.speed = String(data.speed);
      if (!width) layout();
      if (changed) {
        construct();
        if (reduced.matches || !data.speed || next.preview) move();
      }
      if (reduced.matches) move();
      schedule();
    },
  };
}
