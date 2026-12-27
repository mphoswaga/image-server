import { growth } from './class-cup-growth.mjs';

// Before the first helper, construction work equals accumulated quiet time.
// This is a one-time opening, independent of the replay and weather clocks.
const arrivals = [
  [0, 'Dry meadow'],
  [10000, 'Pond'],
  [15000, 'First fish'],
  [20000, 'Second fish'],
  [25000, 'Frog'],
  [30000, 'Dragonfly'],
  [35000, 'Butterfly'],
  [40000, 'Flowers'],
  [50000, 'Bees'],
];
const beeTime = arrivals.at(-1)[0];
export function restoration(ms) {
  const next = arrivals.findIndex(([at]) => at > ms);
  if (next < 0) return null;
  const [at, name] = arrivals[next];
  const [since, current] = arrivals[next - 1];
  return {
    current,
    name,
    remaining: Math.ceil((at - ms) / 1000),
    fraction: (ms - since) / (at - since),
  };
}

// A round-local visibility limit. Scores, construction and saved rosters never
// read it. Ranks 1..7 are pond through flowers, 8 is queen, 9..17 workers.
export function visibleRank(work, helpers) {
  if (work >= beeTime) return 9 + Math.min(8, helpers);
  return arrivals.findIndex(([at]) => at > work) - 1;
}

export function meadowResponse() {
  let ceiling = Infinity,
    last,
    loud = false,
    elapsed = 0,
    quiet = 0,
    step = 0;
  let initial = 0,
    drain = 0;
  return (now, input, target, work, helpers) => {
    const earned = visibleRank(work, helpers);
    let dt = now - last;
    last = now;
    if (!Number.isFinite(input) || !Number.isFinite(dt) || dt < 0 || dt > 300) {
      quiet = 0;
      dt = 0;
    }
    const noisy = Number.isFinite(input) && input >= target;
    if (noisy) {
      if (!loud) {
        initial = Math.min(earned, ceiling);
        elapsed = step = 0;
        loud = true;
        // Don't take water away on an isolated sound.
        if (initial >= 2) ceiling = initial - 1;
        else if (initial === 1) ceiling = 1;
      } else if (!quiet) elapsed += dt;
      quiet = 0;
      const next = Math.floor(elapsed / 5000);
      if (next > step) {
        step = next;
        // Two individual workers, then the last swarm and queen at 10s.
        if (initial >= 9 && step === 1) ceiling = Math.max(8, initial - 2);
        else if (initial >= 9 && step === 2) ceiling = 7;
        else if (initial > 0) ceiling = Math.max(0, ceiling - 1);
      }
      if (ceiling === 0) drain = Math.min(1, drain + dt / 5000);
    } else if (Number.isFinite(input)) {
      quiet += dt;
      if (quiet >= 1000) loud = false;
      if (ceiling !== Infinity && quiet >= 15000) {
        drain = 0;
        ceiling++;
        if (ceiling >= earned) ceiling = Infinity;
        quiet = 10000;
      }
    }
    const rank = Math.min(earned, ceiling);
    const shown =
      ceiling === Infinity
        ? work
        : Math.min(
            work,
            rank === 0
              ? 12000 * (1 - drain)
              : rank === 1
                ? 14000
                : rank < 7
                  ? arrivals[rank + 1][0] - 1
                  : rank === 7
                    ? 49999
                    : work,
          );
    const missing = ceiling !== Infinity;
    const message = !missing
      ? ''
      : !Number.isFinite(input)
        ? 'Waiting for sound'
        : noisy
          ? rank === 0
            ? 'Pond drying'
            : 'Wildlife retreating'
          : 'Return in ' + Math.ceil((15000 - quiet) / 1000) + 's';
    return { rank, shown, message, missing };
  };
}

// Animate a copy at the animal's last on-screen position. The real sprite
// can immediately take its new state, even if the round ends during flight.
function depart(stage, rank, flights, reduced) {
  const selectors = [
    '',
    '',
    '.fish:not(.small)',
    '.fish.small',
    '.frog',
    '.dragon',
    '.butterfly',
    '',
    '.queen',
  ];
  if (rank === 7) {
    if (reduced) return;
    for (const flower of stage.querySelectorAll('.orchard i:not([hidden])')) {
      if (flower.dataset.flower) exitSprite(stage, flower, 7);
    }
    return;
  }
  const el =
    rank >= 9
      ? flights[rank - 9]
      : selectors[rank] && stage.querySelector(selectors[rank]);
  if (el && !el.hidden) exitSprite(stage, el, rank, reduced);
}
function exitSprite(stage, el, rank, reduced) {
  const box = el.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const parent = stage.getBoundingClientRect();
  const x = box.left - parent.left + box.width / 2;
  const y = box.top - parent.top + box.height / 2;
  const sprite = document.createElement('div');
  sprite.className = 'departing';
  sprite.dataset.rank = rank;
  sprite.setAttribute('aria-hidden', 'true');
  // Use scene-relative coordinates so the escape survives a phone rotation.
  Object.assign(sprite.style, {
    position: 'absolute',
    pointerEvents: 'none',
    zIndex: 4,
    left: (100 * x) / parent.width + '%',
    top: (100 * y) / parent.height + '%',
    width: (100 * el.offsetWidth) / parent.width + '%',
    height: (100 * el.offsetHeight) / parent.height + '%',
    translate: '-50% -50%',
  });
  stage.append(sprite);
  const worker = rank >= 9;
  const source = worker ? el.firstElementChild : el;
  const style = getComputedStyle(source);
  const still = document.createElement('i');
  Object.assign(still.style, {
    position: 'absolute',
    inset: source.matches('.workerPose') ? '-13% 8%' : '0',
    backgroundImage: style.backgroundImage,
    backgroundSize: style.backgroundSize,
    backgroundPosition: style.backgroundPosition,
    transform: style.transform,
    scale: style.scale,
    opacity: style.opacity,
  });
  sprite.append(still);
  function removeAfter(animation) {
    animation.onfinish = () => sprite.remove();
  }
  if (rank === 7) {
    removeAfter(
      sprite.animate(
        [
          { opacity: 1 },
          {
            transform: 'scaleY(.12) rotate(25deg)',
            filter: 'sepia(1)',
            opacity: 0,
          },
        ],
        { duration: 1100, fill: 'forwards' },
      ),
    );
    return;
  }

  const alert = document.createElement('b');
  alert.textContent = '!';
  alert.className = 'startled';
  const size = Math.max(18, Math.min(38, parent.width * 0.032));
  const below = y - box.height / 2 < size + 4;
  Object.assign(alert.style, {
    position: 'absolute',
    left: '50%',
    [below ? 'top' : 'bottom']: '105%',
    translate: '-50% 0',
    width: size + 'px',
    height: size + 'px',
    display: 'grid',
    placeItems: 'center',
    borderRadius: '50%',
    background: '#ffdf42',
    color: '#481805',
    outline: '2px solid #fff8df',
    font: '1000 ' + Math.round(size * 0.91) + 'px/1 system-ui',
    boxShadow: '0 2px 5px #35150096',
  });
  sprite.append(alert);
  const pause = 1000;
  alert.animate(
    reduced
      ? [{ opacity: 1 }, { opacity: 1 }]
      : [
          { scale: 0.65 },
          { scale: 1.16, offset: 0.12 },
          { scale: 1, offset: 0.23 },
          { scale: 1 },
        ],
    { duration: pause },
  ).onfinish = () => alert.remove();
  if (reduced) {
    removeAfter(
      sprite.animate([{ opacity: 1 }, { opacity: 0 }], {
        delay: pause,
        duration: 250,
        fill: 'forwards',
      }),
    );
    return;
  }

  // Swap the frozen pose for a moving one only at takeoff.
  const moving = still.cloneNode();
  const left = worker ? x > parent.width * 0.5 : rank !== 8;
  moving.style.scale = 'none';
  moving.style.transform = left ? 'scaleX(-1)' : 'none';
  if (worker) {
    moving.className = 'wings';
    moving.style.cssText =
      'background-position-y:100%;transform:' + (left ? 'scaleX(-1)' : 'none');
  } else if (rank <= 3) moving.style.animation = 'tail .27s steps(1) infinite';
  else if (rank === 6)
    moving.style.animation = 'flutter .16s steps(1) infinite';
  sprite.append(moving);
  still.animate([{ visibility: 'visible' }, { visibility: 'hidden' }], {
    duration: pause,
    easing: 'steps(1,end)',
    fill: 'forwards',
  });
  moving.animate([{ visibility: 'hidden' }, { visibility: 'visible' }], {
    duration: pause,
    easing: 'steps(1,end)',
    fill: 'forwards',
  });

  // Travel past the clipped edge at full opacity. Fish dart through the pond,
  // the frog bounds twice, and airborne animals bank onto different paths.
  const dx =
    (left ? (-100 * x) / parent.width : 100 - (100 * x) / parent.width) +
    (left ? -1 : 1) * (2 + (50 * box.width) / parent.width);
  const frame = (fraction, lift, angle, offset, stretch = 1) => ({
    transform:
      'translate(' +
      dx * fraction +
      'cqw,' +
      lift +
      'cqh) rotate(' +
      angle +
      'deg) scaleY(' +
      stretch +
      ')',
    offset,
  });
  let path, duration;
  if (rank <= 3) {
    duration = 1550;
    path = [
      frame(0, 0, 0, 0),
      frame(-0.12, 1, -9, 0.16),
      frame(0.28, -1, 8, 0.44),
      frame(0.63, 2, -6, 0.72),
      frame(1, 0, 0, 1),
    ];
  } else if (rank === 4) {
    duration = 1450;
    path = [
      frame(0, 0, 0, 0),
      frame(0, 0.6, 0, 0.09, 0.72),
      frame(0.21, -10, 16, 0.29),
      frame(0.45, 1, -8, 0.49, 0.76),
      frame(0.72, -8, 10, 0.71),
      frame(1, 2, 0, 1),
    ];
  } else {
    duration = 1750 + (rank % 4) * 120;
    const rise = Math.min(16 + (rank % 5) * 3, (y / parent.height) * 75);
    const tilt = left ? 1 : -1;
    path = [
      frame(0, 0, 0, 0),
      frame(0.09, -rise * 0.5, tilt * 18, 0.22),
      frame(0.35, -rise * 0.25, -tilt * 8, 0.48),
      frame(0.72, -rise, tilt * 12, 0.79),
      frame(1, -rise * 0.8, 0, 1),
    ];
  }
  removeAfter(
    sprite.animate(path, { delay: pause, duration, fill: 'forwards' }),
  );
}

function landscape(stage) {
  const layer = stage.querySelector('.spring');
  const items = [];
  const gate = (el, at, duration, grow = false) =>
    items.push({ el, at, duration, grow });
  for (const [selector, at] of [
    ['.fish:not(.small)', 15000],
    ['.fish.small', 20000],
    ['.raft', 25000],
    ['.dragon', 30000],
    ['.butterfly', 35000],
  ]) {
    gate(stage.querySelector(selector), at, 1300);
  }
  stage.querySelectorAll('.orchard i').forEach((el, i) => {
    const sprite = plants[i][3];
    const grass = sprite === 6 || sprite === 7;
    gate(el, grass ? 12000 + i * 320 : 40000 + ((i * 971) % 7000), 1700, true);
  });
  let last;
  return (ms) => {
    const t = Math.min(beeTime, ms);
    if (t === last) return;
    last = t;
    const r = clamp((t - 1500) / 36000);
    // Water spreads from the dry stream bed, then green returns uphill.
    const edge =
      r < 0.24 ? 34 * ease(r / 0.24) : 34 + 104 * ease((r - 0.24) / 0.76);
    layer.style.opacity = String(clamp((t - 1500) / 6000));
    const mask =
      'radial-gradient(ellipse 100% 125% at 12% 79%, black ' +
      Math.max(0, edge - 17) +
      '%, transparent ' +
      (edge + 4) +
      '%)';
    layer.style.webkitMaskImage = layer.style.maskImage =
      t >= 38000 ? 'none' : mask;
    for (const { el, at, duration, grow } of items) {
      const u = clamp((t - at) / duration);
      el.hidden = t < at;
      el.style.opacity = String(
        (0.05 + 0.95 * ease(u)) *
          (el.matches('.fish') ? (el.matches('.small') ? 0.72 : 0.92) : 1),
      );
      if (grow) el.style.scale = String(0.08 + 0.92 * ease(u));
    }
    stage.classList.toggle('restoring', ms < beeTime);
    stage.classList.toggle('blooming', ms >= 40000);
  };
}

const rooms = [
  'Pollen pantry',
  'Nursery',
  'Honey store',
  'Spring pool',
  'Guard balcony',
  'Wax workshop',
];
export function hiveRoom(i) {
  return rooms[i % rooms.length] + (i < 6 ? '' : ' ' + (1 + Math.floor(i / 6)));
}

// Coordinates on the original 480 x 270 composition. The tree and meadow
// stay fixed as individual rooms are built around the central throne.
const shapes = [
  '146,156 202,198 202,246 162,270 95,270 72,247 72,195',
  '83,29 130,0 188,0 209,17 209,67 146,105 83,72',
  '272,17 300,0 358,0 396,26 396,72 329,105 272,67',
  '331,155 407,191 408,248 363,270 321,270 279,245 279,193',
  '32,100 83,67 150,104 150,159 72,198 29,173',
  '326,103 396,66 453,96 453,153 408,194 326,158',
];
function clip(points) {
  return (
    'polygon(' +
    points
      .split(' ')
      .map((pair) => {
        const [x, y] = pair.split(',');
        return x / 4.8 + '% ' + y / 2.7 + '%';
      })
      .join(',') +
    ')'
  );
}
// The palace sits within the comb. All paths use scene
// percentages so the flower, worker and wax edge stay aligned on resize.
const sites = [
  // centre X, top and bottom in palace pixels, number of deliveries
  [137, 156, 270, 12],
  [146, 0, 105, 18],
  [334, 0, 105, 30],
  [344, 155, 270, 30],
  [90, 67, 198, 30],
  [390, 66, 194, 60],
];
// x, y, width and height of the palace painting in scene percentages.
const palace = [55, 21, 41, 52];
const toWorld = (x, y) => [
  palace[0] + (palace[2] * x) / 480,
  palace[1] + (palace[3] * y) / 270,
];
// x, root y, width and sprite index. The first six plants are landing sites.
const plants = [
  [34, 82, 12, 0],
  [45, 86, 10, 1],
  [21, 67, 7, 2],
  [51, 75, 7, 4],
  [39, 74, 7, 5],
  [29, 69, 6, 3],
  [3, 74, 9, 7],
  [24, 74, 5, 6],
  [10, 89, 6, 8],
  [17, 83, 4, 8],
  [27, 88, 6, 7],
  [5, 68, 5, 6],
  [14, 66, 4, 3],
  [18, 68, 5, 5],
  [26, 68, 4, 4],
  [31, 73, 5, 1],
  [37, 81, 6, 3],
  [41, 85, 7, 2],
  [48, 83, 6, 3],
  [54, 79, 6, 5],
  [46, 72, 4, 2],
  [29, 91, 6, 6],
  [32, 94, 6, 5],
  [36, 92, 7, 4],
  [40, 94, 5, 1],
  [49, 91, 7, 0],
  [54, 90, 6, 2],
  [58, 93, 5, 3],
  [68, 98, 5, 6],
  [81, 94, 6, 2],
  [86, 93, 8, 3],
  [94, 99, 12, 6],
  [2, 103, 10, 3],
  [8, 103, 7, 2],
  [15, 104, 7, 6],
  [23, 102, 7, 1],
  [26, 105, 8, 2],
  [44, 102, 9, 3],
  [53, 103, 8, 5],
  [60, 104, 10, 6],
  [76, 102, 8, 4],
  [84, 102, 7, 5],
  [92, 102, 8, 1],
  [98, 103, 10, 2],
];
const flowers = plants.slice(0, 6).map(([x, y, w]) => [x, y - w * 1.26 - 2]);
const roles = [
  ['pollen', [63, 65], flowers[1]],
  ['water', [87, 63], [17, 78]],
  ['nurse', [64, 30], [69, 46]],
  ['guard', [60, 46], [53, 49]],
  ['honey', [84, 32], flowers[2]],
  ['wax', [90, 46], flowers[3]],
  ['pollen', [69, 61], flowers[4]],
  ['water', [83, 62], [10, 84]],
];
const clamp = (n) => Math.min(1, Math.max(0, n));
const ease = (t) => t * t * (3 - 2 * t);
export function workSite(ms) {
  const { level, fraction, crowns } = growth(ms);
  const room = level % 6;
  const [x, top, bottom, count] = sites[room];
  const trip = Math.floor(ms / 10000);
  const phase = (ms % 10000) / 10000;
  const delivered = Math.min(
    count,
    Math.floor(fraction * count + 1e-8) + (phase >= 0.86 ? 1 : 0),
  );
  const edge = bottom - ((bottom - top) * delivered) / count;
  const y =
    bottom -
    ((bottom - top) * (Math.floor(fraction * count + 1e-8) + 0.5)) / count;
  return {
    level,
    crowns,
    room,
    phase,
    edge,
    delivered,
    target: toWorld(x, y),
    flower: flowers[trip % flowers.length],
  };
}

export function workerFrame(site, i, ms, asleep = false) {
  const [job, home, away] = i
    ? roles[i - 1]
    : ['builder', site.target, site.flower];
  if (asleep)
    return {
      x: 60 + i * 3.9,
      y: 68 + Math.sin((i * Math.PI) / 8) * 7,
      pose: 'sleep',
      dir: 1,
    };
  const t = i ? (ms / (11500 + i * 750) + i * 0.371) % 1 : site.phase;
  const out = t < 0.42;
  const p = clamp(out ? t / 0.31 : 1 - (t - 0.42) / 0.34);
  const k = ease(p);
  const dir = (away[0] > home[0] ? 1 : -1) * (out ? 1 : -1);
  const arc =
    Math.sin(Math.PI * k) *
    (out ? -1 : -0.48) *
    Math.min(23, Math.abs(home[0] - away[0]) * 0.51);
  const bob =
    (1 - k) * Math.sin(ms * 0.005 + i) * (0.45 + Math.sin(Math.PI * k) * 0.7);
  let x = k === 1 ? away[0] : home[0] + (away[0] - home[0]) * k;
  let y = k === 1 ? away[1] : home[1] + (away[1] - home[1]) * k + arc + bob;
  let pose = job === 'guard' ? 'guard' : out ? 'empty' : job;
  if (!i) {
    if (!out)
      pose =
        t < 0.67
          ? 'pollen'
          : t < 0.76
            ? 'wax'
            : t < 0.86 || (t >= 0.91 && t < 0.96)
              ? 'lift'
              : 'strike';
    // Start each trip at the previous wax edge, including room changes.
    if (!site.preview && out && ms >= 120000 && t < 0.31) {
      const prior = workSite(Math.floor(ms / 10000) * 10000 - 1).target;
      x += (prior[0] - home[0]) * (1 - k);
      y += (prior[1] - home[1]) * (1 - k);
    }
    const dock = out ? 1 - clamp(t / 0.09) : clamp((t - 0.67) / 0.09);
    x -= 2.9 * dock;
    y -= 4.8 * dock;
  }
  const collecting = ['builder', 'honey', 'pollen', 'wax'].includes(job);
  const load = collecting
    ? clamp((t - 0.31) / 0.11) * (1 - clamp((t - 0.68) / 0.075))
    : 0;
  return {
    x,
    y: Math.max(10, Math.min(91, y)),
    pose,
    dir,
    load,
    phase: t,
    away,
    pitch: Math.sin(2 * Math.PI * k) * (out ? -10 : 7),
  };
}
const poses = [
  'wax',
  'lift',
  'strike',
  'guard',
  'nurse',
  'honey',
  'water',
  'sleep',
];
function paintWorker(f, frame) {
  const { x, y, pose, dir, load = 0, pitch = 0 } = frame;
  f.style.transform =
    'translate(' + x + 'cqw,' + y + 'cqh) translate(-50%,-50%)';
  const sprite = f.firstElementChild;
  if (f.dataset.dir !== String(dir)) {
    f.dataset.dir = dir;
    f.querySelector('.cargo').style.transform = 'translateX(' + dir * 17 + '%)';
  }
  sprite.style.transform = 'scaleX(' + dir + ') rotate(' + pitch + 'deg)';
  f.lastElementChild.style.transform =
    'translateX(' + -dir * 13 + '%) scale(' + load + ')';
  if (f.dataset.pose === pose) return;
  f.dataset.pose = pose;
  const n = ['water', 'wax', 'honey', 'nurse'].includes(pose)
    ? -1
    : poses.indexOf(pose);
  sprite.className = n < 0 ? 'wings' : 'workerPose';
  sprite.style.backgroundPosition =
    n < 0
      ? '0 ' + (pose === 'pollen' ? 0 : 100) + '%'
      : ((n % 4) * 100) / 3 + '% ' + (n < 4 ? 0 : 100) + '%';
}

function build(el) {
  el.innerHTML = `<div class="comb" role="img">
    <div class="spring"></div><div class="fish pond"></div><div class="fish small pond"></div>
    <div class="raft pond"><div class="frog pond"></div></div>
    <div class="orchard"></div><div class="dragon treasure"></div><div class="butterfly treasure"></div>
    <div class="drift pond"></div><div class="drift petal pond"></div><div class="drift seed pond"></div>
    <div class="honeyShell"></div><div class="tree">
    <div class="wax throne"></div><div class="queen"></div>
    ${shapes.map(() => '<div class="layer"><div class="wax cell"></div></div>').join('')}
    <div class="ripples"></div><div class="jarLight"></div><div class="crownLight"></div>
    <div class="forgeSpark"></div></div>
    <div class="reserves"><i class="treasure"></i><i class="treasure"></i><i class="treasure"></i><i class="treasure"></i><i class="treasure"></i><i class="treasure"></i><i class="treasure"></i></div>
    <div class="basket goods"></div><div class="bottle goods"></div>
    <div class="waxFlash"></div>
    ${'<div class="flight"><i></i><b class="cargo"></b><b class="load"></b></div>'.repeat(9)}
    <canvas class="air" aria-hidden="true"></canvas>
    <div class="birth"><div class="shell goods"></div><i class="wings"></i></div>
    <div class="trophies"></div></div>`;
  const stage = el.firstElementChild;
  const tree = stage.querySelector('.tree');
  const [left, top, width, height] = palace;
  Object.assign(tree.style, {
    left: left + '%',
    top: top + '%',
    width: width + '%',
    height: height + '%',
  });
  stage.querySelector('.throne').style.clipPath = clip(
    '149,101 241,46 330,101 330,164 281,202 200,202 149,163',
  );
  stage
    .querySelectorAll('.cell')
    .forEach((cell, i) => (cell.style.clipPath = clip(shapes[i])));
  const meadow = stage.querySelector('.orchard');
  plants.forEach(([x, y, w, n], idx) => {
    const plant = document.createElement('i');
    plant.className = n === 8 ? 'lily' : 'plant';
    Object.assign(plant.style, {
      left: x - w / 2 + '%',
      bottom: 100 - y + '%',
      width: w + '%',
      zIndex: Math.floor(y),
      backgroundPosition: (n % 3) * 50 + '% ' + Math.floor(n / 3) * 50 + '%',
      animationDelay: -(idx * 0.23 + x * 0.04) + 's',
    });
    if (n !== 6 && n !== 7) plant.dataset.flower = 'yes';
    meadow.append(plant);
  });
  stage
    .querySelectorAll('.flight')
    .forEach((f, i) => f.style.setProperty('--size', (i ? 7.9 : 10.7) + '%'));
  return stage;
}

// Weather uses wall time. Only the work clock can issue a wax delivery.
function weather(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = 1600;
  canvas.height = 900;
  const tau = Math.PI * 2;
  function dust(x, y, r, a) {
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(x * 16, y * 9, r, 0, tau);
    ctx.fillStyle = '#ffb511';
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = '#fff6ae';
    ctx.stroke();
  }
  return (s, frames, work) => {
    if (!ctx) return;
    ctx.clearRect(0, 0, 1600, 900);
    if (work < 10000) return;
    for (let j = 0; j < 6; j++) {
      const u = (s * 0.43 + j * 0.377) % 1;
      ctx.globalAlpha = 0.65 * Math.sin(u * Math.PI);
      ctx.beginPath();
      ctx.ellipse(
        [156, 316, 193, 247, 88, 351][j],
        [667, 719, 754, 684, 704, 675][j],
        u * 51 + 4,
        u * 11 + 1,
        0,
        0,
        tau,
      );
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#eafffc';
      ctx.stroke();
    }
    for (let j = 0; j < 34; j++) {
      const u = (s * 0.38 + j * 0.531) % 1;
      const x = 38 + ((j * 173) % 307),
        y = 639 + ((j * 47) % 115);
      ctx.globalAlpha = 0.84 * Math.pow(Math.sin(u * Math.PI), 8);
      ctx.fillStyle = '#ffffef';
      ctx.fillRect(x, y, 6 + 9 * u, 2);
    }
    if (work < 48000) return;
    // Gusts lift loose grains from the six blooms in staggered bursts.
    for (let j = 0; j < 88; j++) {
      const age = (s + 11 - ((j * 0.317) % 2.3)) % 11;
      if (age > 5) continue;
      const k = age / 5,
        [x, y] = flowers[j % 6];
      dust(
        x + (10 + (j % 21)) * k + Math.sin(4 * k + j) * 1.5,
        y + 2 - (10 + (j % 17)) * Math.sin(k * 2.3) + 2 * Math.sin(j + k * 9),
        1.6 + (j % 4) * 0.55,
        Math.sin(Math.PI * k) * 0.91,
      );
    }
    for (const f of frames) {
      if (!f.load) continue;
      for (let j = 0; j < 13; j++) {
        const a = j * 2.4 + s * 2;
        const u = clamp((f.phase - 0.31) * 11 - j * 0.03);
        const x = f.away[0] + Math.sin(a) * 2.7,
          y = f.away[1] + 2 + Math.cos(a) * 3;
        dust(
          x + (f.x - f.dir * 0.9 - x) * u,
          y + (f.y + 2 - y) * u,
          2 + (j % 3),
          f.load * 0.95,
        );
      }
    }
    ctx.globalAlpha = 1;
  };
}

export function createHive(el) {
  let stage, previous, last, flights, cells, paintAir;
  let reveal,
    lastRank,
    visibleWork = 0;
  let releaseEgg,
    raf,
    from = 0,
    to = 0,
    start = 0,
    changed = 0,
    mode,
    count = 0;
  let airTime = -Infinity,
    saved,
    breezeTime = 0;
  const main = el.id === 'hive';
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  function replay() {
    if (!stage || visibleWork < beeTime) return;
    const birth = stage.querySelector('.birth');
    birth.classList.remove('hatching');
    void birth.offsetWidth;
    birth.classList.add('hatching');
    clearTimeout(releaseEgg);
    releaseEgg = setTimeout(
      () => birth.classList.remove('hatching'),
      media.matches ? 1800 : 4700,
    );
  }
  function draw(now) {
    const preview = mode === 'preview';
    const asleep = ['out', 'rest', 'waiting'].includes(mode);
    const still = media.matches || !main;
    const ms = still
      ? to
      : preview
        ? Math.max(0, now - start)
        : from + (to - from) * clamp((now - changed) / 80);
    const site =
      preview && !still
        ? {
            ...saved,
            preview: true,
            phase: (ms % 10000) / 10000,
            flower: flowers[Math.floor(ms / 10000) % flowers.length],
          }
        : ms < 120000
          ? { ...saved, phase: (ms % 10000) / 10000 }
          : workSite(ms);
    const frames = [];
    for (let i = 0; to >= beeTime && i <= count; i++) {
      let f = workerFrame(site, i, ms, asleep);
      if (still && !asleep) {
        const [x, y] = i ? roles[i - 1][1] : site.target;
        f = { x, y, pose: i ? roles[i - 1][0] : 'wax', dir: 1 };
      }
      if (!asleep || flights[i].dataset.pose !== 'sleep')
        paintWorker(flights[i], f);
      frames.push(f);
    }
    const flash = stage.querySelector('.waxFlash');
    flash.hidden =
      visibleWork < beeTime || asleep || still || frames[0]?.pose !== 'strike';
    if (!flash.hidden) {
      flash.style.left = site.target[0] + '%';
      flash.style.top = site.target[1] + '%';
    }
    if (!still && now - airTime >= 32) {
      paintAir(Math.max(0, now - breezeTime) / 1000, frames, visibleWork);
      airTime = now;
    }
  }
  function animate(now) {
    raf = null;
    if (el.hidden || !el.isConnected || media.matches) return;
    draw(now);
    raf = requestAnimationFrame(animate);
  }
  function motion() {
    if (!stage || el.hidden) return;
    draw(performance.now());
    if (!media.matches && !raf) raf = requestAnimationFrame(animate);
  }
  return {
    replay,
    stop() {
      cancelAnimationFrame(raf);
      raf = null;
      media.removeEventListener('change', motion);
      el.hidden = true;
      clearTimeout(releaseEgg);
      stage?.querySelector('.birth').classList.remove('hatching');
      previous = last = mode = null;
      lastRank = undefined;
      stage?.querySelectorAll('.departing').forEach((e) => e.remove());
    },
    show(ms, state, ratio, helpers = 0, quiet = 0, response = null) {
      el.hidden = false;
      if (!stage) {
        stage = build(el);
        reveal = landscape(stage);
        flights = stage.querySelectorAll('.flight');
        cells = stage.querySelectorAll('.cell');
        if (main) paintAir = weather(stage.querySelector('.air'));
        else stage.classList.add('snapshot');
      }
      const now = performance.now();
      const reset = mode !== state || ms < to || ms - to > 400;
      if (!mode && main) media.addEventListener('change', motion);
      if (!mode) {
        start = breezeTime = now;
        airTime = -Infinity;
      }
      if (mode !== state && state === 'preview') start = now;
      changed = now;
      from = reset ? ms : to;
      to = ms;
      mode = state;
      const rank = response?.rank ?? visibleRank(ms, helpers);
      if (response?.missing && mode !== 'preview') {
        for (let i = lastRank; i > rank; i--)
          depart(stage, i, flights, media.matches);
        stage.querySelector('.birth').classList.remove('hatching');
      }
      lastRank = rank;
      visibleWork = response?.shown ?? ms;
      reveal(visibleWork);
      const intro = restoration(ms);
      if (intro) stage.querySelector('.birth').classList.remove('hatching');
      saved = workSite(ms);
      if (ms < 120000) {
        // Reserve the first five trips for meadow recovery.
        const strokes = Math.max(0, saved.delivered - 5);
        saved.delivered = strokes;
        saved.edge = 270 - (114 * strokes) / 7;
        saved.target = toWorld(
          137,
          270 - (114 * (Math.max(0, Math.floor(ms / 10000) - 5) + 0.5)) / 7,
        );
      }
      count = Math.min(flights.length - 1, helpers, rank - 9);
      const { level, crowns, room, edge, delivered } = saved;
      const asleep = ['out', 'rest', 'waiting'].includes(state);
      const complete = crowns > 0 && ms % 1800000 === 0;
      const signature = [
        rank,
        intro?.current,
        state,
        level,
        delivered,
        complete,
        helpers,
        Math.floor(quiet / 10000),
        Math.floor(ms / 120000),
      ].join('/');
      if (last !== signature) {
        last = signature;
        flights.forEach((f, i) => (f.hidden = !!intro || i > count));
        stage.classList.toggle('sleeping', asleep);
        stage.classList.toggle('slow', state === 'dim');
        stage.classList.toggle('busy', helpers >= 4);
        stage.setAttribute(
          'aria-label',
          restoration(visibleWork)
            ? 'Honey Kingdom · ' +
                restoration(visibleWork).current +
                ' · Next: ' +
                restoration(visibleWork).name
            : 'Honey Kingdom · Queen and ' +
                (1 + count) +
                ' workers · ' +
                level +
                ' rooms',
        );
        cells.forEach((cell, i) => {
          const built = complete || i < room;
          cell.style.opacity = built || (i === room && delivered > 0) ? 1 : 0;
          cell.parentElement.style.clipPath =
            'inset(' + (built ? 0 : i === room ? edge / 2.7 : 100) + '% 0 0)';
        });
        stage.querySelector('.ripples').hidden = !complete && room < 4;
        stage.querySelector('.jarLight').hidden = !complete && room < 3;
        stage.querySelector('.forgeSpark').hidden = complete || room !== 5;
        // Two deposits per cell. Saved map snapshots use the same thresholds.
        const deposits = complete ? 14 : Math.floor((ms % 1800000) / 120000);
        stage.querySelectorAll('.reserves i').forEach((item, j) => {
          item.style.backgroundPosition =
            Math.min(2, Math.max(0, deposits - j * 2)) * 50 + '% 0%';
        });
        const basket = stage.querySelector('.basket');
        const bottle = stage.querySelector('.bottle');
        basket.hidden = !complete && room < 1;
        bottle.hidden = !complete && room < 3;
        basket.style.backgroundPosition =
          (complete ? 100 : Math.floor((quiet % 60000) / 20000) * 50) +
          '% 100%';
        bottle.style.backgroundPosition =
          (complete ? 100 : Math.floor((quiet % 90000) / 30000) * 50) + '% 0%';
        const awards = stage.querySelector('.trophies');
        awards.textContent = crowns
          ? '⬢ '.repeat(Math.min(8, crowns)) +
            '· ' +
            crowns +
            ' ' +
            (crowns === 1 ? 'hive' : 'hives')
          : '';
        if (
          !response?.missing &&
          !intro &&
          previous != null &&
          helpers > previous &&
          state !== 'preview'
        )
          replay();
        previous = helpers;
        draw(now);
      }
      if (main && !raf && !media.matches) raf = requestAnimationFrame(animate);
    },
  };
}
export function hiveMap(el, ms) {
  const hive = createHive(el);
  hive.show(ms, 'preview', 1, Math.min(6, growth(ms).level));
}
