import { createLantern } from './class-cup-lantern.mjs';
import { Round, result } from './class-cup-round.mjs';

const $ = (id) => document.getElementById(id);
const key = 'lessonscope.class-cup.v1';
let session = { classes: [], selected: 0, target: 25 };
const storageWarning = () =>
  ($('privacy').textContent =
    'Storage unavailable. Refreshing will erase this guest session.');
try {
  session = JSON.parse(sessionStorage.getItem(key)) || session;
} catch {
  storageWarning();
}

function persist() {
  try {
    sessionStorage.setItem(key, JSON.stringify(session));
  } catch {
    storageWarning();
  }
}

const selected = () => session.classes[session.selected];
const seconds = (ms) => Math.floor(ms / 1000) + 's';
const notice = (message) => ($('notice').textContent = message);
let renaming = false;
function edit(rename) {
  renaming = rename;
  $('picker').hidden = $('controls').hidden = true;
  $('editor').hidden = false;
  $('nickname').value = rename ? selected().name : '';
  $('save').textContent = rename ? 'Save' : 'Create';
  $('cancel').hidden = !selected();
  $('nickname').focus();
}

function refresh() {
  $('classes').replaceChildren(
    ...session.classes.map((c, i) => new Option(c.name, i)),
  );
  $('classes').selectedIndex = session.selected;
  $('picker').hidden = $('controls').hidden = !selected();
  $('editor').hidden = !!selected();
  $('signup').hidden = !session.classes.some((c) => c.mic || c.practice);
  $('target').value = $('value').textContent = session.target;
  notice('');
}

$('add').onclick = () => {
  release();
  edit(false);
};
$('rename').onclick = () => {
  release();
  edit(true);
};
$('cancel').onclick = refresh;
$('editor').onsubmit = (event) => {
  event.preventDefault();
  const name = $('nickname').value.trim();
  if (
    !name ||
    session.classes.some(
      (c) =>
        (!renaming || c !== selected()) &&
        c.name.toLowerCase() === name.toLowerCase(),
    )
  )
    return notice('Choose a unique nickname.');
  if (renaming) selected().name = name;
  else session.selected = session.classes.push({ name }) - 1;
  persist();
  refresh();
  $('start').focus();
};
$('classes').onchange = () => {
  session.selected = $('classes').selectedIndex;
  persist();
};
$('target').oninput = () => {
  session.target = Number($('target').value);
  $('value').textContent = session.target;
  persist();
};
$('summary').onclick = () => {
  release();
  const body = document.querySelector('tbody');
  body.replaceChildren();
  for (const c of session.classes) {
    const row = body.insertRow();
    for (const value of [
      c.name,
      ...[c.mic, c.practice].map((r) => (r ? seconds(r.ms) : 'Not played')),
    ])
      row.insertCell().textContent = value;
  }
  document.querySelector('dialog').showModal();
};

const scene = $('scene');
const lantern = scene.querySelector('svg');
const flame = createLantern(lantern);
const caption = $('caption');
const labels = {
  lit: 'Within target',
  dim: 'Lower the volume',
  out: 'Wick out',
  waiting: 'No signal',
};
let round, frame, mic, checkTimeout, paused;
let focused = document.hasFocus();
const inactive = () => !focused || document.hidden;
function release() {
  clearTimeout(frame);
  clearTimeout(checkTimeout);
  const previous = mic;
  mic = null;
  previous?.stream?.getTracks().forEach((track) => track.stop());
  previous?.context.close().catch(() => {});
  notice('');
  $('calibrate').textContent = 'Check mic';
  $('check').hidden = true;
  $('start').disabled = false;
}

function reset() {
  release();
  round = null;
  scene.classList.remove('finished');
  scene.replaceChildren(lantern, caption);
  scene.dataset.light = 'lit';
  flame.set('lit', 0);
  caption.textContent = 'Keep the lantern lit';
  $('live').hidden = $('result').hidden = true;
  $('summary').hidden = $('setup').hidden = false;
  refresh();
  if (selected()) $('start').focus();
}

function failure() {
  reset();
  notice(
    'Mic unavailable. Check permission or try manual practice. This round was not counted.',
  );
}

async function openMic(check) {
  if (mic?.analyser && !check) {
    clearTimeout(checkTimeout);
    clearTimeout(frame);
    return prepareMic();
  }
  if (mic) return release();
  notice('');
  $('start').disabled = true;
  $('calibrate').textContent = 'Cancel mic';
  let device;
  try {
    device = mic = { context: new AudioContext() };
    device.context.resume().catch(() => {
      if (mic === device) failure();
    });
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (device !== mic) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    device.stream = stream;
    device.track = stream.getAudioTracks()[0];
    device.track.onmute = () => {
      if (mic === device && round) round.sample(performance.now(), null);
    };
    device.track.onended = () => {
      if (mic === device) failure();
    };
    device.analyser = device.context.createAnalyser();
    device.samples = new Float32Array(device.analyser.fftSize);
    device.context.createMediaStreamSource(stream).connect(device.analyser);
    if (!check) return prepareMic();
    $('check').hidden = false;
    $('start').disabled = false;
    $('calibrate').textContent = 'End check';
    checkTimeout = setTimeout(release, 30000);
    tick();
  } catch {
    if (device === mic || !device) failure();
  }
}

// Give a newly connected analyser time to fill its first buffer. No credit
// during setup. A missing signal must never look like a perfect round.
function prepareMic() {
  $('start').disabled = true;
  $('check').hidden = true;
  $('calibrate').textContent = 'Cancel mic';
  notice('Waiting for mic signal…');
  checkTimeout = setTimeout(failure, 4000);
  function ready() {
    try {
      const input = inactive() ? null : volume();
      if (input === null) {
        frame = setTimeout(ready, 80);
        return;
      }
      clearTimeout(checkTimeout);
      begin(false, input);
    } catch {
      failure();
    }
  }
  ready();
}

function volume() {
  const { context, analyser, samples, track } = mic;
  if (
    mic.stream.active === false ||
    track.muted ||
    !track.enabled ||
    track.readyState !== 'live' ||
    context.state !== 'running' ||
    context.currentTime === mic.previous
  )
    return null;
  mic.previous = context.currentTime;
  analyser.getFloatTimeDomainData(samples);
  let sum = 0;
  for (const value of samples) sum += value * value;
  return sum ? Math.sqrt(sum / samples.length) * 1000 : null;
}

function tick(initial) {
  try {
    const input =
      initial ?? (inactive() ? null : mic ? volume() : paused ? 1000 : 0);
    if (!round) {
      $('level').textContent = input === null ? 'No signal' : Math.round(input);
      document.querySelector('meter').value = input || 0;
    } else {
      round.sample(
        initial !== undefined ? round.start : performance.now(),
        input,
      );
      const left = Math.ceil(round.remaining / 1000);
      $('clock').textContent =
        Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
      $('earned').textContent = seconds(round.earned);
      document.querySelector('progress').value = round.earned;
      scene.dataset.light = round.state;
      flame.set(round.state, round.level / round.target);
      caption.textContent =
        round.manual && paused ? 'Credit paused' : labels[round.state];
      if (!round.remaining) return finish();
    }
    frame = setTimeout(tick, 80);
  } catch {
    failure();
  }
}

function begin(manual, input = 0) {
  paused = false;

  $('mode').textContent = manual ? 'MANUAL PRACTICE · UNRANKED' : 'MIC ROUND';
  $('current').textContent = selected().name;
  $('setup').hidden = $('summary').hidden = true;
  $('live').hidden = false;
  $('toggle').hidden = !manual;
  $('toggle').textContent = 'Pause credit';
  $(manual ? 'toggle' : 'void').focus({ preventScroll: true });
  window.scrollTo(0, 0);
  $('signup').hidden = true;
  round = new Round(performance.now(), session.target, manual);
  tick(input);
}

$('manual').onclick = () => {
  if (!$('editor').hidden) return notice('Create or select a class first.');
  release();
  begin(true);
};
$('start').onclick = () => openMic(false);
$('calibrate').onclick = () => openMic(true);
$('toggle').onclick = () => {
  paused = !paused;
  round.sample(performance.now(), paused ? 1000 : 0);
  $('toggle').textContent = paused ? 'Resume credit' : 'Pause credit';
};
$('void').onclick = $('again').onclick = reset;
// PowerPoint can take focus without obscuring the browser on a second display.
// Mark both edges so no delayed callback can credit the intervening time.
function interrupt() {
  if (round) round.sample(performance.now(), null);
}
window.addEventListener('blur', () => {
  focused = false;
  interrupt();
});
window.addEventListener('focus', () => {
  focused = true;
  interrupt();
});
document.addEventListener('visibilitychange', () => {
  interrupt();
  if (!round && mic) release();
});
window.addEventListener('pagehide', () => {
  if (round || mic) reset();
});

function finish() {
  release();
  const score = result(round.earned, round.manual);
  round = null;
  selected()[score.manual ? 'practice' : 'mic'] = score;
  persist();
  $('kind').textContent = score.manual
    ? 'MANUAL PRACTICE · UNRANKED'
    : 'MIC ROUND';
  $('winner').textContent = selected().name;
  $('score').textContent = seconds(score.ms) + ' within target';
  $('outcome').textContent = score.reached
    ? '90s goal reached!'
    : '90s goal not reached';
  $('reward').textContent =
    (score.reached
      ? 'At 90s, the teacher can approve a short game for this class next ICT lesson. '
      : 'Reach 90s to qualify for a teacher-approved game next ICT lesson. ') +
    (session.classes.length > 1
      ? 'In a future weekly Cup, tied leaders could choose together.'
      : 'With one class, no comparison is needed.');
  $('live').hidden = true;
  $('summary').hidden = $('result').hidden = $('signup').hidden = false;
  document.querySelector('details').open = false;
  colony(score.chambers);
  $('again').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function colony(count) {
  const svg = lantern.cloneNode(false);
  // Only fixed artwork and numeric positions enter this SVG.
  svg.innerHTML =
    `
    <rect width="600" height="520" fill="#10283b"/>
    <path d="M0 105Q115 118 236 85Q300 22 364 85Q490 119 600 105V426H0Z" fill="#6e423a" stroke="#a2c975" stroke-width="12"/>
    <path d="M300 73V370M40 255l75 12m355-28 85-14M56 377l70 12" stroke="#482e32" stroke-width="21" stroke-linecap="round"/>
    <defs><g id="ant" fill="#351f29" stroke="#351f29" stroke-width="3">
    <ellipse rx="10" ry="7"/><circle cx="14" r="4"/><circle cx="25" r="6"/>
    <path d="M10 1l-7 9m11-8v9m4-9 5 9m0-14-3-11m8 11 6-9"/></g></defs>
    <use href="#ant" transform="translate(258 48)"/>
    ` +
    [
      [160, 166],
      [443, 207],
      [155, 316],
      [439, 355],
    ]
      .slice(0, count)
      .map(
        ([x, y], i) => `
    <g class="chamber">
    <path d="M300 ${y - 36} Q300 ${y} ${x} ${y}" fill="none" stroke="#ffcd81" stroke-width="22"/>
    <ellipse cx="${x}" cy="${y}" rx="91" ry="49" fill="#ffcd81"/>
    <use href="#ant" transform="translate(${x - 31} ${y + 7}) scale(1.35)"/>
    <text x="${x + 29}" y="${y + 13}" font-size="34" font-weight="700" fill="#482e32">${i + 1}</text></g>`,
      )
      .join('');
  scene.classList.add('finished');
  flame.stop();
  scene.replaceChildren(svg, caption);
  caption.textContent = count + ' of 4 chambers';
}
refresh();
