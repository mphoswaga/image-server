import { helperLimit } from './class-cup-growth.mjs';

const clamp = (x) => Math.max(0, Math.min(1, x));
const assets = '/assets/colonyquest/ecosystem/';
export const colonyArrivals = [
  [0, 'Dry earth'],
  [10000, 'Water'],
  [15000, 'Earthworm'],
  [20000, 'Woodlouse'],
  [25000, 'Millipede'],
  [30000, 'Beetle'],
  [35000, 'Glowworm'],
  [40000, 'Mole'],
  [45000, 'Mushrooms'],
  [50000, 'Queen and worker'],
];
export const queenRank = 9,
  workerRank = 10;

export function colonyRestoration(work) {
  const i = colonyArrivals.findIndex(([at]) => at > work);
  if (i < 0) return null;
  const [at, name] = colonyArrivals[i],
    [since, current] = colonyArrivals[i - 1];
  return {
    name,
    current,
    remaining: Math.ceil((at - work) / 1000),
    fraction: clamp((work - since) / (at - since)),
  };
}
export function colonyRank(work, helpers = 0) {
  if (work >= 50000) return workerRank + Math.min(helpers, helperLimit);
  return Math.max(0, colonyArrivals.findIndex(([at]) => at > work) - 1);
}

export function colonyView(work, helpers = 0) {
  const rank = colonyRank(work, helpers);
  return {
    rank,
    wet: rank >= 1 ? clamp((work - 10000) / 4200) : 0,
    missing: false,
    message: '',
  };
}

// Only an in-round visual limit. Saved construction and score are never changed.
export function colonyResponse() {
  let limit = Infinity,
    last,
    noise = false,
    elapsed = 0,
    quiet = 0,
    step = 0,
    initial = 0,
    drain = 1;
  return (now, input, target, work, helpers) => {
    const earned = colonyView(work, helpers);
    let dt = now - last;
    last = now;
    if (!Number.isFinite(input) || !Number.isFinite(dt) || dt < 0 || dt > 300) {
      quiet = 0;
      dt = 0;
    }
    const loud = Number.isFinite(input) && input >= target;
    if (loud) {
      if (!noise) {
        initial = Math.min(earned.rank, limit);
        elapsed = step = 0;
        noise = true;
        if (initial >= 2) limit = initial - 1;
        else if (initial === 1) limit = 1;
      } else if (!quiet) elapsed += dt;
      quiet = 0;
      const next = Math.floor(elapsed / 5000);
      if (next > step) {
        step = next;
        const before = limit;
        // Match Honey Kingdom: first two workers leave individually; a large
        // colony then evacuates in a staggered line, queen last.
        if (initial >= 11 && step === 2) limit = 8;
        else if (initial > 0) limit = Math.max(0, limit - 1);
        if (limit === 0 && before !== 0) drain = 1;
      }
      if (limit === 0) drain = Math.max(0, drain - dt / 5000);
    } else if (Number.isFinite(input)) {
      quiet += dt;
      if (quiet >= 1000) noise = false;
      if (limit !== Infinity && quiet >= 15000) {
        limit++;
        drain = 1;
        if (limit >= earned.rank) limit = Infinity;
        quiet = 10000;
      }
    }
    const rank = Math.min(earned.rank, limit),
      missing = limit !== Infinity;
    return {
      rank,
      wet: missing
        ? rank >= 1
          ? Math.max(earned.wet, 0.92)
          : Math.min(drain, earned.wet)
        : earned.wet,
      missing,
      message: !missing
        ? ''
        : !Number.isFinite(input)
          ? 'Waiting for sound'
          : loud
            ? rank === 0
              ? 'Earth drying'
              : 'Wildlife retreating'
            : 'Return in ' + Math.ceil((15000 - quiet) / 1000) + 's',
    };
  };
}

const sheets = {
  worm: 'worm-woodlouse-poses',
  millipede: 'millipede-beetle-poses',
  mole: 'mole-glowworm-poses',
  ant: 'ant-worker-activities',
  prop: 'underground-nature-props',
};
const ns = 'http://www.w3.org/2000/svg';
// Full atlas stays cached; the nested SVG crops an equal cell at native resolution.
function atlas(sheet, c, r, x, y, size, cls = '') {
  return `<svg class="${cls}" x="${x}" y="${y}" width="${size}" height="${size}" viewBox="${100 * c} ${100 * r} 100 100" overflow="hidden"><use href="#eco-${sheet}"/></svg>`;
}
export function natureSprite(c, r, x, y, size, cls = '') {
  return atlas('prop', c, r, x, y, size, cls);
}
export function antSprite(cls = 'ant-task') {
  return atlas('ant', 0, 0, -38, -43, 76, cls);
}
export function setAntFrame(node, frame) {
  const view = `${(frame % 4) * 100} ${Math.floor(frame / 4) * 100} 100 100`;
  if (node.getAttribute('viewBox') !== view) node.setAttribute('viewBox', view);
}
const creatures = [
  {
    rank: 2,
    name: 'Earthworm',
    sheet: 'worm',
    row: 0,
    size: 105,
    d: 'M48 253 Q80 227 118 245 T176 257',
    escape: [-68, 250],
    period: 8.2,
    depth: 18,
    soil: true,
  },
  {
    rank: 3,
    name: 'Woodlouse',
    sheet: 'worm',
    row: 1,
    size: 80,
    d: 'M41 170 Q76 156 116 179 T170 170',
    escape: [-60, 174],
    period: 11.5,
    depth: 17,
  },
  {
    rank: 4,
    name: 'Millipede',
    sheet: 'millipede',
    row: 0,
    size: 100,
    d: 'M911 231 Q890 208 850 238 T790 222',
    escape: [1028, 228],
    period: 10.4,
    depth: 17,
  },
  {
    rank: 5,
    name: 'Beetle',
    sheet: 'millipede',
    row: 1,
    size: 82,
    d: 'M916 331 Q890 306 854 337 T790 319',
    escape: [1020, 328],
    period: 9.8,
    depth: 20,
  },
  {
    rank: 6,
    name: 'Glowworm',
    sheet: 'mole',
    row: 1,
    size: 84,
    d: 'M39 380 Q70 348 110 372 T165 380',
    escape: [-63, 378],
    period: 13.6,
    depth: 16,
    glow: true,
  },
  {
    rank: 7,
    name: 'Mole',
    sheet: 'mole',
    row: 0,
    size: 125,
    d: 'M898 465 Q868 445 839 472 T782 469',
    escape: [1040, 467],
    period: 15.5,
    depth: 31,
    soil: true,
  },
];
const props = [
  // Each entry is an independent prop rooted to a point.
  [0, 0, 38, 113, 70, 'dry'],
  [0, 0, 720, 113, 60, 'dry'],
  [1, 0, 38, 115, 70, 'wet sway'],
  [1, 0, 720, 115, 66, 'wet sway'],
  [2, 0, 70, 169, 122, 'wet roots'],
  [3, 0, 903, 173, 120, 'wet roots'],
  [2, 1, 150, 145, 49, 'wet'],
  [3, 1, 45, 415, 65, 'wet'],
  [0, 1, 122, 204, 66, 'fungus'],
  [1, 1, 124, 427, 78, 'fungus luminous'],
  [0, 1, 846, 401, 67, 'fungus'],
  [0, 2, 89, 484, 158, 'pool'],
  [2, 2, 825, 495, 80, 'wet'],
  [3, 2, 220, 511, 78, 'wet'],
];
function propMarkup([c, r, x, y, size, kind]) {
  return `<g class="eco-prop ${kind}" transform="translate(${x} ${y})"><g class="prop-art">${atlas('prop', c, r, -size / 2, -size * 0.65, size)}</g></g>`;
}
export function ecosystemBackdrop() {
  return `<defs>
    ${Object.entries(sheets)
      .map(
        ([key, file]) =>
          `<image id="eco-${key}" href="${assets + file}.webp" width="400" height="${key === 'prop' ? 300 : 200}"/>`,
      )
      .join('')}
    <pattern id="eco-earth" width="280" height="187" patternUnits="userSpaceOnUse"><image href="/assets/colonyquest/living-underground.webp" width="280" height="187"/></pattern>
    <linearGradient id="eco-tunnel-shadow" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#1a0e08" stop-opacity=".86"/><stop offset=".45" stop-color="#2e160a" stop-opacity=".74"/><stop offset=".85" stop-color="#482310" stop-opacity=".47"/><stop offset="1" stop-color="#d08c4e" stop-opacity=".32"/></linearGradient>
    <radialGradient id="eco-glow"><stop stop-color="#edff91" stop-opacity=".57"/><stop offset="1" stop-color="#e5ff7d" stop-opacity="0"/></radialGradient>
    <radialGradient id="eco-amber"><stop stop-color="#fddd8b" stop-opacity=".24"/><stop offset="1" stop-color="#fddd8b" stop-opacity="0"/></radialGradient>
  </defs>
  <image href="${assets}dry-underground.webp" width="960" height="540" preserveAspectRatio="none"/>
  <image class="eco-fertile" href="${assets}restored-underground.webp" width="960" height="540" preserveAspectRatio="none" opacity="0"/>
  <g class="eco-rain" display="none" stroke="#d2efff" stroke-width="1.5" stroke-linecap="round" opacity=".65">${Array.from({ length: 30 }, (_, i) => `<path data-i="${i}" d="M0 0l-8 15"/>`).join('')}</g>
  <g class="eco-nature">${props.map(propMarkup).join('')}
    <g class="eco-ripples" transform="translate(89 485)" fill="none" stroke="#aaf4f1" opacity="0">${[0, 1, 2].map((i) => `<ellipse class="eco-ripple" rx="18" ry="6" opacity=".5" data-offset="${i}"/>`).join('')}</g>
    <g class="eco-drips">${Array.from({ length: 7 }, (_, i) => `<g class="eco-drip" data-i="${i}">${atlas('prop', 1, 2, -7, -7, 14)}</g>`).join('')}</g>
  </g>
  <g class="eco-tunnels">
    ${creatures
      .map(
        (c) => `<g class="eco-tunnel" data-rank="${c.rank}" opacity="0">
      <path class="eco-route" d="${c.d}" fill="none" stroke="#8b4b28" stroke-width="${c.depth * 2 + 9}" stroke-linecap="round"/>
      <path d="${c.d}" fill="none" stroke="url(#eco-earth)" stroke-width="${c.depth * 2 + 4}" stroke-linecap="round"/>
      <path d="${c.d}" fill="none" stroke="url(#eco-tunnel-shadow)" stroke-width="${c.depth * 2}" stroke-linecap="round"/>
      <path d="${c.d}" fill="none" stroke="#ac6a37" stroke-width="2" stroke-dasharray="7 4 10 6" stroke-linecap="round" transform="translate(0 ${c.depth - 4})" opacity=".9"/>
    </g>`,
      )
      .join('')}
  </g>`;
}
export function ecosystemWildlife() {
  return `<g class="eco-wildlife">${creatures
    .map(
      (
        c,
      ) => `<g class="eco-creature" data-rank="${c.rank}" data-name="${c.name}" aria-hidden="true" display="none">
    ${c.glow ? '<circle class="eco-halo" r="56" fill="url(#eco-glow)"/>' : ''}
    <ellipse cy="10" rx="${c.size * 0.3}" ry="4" fill="#211108" opacity=".42"/>
    <g class="eco-facing">${atlas(c.sheet, 0, c.row, -c.size / 2, -c.size * 0.6, c.size, 'eco-animal-pose')}</g>
    ${c.soil ? `<g class="eco-dirt" fill="#d59c65">${[0, 1, 2, 3].map((i) => `<circle r="${2 + (i % 2)}" cx="0" cy="0"/>`).join('')}</g>` : ''}
    </g>`,
    )
    .join('')}
  </g><g class="eco-departures" aria-hidden="true"></g>`;
}
const ease = (x) => x * x * (3 - 2 * x);
function sample(path, u) {
  return path.getPointAtLength(path.getTotalLength() * clamp(u));
}
function add(parent, tag, attrs = {}) {
  const el = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  parent.append(el);
  return el;
}
function badge(parent, size) {
  const marker = add(parent, 'g', {
    class: 'eco-startled',
    transform: `translate(0 ${-size * 0.51})`,
  });
  add(marker, 'circle', {
    r: 19,
    fill: '#ffde49',
    stroke: '#fff7cf',
    'stroke-width': 2,
  });
  const mark = add(marker, 'text', {
    'text-anchor': 'middle',
    y: 10,
    fill: '#542407',
    'font-size': 31,
    'font-weight': 1000,
    'font-family': 'system-ui',
  });
  mark.textContent = '!';
  return marker;
}
export function createEcosystem(svg) {
  const fertile = svg.querySelector('.eco-fertile');
  const propNodes = [...svg.querySelectorAll('.eco-prop')];
  const ripples = svg.querySelector('.eco-ripples');
  const drops = [...svg.querySelectorAll('.eco-drip')];
  const rain = svg.querySelector('.eco-rain');
  const layer = svg.querySelector('.eco-departures');
  const animals = creatures.map((c) => {
    const node = svg.querySelector(`.eco-creature[data-rank="${c.rank}"]`);
    const tunnel = svg.querySelector(`.eco-tunnel[data-rank="${c.rank}"]`);
    const route = tunnel.querySelector('.eco-route');
    // Sample once. Animation never forces layout on live frames.
    const points = Array.from({ length: 81 }, (_, i) => sample(route, i / 80));
    return {
      ...c,
      node,
      tunnel,
      points,
      face: node.querySelector('.eco-facing'),
      sprite: node.querySelector('.eco-animal-pose'),
      particles: [...node.querySelectorAll('.eco-dirt circle')],
      x: 0,
      y: 0,
      dir: 1,
      visible: false,
      arrived: 0,
    };
  });
  let view = { rank: 0, wet: 0 },
    motion = true,
    exits = [],
    prior,
    wet = 0,
    lastTime = 0,
    vegetation = 0;
  function coordinate(node) {
    if (!node || !node.getScreenCTM()) return null;
    const box = node.getBBox(),
      matrix = svg.getScreenCTM()?.inverse();
    if (!matrix || !box.width || !box.height) return null;
    const p = svg.createSVGPoint();
    p.x = box.x + box.width / 2;
    p.y = box.y + box.height / 2;
    const loc = p.matrixTransform(node.getScreenCTM()).matrixTransform(matrix);
    return [loc.x, loc.y];
  }
  function flyOut({
    x,
    y,
    size,
    sheet,
    row,
    rank,
    dir,
    escape,
    delay = 0,
    queen = false,
    guard = false,
  }) {
    const node = add(layer, 'g', {
      class: 'eco-escape',
      'data-rank': rank,
      transform: `translate(${x} ${y})`,
    });
    let sprite;
    if (queen || guard) {
      sprite = add(node, 'image', {
        href: guard
          ? '/assets/colonyquest/guardian.webp'
          : '/assets/colonyquest/queen.webp',
        x: -size / 2,
        y: -size * 0.52,
        width: size,
        height: size * 0.74,
      });
    } else {
      node.insertAdjacentHTML(
        'beforeend',
        atlas(sheet, 2, row, -size / 2, -size * 0.6, size, 'eco-escape-pose'),
      );
      sprite = node.lastElementChild;
    }
    const mark = badge(node, size);
    exits.push({
      node,
      sprite,
      mark,
      x,
      y,
      size,
      sheet,
      row,
      rank,
      dir,
      escape,
      start: performance.now() + delay,
      queen,
      guard,
    });
  }
  function departWild(a) {
    if (!a.visible) return;
    flyOut({ ...a, escape: a.escape });
    a.visible = false;
    a.node.setAttribute('display', 'none');
  }
  function departAnt(rank, node, delay = 0, guard = false) {
    const point = coordinate(node);
    if (!point) return;
    const queen = rank === queenRank;
    flyOut({
      x: point[0],
      y: point[1],
      size: queen ? 120 : 74,
      sheet: 'ant',
      row: 0,
      rank,
      dir: 1,
      escape: [480, 618],
      delay,
      queen,
      guard,
    });
  }
  function set(
    next,
    allowMotion,
    preview = false,
    antNode = () => null,
    guardNodes = [],
  ) {
    motion = allowMotion;
    view = next;
    const now = performance.now();
    if (prior !== undefined && next.rank < prior && next.missing && !preview) {
      let order = 0;
      if (prior >= workerRank && next.rank < workerRank)
        for (const node of guardNodes)
          departAnt(workerRank, node, Math.min(2400, order++ * 125), true);
      for (let rank = prior; rank > next.rank; rank--) {
        if (rank >= queenRank)
          departAnt(rank, antNode(rank), Math.min(2400, order++ * 125));
        else {
          const a = animals.find((a) => a.rank === rank);
          if (a) departWild(a);
        }
      }
    }
    for (const a of animals) {
      const visible = next.rank >= a.rank;
      if (visible && !a.visible) a.arrived = now;
      a.visible = visible;
      a.node.setAttribute('display', visible ? 'inline' : 'none');
    }
    if (prior === undefined) {
      wet = next.wet;
      vegetation = +(next.rank >= 8);
    }
    prior = next.rank;
  }
  function render(now = performance.now(), weather = '') {
    const dt = lastTime ? Math.min(0.12, (now - lastTime) / 1000) : 0;
    lastTime = now;
    const t = motion ? now / 1000 : 0;
    wet = motion
      ? wet +
        Math.sign(view.wet - wet) *
          Math.min(Math.abs(view.wet - wet), dt * 0.62)
      : view.wet;
    if (!lastTime || Math.abs(wet - view.wet) < 0.005) wet = view.wet;
    const target = +(view.rank >= 8);
    vegetation = motion
      ? vegetation +
        Math.sign(target - vegetation) *
          Math.min(Math.abs(target - vegetation), dt * 0.8)
      : target;
    fertile.setAttribute('opacity', wet.toFixed(3));
    const raining = wet > 0.5 && weather.startsWith('Rain');
    rain.setAttribute('display', raining ? 'inline' : 'none');
    if (raining)
      for (const [i, drop] of [...rain.children].entries()) {
        const u = (t * 0.95 + i * 0.137) % 1;
        drop.setAttribute(
          'transform',
          `translate(${((i * 137 + 65) % 960) + u * 35} ${u * 108})`,
        );
        drop.setAttribute('opacity', Math.sin(Math.PI * u));
      }
    for (const p of propNodes) {
      const kind = p.getAttribute('class');
      let opacity = kind.includes('dry')
        ? 1 - wet
        : kind.includes('fungus')
          ? vegetation
          : wet;
      p.setAttribute('opacity', opacity.toFixed(3));
      const art = p.firstElementChild;
      if (kind.includes('roots'))
        art.setAttribute('transform', `scale(1 ${0.15 + 0.85 * wet})`);
      else if (kind.includes('sway'))
        art.setAttribute('transform', `rotate(${Math.sin(t * 1.5) * 5})`);
      else if (kind.includes('fungus'))
        art.setAttribute('transform', `scale(${Math.max(0.01, vegetation)})`);
      else if (kind.includes('pool'))
        art.setAttribute(
          'transform',
          `scale(${0.84 + 0.16 * wet} ${Math.max(0.12, wet)})`,
        );
    }
    ripples.setAttribute('opacity', wet.toFixed(3));
    for (const e of ripples.children) {
      const u = (t * 0.44 + Number(e.dataset.offset) / 3) % 1;
      e.setAttribute('rx', 14 + u * 55);
      e.setAttribute('ry', 4 + u * 13);
      e.setAttribute('opacity', 0.65 * (1 - u));
    }
    for (const [i, d] of drops.entries()) {
      const u = (t * 0.23 + i * 0.139) % 1,
        x = i % 2 ? 909 - i * 4 : 52 + i * 9;
      d.setAttribute('transform', `translate(${x} ${185 + u * 270})`);
      d.setAttribute('opacity', wet * Math.sin(Math.PI * u) * 0.9);
    }
    for (const a of animals) {
      const u = motion ? (t / a.period + a.rank * 0.21) % 1 : 0.45;
      const f = (1 - Math.cos(u * 2 * Math.PI)) / 2;
      const n = f * 80,
        i = Math.min(79, Math.floor(n)),
        p = a.points[i],
        q = a.points[i + 1];
      const x = p.x + (q.x - p.x) * (n - i),
        y = p.y + (q.y - p.y) * (n - i);
      const left = a.points[80].x < a.points[0].x !== u >= 0.5;
      a.dir = left ? -1 : 1;
      const grow = a.visible
        ? motion
          ? clamp((now - a.arrived) / 1100)
          : 1
        : 0;
      a.tunnel.setAttribute(
        'opacity',
        exits.some((e) => e.rank === a.rank) ? '1' : grow.toFixed(2),
      );
      if (!a.visible) continue;
      a.x = a.points[0].x + (x - a.points[0].x) * ease(grow);
      a.y = a.points[0].y + (y - a.points[0].y) * ease(grow);
      if (grow < 1) a.dir = x >= a.points[0].x ? 1 : -1;
      a.node.setAttribute('opacity', Math.max(0.01, grow).toFixed(2));
      a.node.setAttribute(
        'transform',
        `translate(${a.x} ${a.y}) scale(${0.88 + 0.12 * grow})`,
      );
      a.face.setAttribute('transform', `scale(${a.dir} 1)`);
      const step = motion ? Math.floor(t * 5 + a.rank) % 2 : 0;
      a.sprite.setAttribute('viewBox', `${step * 100} ${a.row * 100} 100 100`);
      const halo = a.node.querySelector('.eco-halo');
      if (halo) halo.setAttribute('opacity', 0.7 + 0.22 * Math.sin(t * 2.5));
      a.particles.forEach((c, j) => {
        const k = (t * 0.8 + j * 0.23) % 1;
        c.setAttribute(
          'transform',
          `translate(${a.dir * (-20 - k * 26)} ${8 - Math.sin(k * Math.PI) * 16})`,
        );
        c.setAttribute('opacity', 0.85 * (1 - k));
      });
    }
    exits = exits.filter((e) => {
      const age = now - e.start;
      if (age < 1000) {
        e.node.setAttribute('transform', `translate(${e.x} ${e.y})`);
        e.mark.setAttribute('opacity', age < 0 ? 0 : 1);
        return true;
      }
      e.mark.setAttribute('display', 'none');
      const duration = e.rank >= queenRank ? 2300 : e.rank === 7 ? 1850 : 1600;
      const u = clamp((age - 1000) / duration);
      if (u >= 1) {
        e.node.remove();
        return false;
      }
      if (!motion) {
        e.node.setAttribute('opacity', 1 - u);
        return true;
      }
      const ant = e.rank >= queenRank;
      let x, y, dir;
      if (ant) {
        const k = clamp(u / 0.48),
          j = clamp((u - 0.48) / 0.52);
        x = e.x + (480 - e.x) * ease(k);
        y = e.y + Math.sin(k * Math.PI) * -8 + (e.escape[1] - e.y) * ease(j);
        dir = k < 1 ? (480 >= e.x ? 1 : -1) : 1;
      } else {
        x = e.x + (e.escape[0] - e.x) * ease(u);
        y = e.y + (e.escape[1] - e.y) * ease(u) - Math.sin(u * Math.PI) * 8;
        dir = e.escape[0] >= e.x ? 1 : -1;
      }
      e.node.setAttribute('transform', `translate(${x} ${y})`);
      const side = e.rank === 3 ? `rotate(${u * 720})` : `scale(${dir} 1)`;
      e.sprite.setAttribute('transform', side);
      if (!e.queen && !e.guard)
        e.sprite.setAttribute(
          'viewBox',
          `${(e.rank === 3 ? 3 : Math.floor(u * 18) % 2 ? 3 : 1) * 100} ${e.row * 100} 100 100`,
        );
      return true;
    });
  }
  return {
    set,
    render,
    hasDepartures: () => exits.length > 0,
    animating: () => exits.length > 0 || wet > 0.001 || vegetation > 0.001,
    reset() {
      prior = undefined;
      exits = [];
      layer.replaceChildren();
      lastTime = 0;
      wet = 0;
      vegetation = 0;
    },
  };
}
