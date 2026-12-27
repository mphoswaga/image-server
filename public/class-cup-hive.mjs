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
function bee(index) {
  return '<div class="flight lane'+index%4+'"><i class="wings"></i></div>';
}
function build(el) {
  el.innerHTML = `<div class="comb" role="img">
    <div class="wax throne"></div>
    ${shapes.map((points,i)=>`<div class="wax cell"></div>`).join('')}
    <div class="wax complete"></div>
    <div class="ripples"></div>
    <div class="jarLight"></div><div class="crownLight"></div>
    <div class="forgeSpark"></div>
    <div class="sunflecks">${Array.from({length:16},(_,i)=>`<i></i>`).join('')}</div>
    ${Array.from({length:9},(_,i)=>bee(i)).join('')}
    <div class="birth"><div class="shell"></div><i class="wings"></i></div>
    <div class="trophies"></div></div>`;
  el.querySelector('.throne').style.clipPath = clip('149,101 241,46 330,101 330,164 281,202 200,202 149,163');
  el.querySelectorAll('.cell').forEach((cell,i) => {
    cell.style.clipPath = clip(shapes[i]);
    cell.style.transformOrigin = [28,31,70,72,19,81][i]+'% '+[78,18,18,79,47,48][i]+'%';
  });
  el.querySelectorAll('.sunflecks i').forEach((m,i) => {
    m.style.left = (8+i*23%84)+'%';
    m.style.top = (24+i*37%73)+'%';
    m.style.animationDelay = -i*.71+'s';
  });
  el.querySelectorAll('.flight').forEach((f,i) => {
    f.style.setProperty('--delay', -i*2.17+'s');
    f.style.setProperty('--size', (i ? 9+i%3 : 17)+'%');
    f.style.setProperty('--duration', (9+i%5)+'s');
  });
  return el.firstElementChild;
}
export function createHive(el) {
  let stage, previous, last, flights, cells;
  let releaseEgg;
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
      const {level,fraction,crowns} = growth(ms);
      const step = level + fraction;
      const signature = [state, level, Math.floor(fraction*50),helpers,Math.floor(quiet/10000)].join('/');
      if (last === signature) return;
      last = signature;
      const asleep = ['out','rest','waiting'].includes(state);
      stage.classList.toggle('sleeping', asleep);
      stage.classList.toggle('slow',state==='dim');
      stage.classList.toggle('bloom',quiet >= 90000 && quiet%90000<10000);
      stage.classList.toggle('full',level>=6);
      stage.classList.toggle('busy',helpers>=4);
      stage.setAttribute('aria-label', 'Honey Kingdom · Queen and '+(1+helpers)+' workers · '+level+' rooms');
      stage.querySelector('.throne').style.opacity = step >= 1 ? 1 : 0;
      cells.forEach((cell,i)=>{
        const progress = Math.min(1,Math.max(0,step-i));
        cell.style.opacity = Math.min(1,progress*2);
        cell.style.transform = 'scale(' + (.68+.32*progress) + ')';
      });
      stage.querySelector('.ripples').hidden = level<4;
      stage.querySelector('.jarLight').hidden = level<3;
      stage.querySelector('.crownLight').hidden = level<1;
      stage.querySelector('.forgeSpark').hidden = level<6;
      flights.forEach((f,i)=>f.hidden = i>helpers);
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
