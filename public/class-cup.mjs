import {roundHabitat,untilArrival} from './habitat-time.mjs?v=eco-e1e62191';
import { surprises } from './silent-discoveries.mjs?v=eco-e1e62191';
let expeditionView;
import {
  growth,
  construction,
  record,
  standings,
  weekKey, monthKey, monthlyStandings,
  milestones, roomName, settlement, cupScore,
} from './class-cup-growth.mjs';
import { drawColony } from './class-cup-art.mjs';
import { createHive, hiveRoom, hiveMap, restoration, meadowResponse, visibleRank } from './class-cup-hive.mjs?v=eco-e1e62191';
import { createNest } from './class-cup-nest.mjs?v=eco-e1e62191';
import { colonyRestoration, colonyResponse, colonyView } from './class-cup-ecosystem.mjs?v=eco-e1e62191';
import { createNatureView, natureDiscoveries } from './class-cup-nature.mjs?v=eco-e1e62191';
import { Round, result } from './class-cup-round.mjs?v=practice-clock3';

const $ = (id) => document.getElementById(id);
const key = 'lessonscope.class-cup.v1';
let session = { classes: [], selected: 0, target: 25 };
const keep = $('keep');
function storageWarning() {
  $('privacy').textContent =
    'Storage unavailable. Changes may be lost when you close this tab.';
}
try {
  const saved = localStorage.getItem(key);
  keep.checked = !!saved;
  session = JSON.parse(saved || sessionStorage.getItem(key)) || session;
  if (saved)
    $('privacy').textContent =
      'Saved on this browser. Anyone using this profile can see these nicknames. Uncheck to remove the saved copy.';
} catch {
  storageWarning();
}
const guest = session;
const cloud = () => session !== guest;
const endpoint = '/api/rosters/class-cup';
const accountButton = $('accountClasses');
function population(n,work) {
  const intro=bees?restoration(work):colonyRestoration(work);
  if(intro)return intro.current;
  return n + 1 + (n ? ' workers' : ' worker');
}
function persist() {
  if (cloud()) return;
  try {
    if (keep.checked) {
      localStorage.setItem(key, JSON.stringify(session));
      sessionStorage.removeItem(key);
      $('privacy').textContent =
        'Saved on this browser. Anyone using this profile can see these nicknames. Uncheck to remove the saved copy.';
    } else {
      sessionStorage.setItem(key, JSON.stringify(session));
      $('privacy').textContent =
        'Private guest session · Closing this tab can erase progress.';
    }
  } catch {
    storageWarning();
  }
}
keep.onchange = () => {
  if (!keep.checked) {
    try {
      localStorage.removeItem(key);
    } catch {
      keep.checked = true;
      $('privacy').textContent = 'Could not remove the saved copy.';
      return;
    }
  }
  persist();
};
window.addEventListener('storage', (e) => {
  if (!cloud() && e.key === key && keep.checked) {
    keep.checked = false;
    $('privacy').textContent =
      'Saved classes changed in another tab. Reload before continuing. This tab is now temporary.';
  }
});
let choosing = false, bees = false, shownMonth;
const habitatName = () => bees ? 'Honey Kingdom' : 'Ant Colony';
const roomTitle = i => bees ? hiveRoom(i) : roomName(i);
const drawHome = (...args) => bees ? hiveMap(...args) : drawColony(...args);
function showChoice(preview) {
  const c = selected();
  const today = new Date();
  shownMonth = monthKey(today);
  const locked = c?.habitats?.[shownMonth];
  bees = (locked || preview) === 'bees';
  const until = new Date(today.getFullYear(),today.getMonth()+1,1)
    .toLocaleDateString('en-GB',{day:'numeric',month:'long'});
  $('pickAnt').setAttribute('aria-pressed',String(!bees));
  $('pickBee').setAttribute('aria-pressed',String(bees));
  $('habitats').hidden = !!locked;
  $('confirmHabitat').hidden = !!locked;
  $('confirmHabitat').textContent = 'Confirm ' + habitatName() + ' for ' +
    today.toLocaleDateString('en-GB',{month:'long'});
  $('choiceNote').textContent = locked
    ? habitatName() + ' · Choose again on ' + until + '.'
    : 'Preview either home. Confirming locks this class until ' + until + '. Progress carries over.';
  $('themeTitle').textContent = (bees ? 'Honey Kingdom' : 'Ant Colony') + ' · Silent Ecosystem';
  $('start').disabled = !locked;
  caption.textContent = bees ? 'Quiet time grows your hive' : 'Quiet time grows your colony';
  if (bees) ants.stop(); else hive.stop();
  garden.hidden = bees;
  nest = bees ? hive : ants;
}
function mapLabel(preview) {
  resetVisual();
  showChoice(preview);
  const crew = construction(selected());
  $('watch').hidden=cameraMode.value==='classic' ? bees && !!restoration(crew.work) : (selected()?.total||0)<50000;
  if($('watch').hidden) caption.textContent='Quiet time brings the meadow to life';
  else if(!bees&&colonyRestoration(crew.work)) caption.textContent='Quiet time brings the underground world to life';
  watch.textContent=cameraMode.value==='classic'?'▶ Watch an egg hatch':'▶ Replay a nature event';
  visualShow(crew, 'preview', 1, selected()?.total || 0, null, false, true);
  if (cloud()) {
    const date = selected().updated;
    $('accountNotice').textContent =
      (date
        ? 'Resumed ' + new Date(date).toLocaleDateString() + '. '
        : 'New colony. ') +
      'Completed mic rounds save to this class for at least 31 days.';
  }
  if (selected())
    $('map').textContent =
      (bees ? 'View hive · Level ' : 'View colony · Level ') + crew.level + ' · ' + population(crew.helpers,crew.work);
}
function showPlan(){
  const length=Number($('minutes').value)*60000;
  const mark=f=>{const s=Math.round(length*f/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
  $('arrivalPlan').textContent='Quiet time · Water '+mark(.1)+' · First animal '+mark(.2)+' · Queen '+mark(.9);
}
$('minutes').onchange = () => {
  showPlan();
  session.minutes = Number($('minutes').value);
  persist();
};
const selected = () => session.classes[session.selected];
const seconds = (ms) => Math.floor(ms / 1000) + 's';
const notice = (message) => ($('notice').textContent = message);
let renaming = false;
function edit(rename) {
  renaming = rename;
  $('manual').disabled=true;
  $('picker').hidden = $('controls').hidden = true;
  $('editor').hidden = false;
  $('nickname').value = rename ? selected().name : '';
  $('save').textContent = rename ? 'Save' : 'Create';
  $('cancel').hidden = !selected();
  $('nickname').focus();
}

accountButton.onclick = async () => {
  release();
  if (cloud()) {
    session = guest;
    $('accountNotice').textContent = '';
    refresh();
    return;
  }
  accountButton.disabled = true;
  $('confirmHabitat').disabled=true;
  $('accountNotice').textContent = 'Looking up your classes…';
  try {
    const response = await fetch(endpoint, {
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (round || mic || choosing) return;
    if (response.status === 401 || response.status === 403) {
      $('accountNotice').textContent =
        'Sign in to LessonScope as a teacher, then retry. ';
      const a = document.createElement('a');
      a.href = '/';
      a.textContent = 'Open LessonScope';
      a.target = '_blank';
      a.rel = 'noopener';
      $('accountNotice').append(a);
      return;
    }
    if (!response.ok) throw Error();
    const { classes } = await response.json();
    if (round || mic || choosing) return;
    if (!classes.length) {
      $('accountNotice').textContent =
        'No saved classes yet. Create a class in LessonScope or use a guest nickname.';
      return;
    }
    session = {
      classes,
      selected: 0,
      target: guest.target,
      minutes: guest.minutes,
    };
    refresh();
  } catch {
    $('accountNotice').textContent =
      'Could not load your classes. Try again when connected.';
  } finally {
    accountButton.disabled = false;
    $('confirmHabitat').disabled=false;
  }
};
async function saveRound(c, body) {
  $('again').disabled = true;
  $('retry').hidden = true;
  $('sync').textContent = 'Saving to your LessonScope class…';
  try {
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) throw Error();
    const saved = await r.json();
    if (saved.id !== c.id) throw Error();
    Object.assign(c, saved);
    $('sync').textContent =
      'Saved to ' + c.name + '. Resume on any signed-in device.';
  } catch {
    $('sync').textContent =
      'Save unconfirmed. Check your connection and sign-in, then retry before leaving.';
    $('retry').hidden = false;
    $('retry').onclick = () => saveRound(c, body);
  } finally {
    $('again').disabled = false;
  }
}
function refresh() {
  accountButton.textContent = cloud()
    ? 'Switch to guest classes'
    : 'Open my LessonScope classes';
  $('classLabel').textContent = cloud()
    ? 'Saved LessonScope class'
    : 'Class nickname';
  $('rename').hidden = $('add').hidden = cloud();
  keep.closest('label').hidden = $('privacy').hidden = cloud();
  $('classes').replaceChildren(
    ...session.classes.map((c, i) => new Option(c.name, i)),
  );
  $('classes').selectedIndex = session.selected;
  $('picker').hidden = $('controls').hidden = !selected();
  $('editor').hidden = !!selected();
  $('manual').disabled=!selected();
  $('minutes').value = session.minutes || 2;
  showPlan();
  mapLabel();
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
  ($('start').disabled ? $('pickAnt') : $('start')).focus();
};
$('classes').onchange = () => {
  release();
  session.selected = $('classes').selectedIndex;
  mapLabel();
  persist();
};
$('target').oninput = () => {
  session.target = Number($('target').value);
  $('value').textContent = session.target;
  persist();
};
function winners(rows) {
  return rows
    .filter((r) => r.rank === 1 && r.points > 0)
    .map((r) => r.name)
    .join(' & ');
}
let monthly = false;
function board(offset) {
  const today = new Date();
  const week = weekKey(today, offset);
  const { rows, incomplete } = monthly
    ? monthlyStandings(session.classes, monthKey(today, offset))
    : { rows: standings(session.classes, week), incomplete: false };
  $('weekly').setAttribute('aria-pressed', String(!monthly));
  $('monthly').setAttribute('aria-pressed', String(monthly));
  $('past').textContent = monthly ? 'Last month' : 'Last week';
  $('now').textContent = monthly ? 'This month' : 'This week';
  $('partial').hidden = !incomplete;
  $('week').textContent = monthly
    ? new Date(today.getFullYear(), today.getMonth() + offset, 1)
        .toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
    : 'Week starting ' + week;
  $('past').disabled = offset === -1;
  $('now').disabled = offset === 0;
  const body = $('ranking').tBodies[0];
  body.replaceChildren();
  for (const r of rows) {
    const tr = body.insertRow();
    if (r.rank === 1) tr.className = 'firstPlace';
    for (const v of [r.rank, r.name, r.points, r.points / 10 + '%', r.level])
      tr.insertCell().textContent = v;
  }
  const names = winners(rows);
  const period = monthly ? 'month' : 'week';
  const title = offset ? (rows[1]?.rank === 1 ? 'Joint winners' : 'Winner')
    : (rows[1]?.rank === 1 ? 'Joint leaders' : 'Leading this ' + period);
  $('champion').textContent = names
    ? (incomplete ? 'Partial results' : title) + ' · ' + names + ' · ' + rows[0].points + ' points'
    : 'No quiet time recorded for this ' + period + '.';
}
$('weekly').onclick = () => { monthly = false; board(0); };
$('monthly').onclick = () => { monthly = true; board(0); };
$('past').onclick = () => board(-1);
$('now').onclick = () => board(0);
$('summary').onclick = () => {
  release();
  board(0);
  const body = $('latest').tBodies[0];
  body.replaceChildren();
  for (const c of session.classes) {
    const row = body.insertRow();
    for (const value of [
      c.name,
      ...[c.mic, c.practice].map((r) => (r ? seconds(r.ms) : 'Not played')),
    ])
      row.insertCell().textContent = value;
  }
  $('cup').showModal();
};
const time = (ms) =>
  ms < 60000
    ? Math.ceil(ms / 1000) + 's'
    : Math.floor(ms / 60000) + 'm ' + Math.floor((ms % 60000) / 1000) + 's';
$('map').onclick = () => {
  release();
  const g = construction(selected());
  const total = g.work;
  $('atlasName').textContent = selected().name;
  $('atlasTitle').textContent =
    'Level ' +
    g.level +
    ' · ' +
    g.crowns +
    (bees ? ' completed hive' : ' completed district') +
    (g.crowns === 1 ? '' : 's');
  let previous = false;
  const toggle = $('previousDistrict');
  toggle.hidden = !g.crowns || total === g.crowns * 1800000;
  const currentDistrict = Math.max(0, Math.ceil(total / 1800000) - 1);
  const picker = $('districtList');
  $('districtPicker').hidden = !currentDistrict;
  picker.replaceChildren(...Array.from({length: currentDistrict+1}, (_,i) =>
    new Option((bees ? 'Hive ' : 'District ') + (i+1), String(i))));
  picker.value = String(currentDistrict);
  $('inventory').textContent = bees && restoration(total) ? 'Next · '+restoration(total).name : supplies(settlement(total, selected().total || 0));
  picker.onchange = () => district(Number(picker.value));
  function district(index = currentDistrict) {
    previous = index !== currentDistrict;
    picker.value = String(index);
    $('road').replaceChildren(...milestones.map((_,i) => {
      const li = document.createElement('li');
      li.textContent = (index*6+i < g.level ? '✓ ' : '') + roomTitle(index*6+i);
      return li;
    }));
    drawHome($('habitat'), previous ? (index+1) * 1800000 : total);
    toggle.textContent = previous
      ? (bees ? 'Return to current hive' : 'Return to current district')
      : (bees ? 'Show completed hive' : 'Show completed district');
  }
  district();
  toggle.onclick = () => {
    district(previous ? currentDistrict : currentDistrict-1);
  };
  $('nextRoom').textContent =
    time(selected().total || 0) +
    ' quiet · ' +
    population(g.helpers,g.work) +
    ' · ' +
    g.multiplier.toFixed(1) +
    '× speed · ' +
    time(g.left) +
    ' until ' +
    roomTitle(g.level) +
    '. Your workers stay with the colony.';
  $('atlas').showModal();
};
const scene = $('scene');
const garden = $('garden');
const hiveElement = $('hive');
const ants = createNest(garden), hive = createHive(hiveElement);
let nest = ants;
const natureHost=$('natureView'), cameraMode=$('cameraMode');
try {
  const saved=localStorage.getItem('lessonscope.class-cup.camera');
  if(['full','subtle','fixed','classic'].includes(saved))cameraMode.value=saved;
} catch {}
// URL flag used for original-art compatibility and the legacy renderer tests.
if(new URLSearchParams(location.search).get('art')==='classic')cameraMode.value='classic';
let lastVisual=null, naturalActive=false;
const artFailures=new Set();
const nature=createNatureView(natureHost,{
  onReady(){if(lastVisual)visualShow(...lastVisual);},
  onError(theme){artFailures.add(theme);if(lastVisual)visualShow(...lastVisual);}
});
function resetVisual(){
  expeditionView?.stop(); expeditionView=null;
  lastVisual=null;naturalActive=false;nature.stop();
}
function visualShow(g, state, ratio, quiet, response, playing, healthy){
  lastVisual=[g,state,ratio,quiet,response,playing,healthy];
  const theme=bees?'bees':'ants';
  const base=bees?null:colonyView(g.work,g.helpers);
  const rank=response?.rank??(bees?visibleRank(g.work,g.helpers):base.rank);
  const shown=response?.shown??g.work;
  const wet=bees
    ? rank>=1?Math.max(0,Math.min(1,(shown-10000)/3000)):response?.missing?Math.max(0,Math.min(1,shown/12000)):0
    : response?.wet??base.wet;
  if(cameraMode.value!=='classic'&&!artFailures.has(theme)&&nature.show({
    theme,camera:playing&&document.hidden?'fixed':cameraMode.value,quiet,work:g.work,level:g.level,fraction:g.fraction,rank,shown,wet,playing,healthy,missing:response?.missing||false
  })){
    if(!naturalActive){nest.stop();naturalActive=true;garden.hidden=hiveElement.hidden=true;if(playing)transformView(1)}
    return;
  }
  if(naturalActive){nature.stop();naturalActive=false;if(playing)transformView(1)}
  nest.show(g.work,state,ratio,g.helpers,quiet,response);
}
cameraMode.onchange=()=>{
  try{localStorage.setItem('lessonscope.class-cup.camera',cameraMode.value);}catch{}
  mapLabel(bees?'bees':'ants');
};
function openJournal(){
  release();
  const c=selected(),theme=bees?'bees':'ants',events=natureDiscoveries(theme,c?.total||0);
  $('journalNote').textContent=events.length
    ?events.length+' discoveries unlocked by completed mic rounds. Choose an event to replay.'
    :'Discover animals and life cycles as this class earns quiet time in completed mic rounds.';
  const list=$('journalEvents');list.replaceChildren();
  for(const event of events){
    const btn=document.createElement('button');btn.type='button';btn.className='wide journalEvent';
    btn.textContent=event.title;btn.onclick=async()=>{
      $('natureJournal').close();
      if(cameraMode.value==='classic'){cameraMode.value='full';mapLabel(theme);}
      if(nature.replay(event))return;
      // A classic view may have never loaded this habitat's artwork. Wait for
      // the selected habitat, rather than replaying against a different preview.
      try{
        await nature.prepare(theme);
        if(selected()!==c||(bees?'bees':'ants')!==theme||$('setup').hidden||cameraMode.value==='classic')return;
        if(!naturalActive&&lastVisual)visualShow(...lastVisual);
        if(!nature.replay(event))notice('Nature artwork is unavailable. Try again in a moment.');
      }catch{notice('Nature artwork could not load. You can still use the classic habitat.');}
    };
    list.append(btn);
  }
  $('natureJournal').showModal();
}
$('journal').onclick=openJournal;
$('pickAnt').onclick = () => { release(); mapLabel('ants'); };
$('pickBee').onclick = () => { release(); mapLabel('bees'); };
$('confirmHabitat').onclick = async () => {
  const c = selected(), month = monthKey();
  if (choosing || !c) return;
  if (month !== shownMonth) return refresh();
  release();
  choosing = true;
  const buttons = [...$('setup').querySelectorAll('button,select,input')].filter(b=>!b.disabled);
  buttons.forEach(b => b.disabled = true);
  const habitat = bees ? 'bees' : 'ants';
  notice('');
  try {
    if (cloud()) {
      const response = await fetch(endpoint + '/habitat', {
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id:c.id,month,habitat,offset:new Date().getTimezoneOffset()}),
        signal:AbortSignal.timeout(12000)
      });
      if (!response.ok && response.status !== 409) throw Error();
      const saved = await response.json();
      if (saved.id !== c.id || !saved.habitats?.[month]) throw Error();
      Object.assign(c,saved);
      if (response.status === 409) notice('This class already chose its home on another device.');
    } else {
      c.habitats ??= {};
      c.habitats[month] ??= habitat;
      persist();
    }
  } catch {
    notice('Choice unconfirmed. Check your connection and try again.');
  } finally {
    choosing = false;
    buttons.forEach(b => b.disabled = false);
    mapLabel(habitat);
  }
};
function checkMonth() {
  if (!round && !choosing && !$('setup').hidden && shownMonth !== monthKey()) {
    release();
    mapLabel();
  }
}
window.addEventListener('focus',checkMonth);
setInterval(checkMonth,60000);
const watch = $('watch');
watch.onclick = () => { if(naturalActive){const e=natureDiscoveries(bees?'bees':'ants',selected()?.total||0).filter(e=>e.kind==='cycle').at(-1); if(e)nature.replay(e); else openJournal();} else nest.replay(); };
const caption = $('caption');
const labels = {
  lit: 'Building',
  dim: 'Quieter, please',
  out: 'Ants sleeping',
  waiting: 'No signal',
};
let round, frame, mic, checkTimeout, paused;
function signalStatus(){
  if(mic?.track?.muted || mic?.track?.enabled===false)return 'Mic muted by device';
  if(mic && mic.context.state!=='running')return 'Audio suspended';
  return 'Waiting for mic input';
}

function resumeAudio(){
  if(mic && round && ['suspended','interrupted'].includes(mic.context.state))
    mic.context.resume().catch(()=>{});
}

// Once the audio graph reports levels, it owns sampling. Delayed port
// messages retain their audio timestamps even if delivered all at once.
async function startPulse(device) {
  const {context,analyser,track}=device;
  if (!context.audioWorklet || typeof AudioWorkletNode==='undefined') return;
  let node;
  try {
    await context.audioWorklet.addModule('/habitat-pulse.js?v=eco-e1e62191');
    if (mic!==device || !round) return;
    node=new AudioWorkletNode(context,'habitat-meter',{channelCount:1,channelCountMode:'explicit'});
    let offset=performance.now()-context.currentTime*1000;
    node.port.onmessage=({data:{end,level}})=>{
      if(mic!==device || !round || device.pulse!==node) return;
      const now=performance.now();
      const origin=now-context.currentTime*1000;
      // A stopped audio clock must not turn a sleep interval into silence.
      if(Math.abs(origin-offset)>240)offset=origin;
      const stamp=Math.min(now,offset+end*1000);
      if(stamp<=round.last)return;
      const valid=device.stream.active!==false && !track.muted && track.enabled &&
        track.readyState==='live' && context.state==='running';
      device.metering=true;
      clearTimeout(frame);
      tick(undefined,stamp,valid?level:null);
    };
    node.onprocessorerror=()=>{
      if(mic!==device || device.pulse!==node)return;
      node.disconnect();
      device.metering=false;
      clearTimeout(frame);
      frame=setTimeout(tick,80);
    };
    analyser.connect(node);
    node.connect(context.destination);
    device.pulse=node;
    context.onstatechange=()=>{if(mic===device)resumeAudio();};
    track.onunmute=()=>{if(mic===device)resumeAudio();};
  } catch {
    node?.disconnect();
  }
}

// A stopped audio context sends no messages. Keep the wall clock running,
// but withhold credit until real measurements resume.
function checkMeter(){
  if(!round || !mic?.metering)return;
  resumeAudio();
  const audioNow=mic.context.currentTime;
  if(mic.context.state!=='running'||mic.checkedTime===audioNow){
    tick(undefined,performance.now(),null);
  }else{
    mic.checkedTime=audioNow;
    frame=setTimeout(checkMeter,500);
  }
}
function release() {
  clearTimeout(frame);
  clearTimeout(checkTimeout);
  const previous = mic;
  mic = null;
  if(previous?.pulse){
    previous.context.onstatechange=null;
    previous.track.onunmute=null;
    previous.pulse.port.onmessage=null;
    previous.pulse.port.close();
    previous.pulse.disconnect();
  }
  previous?.stream?.getTracks().forEach((track) => track.stop());
  previous?.context.close().catch(() => {});
  notice('');
  $('calibrate').textContent = 'Check mic';
  $('check').hidden = true;
  $('start').disabled = !selected()?.habitats?.[monthKey()];
}

// Immersive round chrome. The hidden details keep using the same scoring
// and progress elements; opening the drawer never pauses or restarts a round.
const roundMain = document.querySelector('main');
const detailsToggle = $('detailsToggle'), roundDetails = $('roundDetails');
const fullscreenToggle = $('fullscreenToggle');
const cameraPanel=$('cameraPanel'),cameraButton=$('cameraToggle'),liveMode=$('liveMode');
const picture=natureHost.querySelector('canvas'), contacts=new Map();
let zoom=1,panX=0,panY=0;
function transformView(next=zoom){
  zoom=Math.max(1,Math.min(3,next));
  const clamp=(x,n)=>Math.min(n,Math.max(-n,x));
  panX=clamp(panX,picture.clientWidth*(zoom-1)/2);
  panY=clamp(panY,picture.clientHeight*(zoom-1)/2);
  picture.style.translate=panX+'px '+panY+'px';

  // The artwork uses translate(-50%, -50%) to center the canvas.
  picture.style.transform='translate(-50%, -50%) scale('+zoom+')';

  $('minus').disabled=zoom===1;$('plus').disabled=zoom===3;
  $('fit').textContent=zoom===1?'Fit view':Math.round(zoom*100)+'% · Fit';
  $('zoomHint').textContent=naturalActive?'Pinch to zoom. Drag to move around.':'Zoom is available with a nature camera.';
  for(const id of ['plus','minus','fit'])$(id).hidden=!naturalActive;
}
function setCamera(open){
  if(open){setRoundDetails(false);liveMode.value=cameraMode.value;transformView()}
  cameraPanel.hidden=!open;cameraButton.setAttribute('aria-expanded',String(open));
}
cameraButton.onclick=()=>setCamera(cameraPanel.hidden);
$('minus').onclick=()=>transformView(zoom-.25);
$('plus').onclick=()=>transformView(zoom+.25);
$('fit').onclick=()=>transformView(1);
liveMode.onchange=()=>{
  cameraMode.value=liveMode.value;
  try{localStorage.setItem('lessonscope.class-cup.camera',cameraMode.value)}catch{}
  if(lastVisual)visualShow(...lastVisual);
  transformView(1);
};
const span=()=>{
 const [a,b]=contacts.values();
 return b?Math.hypot(a.x-b.x,a.y-b.y):0;
};
natureHost.addEventListener('pointerdown',e=>{
 if(!round||contacts.size>=2)return;
 contacts.set(e.pointerId,{x:e.clientX,y:e.clientY});natureHost.setPointerCapture(e.pointerId);
});
natureHost.addEventListener('pointermove',e=>{
 const p=contacts.get(e.pointerId);if(!p)return;
 const old=span(),dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
 if(old>0)transformView(zoom*span()/old);
 else if(zoom>1){panX+=dx;panY+=dy;transformView()}
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])natureHost.addEventListener(event,e=>contacts.delete(e.pointerId));
window.addEventListener('resize',()=>{if(round)transformView()});
function setRoundDetails(open, restoreFocus=false) {
  if(open)setCamera(false);
  roundDetails.hidden = !open;
  detailsToggle.setAttribute('aria-expanded', String(open));
  detailsToggle.title = open ? 'Hide round details' : 'Show round details';
  if (restoreFocus) detailsToggle.focus({preventScroll:true});
}
detailsToggle.onclick = () => setRoundDetails(roundDetails.hidden);
scene.addEventListener('pointerdown', () => {
  if(round)setCamera(false);
  if (round && !roundDetails.hidden) setRoundDetails(false);
});
document.addEventListener('keydown', e => {
  if($('stopRound').open)return;
  if(e.key==='Escape'&&roundMain.classList.contains('board-only')){leaveRoundFullscreen();return}
  if(round&&e.key==='Escape'&&!cameraPanel.hidden){setCamera(false);cameraButton.focus();return}
  if (round && e.key==='Escape' && !roundDetails.hidden) {
    e.preventDefault();setRoundDetails(false,true);
  }
});
function fullscreenState() {
  const current = document.fullscreenElement === roundMain || roundMain.classList.contains('board-only');
  fullscreenToggle.hidden = false;
  fullscreenToggle.setAttribute('aria-pressed',String(current));
  const title = current?'Exit full screen':'Enter full screen';
  fullscreenToggle.setAttribute('aria-label',title);fullscreenToggle.title=title;
  $('fullscreenLabel').textContent=current?'Exit full screen':'Full screen';
}
function leaveRoundFullscreen() {
  contacts.clear();transformView(1);setCamera(false);
  $('stopRound').close();roundMain.classList.remove('board-only');fullscreenState();
  if(document.fullscreenElement===roundMain)document.exitFullscreen?.().catch(()=>{});
}
fullscreenToggle.onclick=async()=>{
  try {
    if(document.fullscreenElement===roundMain)await document.exitFullscreen();
    else if(roundMain.classList.contains('board-only'))roundMain.classList.remove('board-only');
    else if(document.fullscreenEnabled&&roundMain.requestFullscreen)await roundMain.requestFullscreen();
    else roundMain.classList.add('board-only');
  } catch { if(round&&!document.fullscreenElement)roundMain.classList.add('board-only'); }
  if(roundMain.classList.contains('board-only')){setCamera(false);setRoundDetails(false)}
  fullscreenState();
};
document.addEventListener('fullscreenchange',fullscreenState);
fullscreenState();

function reset() {
  setRoundDetails(false);leaveRoundFullscreen();
  delete document.body.dataset.round;
  release();
  round = null;
  scene.classList.remove('finished');
  document.body.classList.remove('focus');
  resetVisual();
  scene.replaceChildren(garden, hiveElement, natureHost, watch, caption);
  caption.textContent = 'Quiet time grows your colony';
  $('hud').hidden = $('live').hidden = $('result').hidden = true;
  $('summary').hidden = $('setup').hidden = false;
  refresh();
  if(selected()) ($('start').disabled?$('pickAnt'):$('start')).focus();
}

function failure() {
  const counted=!!round;
  if(round)reset();else release();
  notice(
    'Mic unavailable. Check browser permissions or try practice.'+(counted?' This round was not counted.':''),
  );
}

async function openMic(check) {
  if(round||choosing||!selected())return;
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
    $('check').scrollIntoView({block:'nearest'});
    $('start').disabled = !selected()?.habitats?.[monthKey()];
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
      const input = document.hidden ? null : volume();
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

function supplies(v) {
  if (bees) return ['Wax','Amber','Golden','Royal','Crystal'][v.tier] +
    ' comb · ' + v.seeds + ' pollen · ' + v.leaves + ' nectar · ' + v.sticks + ' honey · ' + v.water + ' water · ' + v.guards + ' guards';
  return v.wall + ' walls · ' + v.seeds + ' seeds · ' + v.leaves + ' leaves · ' +
    v.sticks + ' sticks · ' + v.water + ' water · ' + v.guards + (v.guards === 1 ? ' guard' : ' guards');
}
function write(id, text) {
  if ($(id).textContent !== text) $(id).textContent = text;
}
function dashboard(g) {
  const quiet = g.quiet;
  const v = settlement(g.work, quiet);
  const intro=bees?restoration(g.work):colonyRestoration(g.work);
  write('stores', intro ? habitatName()+' · '+intro.current : (bees ? 'Hive ' : 'District ') + Math.max(1, Math.ceil(g.work/1800000)) + ' · ' + (v.event ? (bees ? v.event.replace('Golden seed shower','Pollen shower') : v.event) + ' · ' : '') + supplies(v));
  if (round.manual) return;
  const n = round.level;
  write('reading', (n == null ? signalStatus() : 'Noise ' + Math.floor(n)) + ' / target ' + round.target);
  $('scale').style.setProperty('--volume', Math.min(1,n/(2*round.target)));
  $('scale').style.setProperty('--tone', n >= round.target ? '#ff997b' : '#85e7ba');
  const points = cupScore(selected(), round.week, round.earned, round.length);
  const rival = round.rival;
  const leading = !rival || points > rival.points;
  write('leader', !rival ? 'Only class this week' :
    leading ? 'Next best · ' + rival.name + ' · ' + rival.points :
    (points === rival.points ? 'Tied with ' : 'To beat · ') + rival.name + ' · ' + rival.points);
  write('pace', selected().name + ' · ' + points + ' / 1,000');
  const best = cupScore(selected(), round.week, round.earned + Math.max(0, round.remaining - (round.recovering ? round.wakeIn || 15 : 0)*1000), round.length);
  write('gap', !rival ? 'Setting the pace' : leading ? 'Leading by ' + (points-rival.points) :
    points === 1000 ? 'Joint first' : rival.points === 1000 ? (1000-points)+' to tie' :
    (rival.points-points+1) + ' to lead' + (best <= rival.points ? ' · next round' : ''));
}
function tick(initial,stamp,reading) {
  try {
    const input =
      round?.manual ? (paused ? 1000 : 0) : stamp!==undefined ? reading : initial ?? volume();
    if (!round) {
      $('level').textContent = input === null ? signalStatus() : Math.round(input);
      document.querySelector('meter').value = input || 0;
    } else {
      round.sample(
        stamp ?? (initial !== undefined ? round.start : performance.now()),
        input,
      );
      const left = Math.ceil(round.remaining / 1000);
      $('clock').textContent =
        Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
      $('earned').textContent = seconds(round.earned);
      document.querySelector('progress').value = round.earned;
      const ratio = round.level / round.target;
      const g = roundHabitat(round.earned,round.length);
      const response=round.meadow?.(round.last,input,round.target,g.work,g.helpers);
      visualShow(g, round.state === 'dim' && round.sleeping ? 'out' : round.state, ratio, g.quiet,response,true,round.state==='lit'&&Number.isFinite(input)&&input<round.target&&!response?.missing);
      expeditionView?.update(round.earned,round.state==='lit'&&Number.isFinite(input)&&input<round.target&&!response?.missing&&!paused,cameraMode.value);
      dashboard(g);
      const hatch = 'Hatch in ' + Math.ceil(g.nextHatch / 1000) + 's';
      const intro=bees?restoration(g.work):colonyRestoration(g.work);
      const status = response?.message || (intro ? intro.name+' in '+untilArrival(g.work,intro.remaining,round.earned,round.length)+'s' :
        population(g.helpers,g.work) +
        ' · ' +
        g.multiplier.toFixed(1) +
        '× · ' +
        hatch);
      if ($('crew').textContent !== status) $('crew').textContent = status;
      document.body.dataset.sound = round.state;

      const label = response?.missing ? 'Saved progress' : intro ? (bees?'Meadow recovery':'Underground recovery') : roomTitle(g.level) + ' in ' + time(g.left);
      if ($('milestone').textContent !== label)
        $('milestone').textContent = label;
      $('fill').style.transform = 'scaleX(' + (intro ? intro.fraction : g.fraction) + ')';
      caption.textContent =
        round.manual ? (paused ? 'Credit paused' : intro ? 'Restoring' : 'Building') :
        input===null ? signalStatus() : response?.missing && input>=round.target ? 'Quieter, please' : round.wakeIn ? 'Stay quiet · ' + round.wakeIn + 's' : intro && round.state==='lit' ? 'Restoring' : bees && round.state === 'out' ? (intro?'Paused':'Bees resting') : labels[round.state];
      if (!round.remaining) return finish();
    }
    frame = mic?.metering ? setTimeout(checkMeter,500) : setTimeout(tick,80);
  } catch {
    failure();
  }
}

function begin(manual, input = 0) {
  if (!manual && (!selected()?.habitats?.[monthKey()] || shownMonth !== monthKey())) {
    release();
    mapLabel();
    return notice('Confirm this month’s home before starting.');
  }
  paused = false;

  $('mode').textContent = manual ? 'MANUAL PRACTICE · UNRANKED' : 'MIC ROUND';
  $('current').textContent = selected().name;
  document.body.classList.add('focus');
  document.body.dataset.round=manual?'practice':'mic';
  setRoundDetails(false);fullscreenState();
  $('signal').append(caption);
  $('setup').hidden = $('summary').hidden = true;
  $('live').hidden = false;
  $('toggle').hidden = !manual;
  $('practiceLabel').hidden = !manual;
  $('toggle').textContent = 'Pause credit';
  $('toggle').setAttribute('aria-pressed','false');
  $('toggle').setAttribute('aria-label','Pause credit');
  detailsToggle.focus({ preventScroll: true });
  window.scrollTo(0, 0);

  const length = Number($('minutes').value) * 60000;
  document.querySelector('progress').max = length;
  $('goal').textContent = time(length * 0.75);
  round = new Round(performance.now(), session.target, manual, length);
  if(!manual) round.meadow=bees?meadowResponse():colonyResponse();
  const started = new Date();
  round.week = weekKey(started);
  round.month = monthKey(started);
  round.rival = standings(session.classes.filter(c => c !== selected()), round.week)[0];
  $('hud').hidden = false;
  $('noise').hidden = $('race').hidden = manual;
  expeditionView?.stop();
  expeditionView=surprises(scene,natureHost,bees?'bees':'ants',length);
  tick(input);
  if (!manual && round && mic) void startPulse(mic);
}

$('manual').onclick = () => {
  if (!$('editor').hidden) return notice('Create or select a class first.');
  release();
  begin(true);
};
$('start').onclick = () => openMic(false);
$('calibrate').onclick = () => openMic(true);
$('toggle').onclick = () => {
  if(!round?.manual)return;
  paused = !paused;
  round.sample(performance.now(), paused ? 1000 : 0);
  $('toggle').textContent = paused ? 'Resume credit' : 'Pause credit';
  $('toggle').setAttribute('aria-pressed',String(paused));
  $('toggle').setAttribute('aria-label',paused?'Resume credit':'Pause credit');
};
$('void').onclick = ()=>{if(round)$('stopRound').showModal()};
$('continueRound').onclick=()=>$('stopRound').close();
$('discardRound').onclick=()=>{if(round)reset()};
$('again').onclick=()=>{if(!$('retry').hidden&&!confirm('This round has not synced. Leave without retrying?'))return;reset()};
// Only active rounds continue listening away from the setup screen.
// Losing window focus (for example to PowerPoint) is not a signal loss.
document.addEventListener('visibilitychange', () => {
  if (!round && mic && document.hidden) release();
  resumeAudio();
  if (round && !mic?.metering && !document.hidden && performance.now()-round.last>=60) {
    clearTimeout(frame);
    tick();
  }
});
window.addEventListener('focus', () => {
  if(!round?.manual || document.hidden)return;
  clearTimeout(frame);
  tick();
});
window.addEventListener('pagehide', () => {
  if (round || mic) reset();
});

function finish() {
  setRoundDetails(false);leaveRoundFullscreen();
  delete document.body.dataset.round;
  release();
  const score = result(round.earned, round.manual, round.length);
  const start = construction(selected());
  const before = start.work;
  const g = construction(selected(), score.ms);
  const total = g.work;
  const born = g.helpers - start.helpers;
  $('sync').textContent = '';
  $('retry').hidden = true;
  if (cloud() && !score.manual)
    saveRound(selected(), {
      id: selected().id,
      token: crypto.randomUUID(),
      ms: score.ms,
      length: round.length,
      week: round.week,
      month: round.month,
      habitat: bees ? 'bees' : 'ants',
    });
  const week = round.week;
  const goal = time(round.length * 0.75);
  record(selected(), score, round.length, week, round.month);
  round = null;
  persist();
  $('kind').textContent = score.manual
    ? 'MANUAL PRACTICE · UNRANKED'
    : 'MIC ROUND';
  $('winner').textContent = selected().name;
  $('score').textContent =
    (score.ms > 120000 ? time(score.ms) : seconds(score.ms)) + ' within target';
  $('outcome').textContent =
    (score.manual ? '' : cupScore(selected(), week, 0, 0) + ' weekly points · ') + goal + (score.reached ? ' goal reached!' : ' goal not reached');

  const unlocked = Array.from(
    { length: g.level - growth(before).level },
    (_, i) => roomTitle(growth(before).level + i),
  );
  $('unlocks').textContent =
    (score.manual ? 'Preview only · ' : '') +
    (born
      ? born + (born === 1 ? ' helper hatched. ' : ' helpers hatched. ')
      : '') +
    (unlocked.length ? 'Unlocked ' + unlocked.join(', ') + '. ' : '') +
    time(g.left) +
    ' until ' +
    roomTitle(g.level) +
    '.';
  $('unlocks').textContent += expeditionView?.summary() || '';
  const names = winners(standings(session.classes, week));
  $('reward').textContent = score.manual
    ? 'Practice does not enter the Cup.'
    : names
      ? names +
        ' currently lead. The weekly winners choose a teacher-approved game next week.'
      : 'Bank quiet time to enter the Cup.';
  $('hud').hidden = $('live').hidden = true;
  $('summary').hidden = $('result').hidden = false;
  $('result').querySelector('details').open = false;
  scene.classList.add('finished');
  nest.stop();
  resetVisual();
  document.body.classList.remove('focus');
  const map = document.createElement('div');
  map.className = 'revealMap';
  scene.replaceChildren(map, caption);
  caption.textContent =
    (score.manual ? 'Preview · ' : '') +
    'Level ' +
    g.level +
    ' · ' +
    population(g.helpers,g.work);
  $('replay').onclick = () => drawHome(map, total, before);
  $('replay').onclick();
  $('again').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
refresh();
