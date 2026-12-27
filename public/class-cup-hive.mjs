import { growth } from './class-cup-growth.mjs';

const rooms = ['Pollen pantry', 'Nursery', 'Honey store', 'Spring pool', 'Guard balcony', 'Wax workshop'];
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
  return 'polygon(' + points.split(' ').map(pair => {
    const [x,y] = pair.split(',');
    return (x/4.8) + '% ' + (y/2.7) + '%';
  }).join(',') + ')';
}
// The tree occupies the middle 68% of the meadow. All paths use scene
// percentages so the flower, worker and wax edge stay aligned on resize.
const sites = [
  // centre X, top and bottom in palace pixels, number of deliveries
  [137,156,270,12], [146,0,105,18], [334,0,105,30],
  [344,155,270,30], [90,67,198,30], [390,66,194,60],
];
const flowers = [[11,56],[88,36],[7,38],[95,45],[5,74],[12,85]];
const roles = [
  ['honey',[64,22],[88,36]], ['nurse',[35,18],[49,60]],
  ['water',[65,79],[91,83]], ['guard',[26,50],[74,48]],
  ['pollen',[34,78],[6,74]], ['wax',[72,51],[94,44]],
  ['honey',[68,18],[11,85]], ['water',[62,81],[84,89]],
];
const clamp = n => Math.min(1,Math.max(0,n));
export function workSite(ms) {
  const {level,fraction,crowns} = growth(ms);
  const room = level % 6;
  const [x,top,bottom,count] = sites[room];
  const trip = Math.floor(ms/10000);
  const phase = ms%10000/10000;
  // Hold the last stroke until the room milestone. No separate animation
  // clock can advance construction during a pause or on a saved preview.
  const delivered = Math.floor(fraction*count+1e-8)+(phase>=.86?1:0);
  const edge = bottom-(bottom-top)*delivered/count;
  const y = bottom-(bottom-top)*(trip%count+.5)/count;
  return {level,crowns,room,phase,edge,delivered,
    target:[16+68*x/480,5+90*y/270],flower:flowers[trip%flowers.length]};
}

export function workerFrame(site,i,ms,asleep=false) {
  const [job,home,away] = i ? roles[i-1] : ['builder',site.target,site.flower];
  if (asleep) return {x:28+i*5.5,y:85+i%2*4,pose:'sleep',dir:1};
  const t = i ? (ms/(11500+i*750)+i*.371)%1 : site.phase;
  const out = t<.42;
  const p = clamp(out?t/.31:1-(t-.42)/.34);
  const k = p*p*(3-2*p);
  const dir = (away[0]>home[0]?1:-1)*(out?1:-1);
  const arc = Math.sin(Math.PI*k)*(out?-14:10);
  let x = home[0]+(away[0]-home[0])*k;
  let y = home[1]+(away[1]-home[1])*k+arc;
  let pose = job==='guard'?'guard':out?'empty':job;
  if (!i && !out) {
    pose = t<.67?'pollen':t<.76?'wax':t<.86 || (t>=.91 && t<.96)?'lift':'strike';
    // Place the hammer head on the new layer, not the worker's centre.
    if (t>=.67) {
      const approach = clamp((t-.67)/.09);
      x -= dir*4*approach;
      y -= 6*approach;
    }
  }
  return {x,y:Math.max(10,Math.min(90,y)),pose,dir};
}
const poses = ['wax','lift','strike','guard','nurse','honey','water','sleep'];
function paintWorker(f,frame) {
  const {x,y,pose,dir} = frame;
  f.style.transform = 'translate('+x+'cqw,'+y+'cqh) translate(-50%,-50%)';
  const sprite = f.firstElementChild;
  sprite.style.transform = 'scaleX('+dir+')';
  if (f.dataset.pose===pose) return;
  f.dataset.pose=pose;
  const n=poses.indexOf(pose);
  sprite.className=n<0?'wings':'workerPose';
  sprite.style.backgroundPosition = n<0 ? '0 '+(pose==='empty'?100:0)+'%' :
    (n%4*100/3)+'% '+(n<4?0:100)+'%';
}
function build(el) {
  el.innerHTML = `<div class="comb" role="img"><div class="tree">
    <div class="wax throne"></div>
    ${shapes.map((points,i)=>`<div class="layer"><div class="wax cell"></div></div>`).join('')}
    <div class="wax complete"></div>
    <div class="ripples"></div>
    <div class="jarLight"></div><div class="crownLight"></div>
    <div class="forgeSpark"></div>
    <div class="sunflecks">${Array.from({length:16},(_,i)=>`<i></i>`).join('')}</div>
    </div><div class="waxFlash"></div>
    ${'<div class="flight"><i></i></div>'.repeat(9)}
    <div class="birth"><div class="shell"></div><i class="wings"></i></div>
    <div class="trophies"></div></div>`;
  el.querySelector('.throne').style.clipPath = clip('149,101 241,46 330,101 330,164 281,202 200,202 149,163');
  el.querySelectorAll('.cell').forEach((cell,i) => {
    cell.style.clipPath = clip(shapes[i]);
  });
  el.querySelectorAll('.sunflecks i').forEach((m,i) => {
    m.style.left = (8+i*23%84)+'%';
    m.style.top = (24+i*37%73)+'%';
    m.style.animationDelay = -i*.71+'s';
  });
  el.querySelectorAll('.flight').forEach((f,i) => {
    f.style.setProperty('--size', (i ? 9 : 13)+'%');
  });
  return el.firstElementChild;
}
export function createHive(el) {
  let stage, previous, last, flights, cells;
  let releaseEgg, previewTimer;
  function replay() {
    if (!stage) return;
    const birth = stage.querySelector('.birth');
    birth.classList.remove('hatching');
    void birth.offsetWidth;
    birth.classList.add('hatching');
    clearTimeout(releaseEgg);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches)
      releaseEgg = setTimeout(() => birth.classList.remove('hatching'),1800);
  }
  return {
    replay,
    stop() {
      clearInterval(previewTimer);
      el.hidden = true;
      clearTimeout(releaseEgg);
      stage?.querySelector('.birth').classList.remove('hatching');
      previous = last = null;
    },
    show(ms,state,ratio,helpers=0,quiet=0) {
      el.hidden = false;
      if (!stage) {
        stage = build(el);
        flights = stage.querySelectorAll('.flight');
        cells = stage.querySelectorAll('.cell');
      }
      const site = workSite(ms);
      const {level,crowns,room,edge,delivered} = site;
      const asleep = ['out','rest','waiting'].includes(state);
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      clearInterval(previewTimer);
      // The setup screen demonstrates the trip without changing saved work.
      // Static map snapshots and live rounds never need their own timer.
      if (state==='preview' && el.id==='hive' && !reduced) {
        const start = performance.now();
        previewTimer = setInterval(()=>{
          if (document.hidden || !el.isConnected) return;
          const time = performance.now()-start;
          const preview = {...site,phase:time%10000/10000};
          flights.forEach((f,i)=>{
            if (!f.hidden) paintWorker(f,workerFrame(preview,i,time));
          });
        },80);
      }
      flights.forEach((f,i)=>{
        f.hidden = i>helpers;
        if (f.hidden) return;
        const frame = workerFrame(site,i,ms,asleep);
        if (reduced && !asleep) {
          const [x,y] = i ? roles[i-1][1] : site.target;
          Object.assign(frame,{x,y,pose:i?roles[i-1][0]:'wax'});
        }
        paintWorker(f,frame);
      });
      const flash = stage.querySelector('.waxFlash');
      flash.hidden = asleep || reduced || flights[0].dataset.pose!=='strike';
      if (!flash.hidden) {
        flash.style.left = site.target[0]+'%';
        flash.style.top = site.target[1]+'%';
      }
      const complete = crowns>0 && ms%1800000===0;
      const signature = [state, level, delivered,complete,helpers,Math.floor(quiet/10000)].join('/');
      if (last === signature) return;
      last = signature;
      stage.classList.toggle('sleeping', asleep);
      stage.classList.toggle('slow',state==='dim');
      stage.classList.toggle('bloom',quiet >= 90000 && quiet%90000<10000);
      stage.classList.toggle('full',complete || (room===5 && delivered===60));
      stage.classList.toggle('busy',helpers>=4);
      stage.setAttribute('aria-label', 'Honey Kingdom · Queen and '+(1+helpers)+' workers · '+level+' rooms');
      stage.querySelector('.throne').style.opacity = level >= 1 ? 1 : 0;
      cells.forEach((cell,i)=>{
        const built = complete || i<room;
        cell.style.opacity = built || (i===room && delivered>0) ? 1 : 0;
        cell.parentElement.style.clipPath = 'inset('+(built?0:i===room?edge/2.7:100)+'% 0 0)';
      });
      stage.querySelector('.ripples').hidden = !complete && room<4;
      stage.querySelector('.jarLight').hidden = !complete && room<3;
      stage.querySelector('.crownLight').hidden = level<1;
      stage.querySelector('.forgeSpark').hidden = !complete && room!==5;
      const awards = stage.querySelector('.trophies');
      awards.textContent = crowns ? '⬢ '.repeat(Math.min(8,crowns)) + '· '+crowns+' '+(crowns===1?'hive':'hives') : '';
      if (previous != null && helpers>previous && state!=='preview') replay();
      previous = helpers;
    }
  };
}
export function hiveMap(el,ms) {
  const hive = createHive(el);
  hive.show(ms,'preview',1,Math.min(6,growth(ms).level));
}
