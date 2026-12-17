const CodeVoyage=(()=>{
  function obstacle(f,m) {
    const x=f.x+[0,1,0,-1][f.d],y=f.y+[-1,0,1,0][f.d];
    if(x<0||x>=m.size||y<0||y>=m.size)return 'edge';
    return m.water.some(([a,b])=>a===x&&b===y)?'water':'rock';
  }
  function feedback(run,m) {
    const f=run.frames?.at(-1);
    if(run.success||!f||m.hideTreasure||!m.chest)return run.reason;
    if(f.event==='blocked')return {
      edge:'That move goes off the island. Which way could you turn first?',
      water:'There’s water ahead! Try a turn before that move.',
      rock:'A rock blocks the next step. Look for a way around it.'
    }[obstacle(f,m)];
    if(!f.carrying&&f.x===m.chest[0]&&f.y===m.chest[1])return 'You’re on the chest! Add Collect here.';
    return run.reason;
  }
  const worlds=[
    ['Sunny Shores','#58c2e2','#ffec95','#167994','#ffedb0','#e4b472'],
    ['Coconut Cove','#5bcfc2','#ffdc99','#147769','#fff1b6','#e6bd70'],
    ['Skull Island','#7f79b4','#ffac97','#466198','#ffdeb5','#d6a877'],
    ['Crocodile Creek','#97d4b2','#f4ffbb','#307b6e','#faf1ad','#c6c478'],
    ['Volcano Island','#a24562','#ffac57','#504573','#ffe0a6','#db906d'],
    ['Frozen Harbour','#5b85be','#c2ffff','#257394','#f3ffff','#acdbe9'],
    ['Haunted Lagoon','#453376','#99ffcc','#405280','#d6e9c7','#afbb9a'],
    ['Kraken’s Reach','#38326c','#ffa588','#374578','#ffe1b9','#ce9485']
  ];
  const landmarks=[
    '<path fill="#fff3d0" d="M242 78l4-39h11l4 39z"/><path fill="#b34340" d="M242 41l10-11 9 11zm2 10h14v8h-14z"/>',
    '<use href="#cqPalm" transform="translate(198 8) scale(.8)"/>',
    '<path fill="#ecdbaf" d="M242 75v-9a19 19 0 1 1 23 0v9z"/><circle cx="246" cy="55" r="6"/><circle cx="261" cy="55" r="6"/>',
    '<path fill="#345f39" d="M197 81q25-12 39-8l6-11 8 9 9-11 9 10 30 11z"/><circle cx="246" cy="69" r="3" fill="#fff499"/>',
    '<path fill="#65334b" d="M181 79l53-39h28l44 39z"/><path fill="#ff7843" d="M228 44l8-7h25l7 9-15-3 7 23-16-21-29 18z"/><g class="cq-cinders" fill="#ffde7a"><circle cx="245" cy="22" r="3"/><circle cx="258" cy="28" r="2"/><circle cx="230" cy="12" r="2"/></g>',
    '<path fill="#9cd2ef" d="M187 81l56-67 53 67z"/><path fill="white" d="M215 47l28-33 30 38-24-10-10 12-8-14z"/>',
    '<path d="M221 78V42h9v12h12V28h11v21h7V33h9v45z"/><path stroke="#f0ff98" stroke-width="4" d="M247 37v8m17 10v7m-38-4v5"/>',
    '<path fill="none" stroke="#ac467b" stroke-linecap="round" stroke-width="13" d="M217 80q56-17 23-42t-15 5M258 78q43-47 42-11"/>'
  ];
  function art(n) {
    return `<svg viewBox="0 0 360 110" preserveAspectRatio="xMidYMid slice" fill="#14394b">
      <defs>
       <linearGradient id="cqSky" x2="0" y2="1"><stop stop-color="var(--cq-sky)"/><stop offset="1" stop-color="var(--cq-sun)"/></linearGradient>
       <g id="cqPalm"><path fill="#603f35" d="M54 91Q72 67 58 36L63 35Q80 64 65 91Z"/>
       <path fill="#15595a" d="M61 36Q49 5 27 24Q49 20 57 37Q23 21 24 53Q39 38 56 40Q34 48 50 67L62 40Q79 48 80 63Q95 37 68 38Q90 27 101 41Q97 15 67 32Q84 11 68 9Z"/></g>
      </defs>
      <rect width="360" height="106" fill="url(#cqSky)"/><circle cx="161" cy="52" r="29" fill="var(--cq-sun)"/>
      <path opacity=".25" d="M0 72L66 40L102 69L128 54L192 74L269 50L293 63L331 36L360 69V92H0Z"/>
      <rect y="73" width="360" height="42" fill="var(--cq-ocean)"/>
      <g class="cq-surf" stroke="#fff6ce" opacity=".7" stroke-width="2"><path d="M84 82h47m9 6h39m-12-10h18m-62 20h77m19 4h42m17-8h30"/></g>
      ${landmarks[n]}
      <path fill="var(--cq-sand)" d="M0 95Q53 68 113 95ZM195 84Q242 64 331 84Z"/>
      <g class="cq-palm"><use href="#cqPalm"/></g>
      <g class="cq-bob"><path d="M120 74h60l-13 11h-34Z"/><path stroke="#482c36" stroke-width="3" d="M151 75V26"/>
      <path fill="#fffbda" d="M147 33L125 69H147ZM155 35V69H177Z"/><path fill="#cf4041" d="M151 24l19 4-19 5Z"/></g>
      <g class="cq-gulls" fill="none" stroke="#20435a" stroke-width="2"><path d="M29 28q7-4 11 3q3-7 11-5M56 16q6-4 10 2q5-6 11-3"/></g>
    </svg>`;
  }
  function board(el) {
    el._previous=null;
    el.classList.add('cq-board');
    for(const tile of el.querySelectorAll('.water')) {
      const fish=document.createElement('i');fish.className='cq-fish';
      fish.setAttribute('aria-hidden','true');tile.append(fish);
    }
    const p=el.querySelector('.pirate');
    p.insertAdjacentHTML('beforeend','<span class="cq-reaction" aria-hidden="true"></span><span class="cq-buddy" aria-hidden="true"></span>');
    for(const pose of p.querySelectorAll('.pirate-view')){
      const boot=pose.querySelector('ellipse + path');
      if(boot){
        const toe=boot.cloneNode();
        const front=pose.matches('.face-south,.face-north');
        boot.setAttribute('d',front?'M20 54h10v14H16l4-6z':'M25 53h9v11h13v5H23z');
        toe.setAttribute('d',front?'M34 54h10l4 14H34z':'M15 51h9l-2 14h12v4H11z');
        boot.classList.add('cq-heel');toe.classList.add('cq-toe');boot.after(toe);
      }
      pose.querySelector('path[stroke^="var(--pirate-skin"]')?.classList.add('cq-arm');
      pose.querySelectorAll('circle[r="2"]').forEach(c=>c.classList.add('cq-eye'));
      pose.querySelector('path[stroke="#754830"]')?.classList.add('cq-mouth');
    }
  }
  function create(getAudio){
    const $=id=>document.getElementById(id),body=document.body,gear=$('crewGear');
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    let muted=false,paused=false,light=false,previousTime=0,slow=0;
    let current=-1, locker='',gearData='',outfit=0,stage,coins=0;
    function sample(t){
      const dt=t-previousTime;previousTime=t;
      if(dt>0&&dt<400)slow=Math.min(80,Math.max(0,slow+(dt>31?4:-1)));
      if(light?slow===0:slow>=64){
        light=!light;body.classList.toggle('cq-light',light);
      }
    }
    let sounded=-100;
    function play(kind) {
      if(muted||paused||document.hidden)return;
      try{
        const a=getAudio();if(!a||a.state!=='running')return;
        const t=a.currentTime;
        if(t-sounded<.07&&kind!=='debug')return;
        sounded=t;
        const notes={move:[165],blocked:[110,76],miss:[264,196],collect:[660,988,1320],boom:[108],debug:[523,659,784,1047]}[kind];
        if(!notes)return;
        notes.forEach((freq,i)=>{
          const o=a.createOscillator(),g=a.createGain(),start=t+i*.083;
          const boom=kind==='boom',len=boom?.32:kind==='move'?.085:.19;
          o.type=boom?'triangle':'sine';o.frequency.setValueAtTime(freq,start);
          if(boom||kind==='move')o.frequency.exponentialRampToValueAtTime(boom?32:86,start+len);
          g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(boom?.12:.045,start+.01);
          g.gain.exponentialRampToValueAtTime(.0001,start+len);
          o.connect(g);g.connect(a.destination);o.start(start);o.stop(start+len+.01);
        });
      }catch{/* Sound is optional on managed devices. */}
    }
    const battle=Kraken.create($('kraken'),play);
    function step(el,f,success,replay){
      const p=el.querySelector('.pirate'),prev=el._previous;
      el._previous=f;
      const blocked=f.event==='blocked',oops=blocked||f.event==='miss';
      const loot=f.event==='collect',cheer=success||loot;
      const wonder=!f.carrying&&f.x===el._mission.chest?.[0]&&f.y===el._mission.chest?.[1]&&!el._mission.hideTreasure;
      p.dataset.mood=cheer?'cheer':oops?'oops':wonder?'wonder':'';
      const reaction=p.querySelector('.cq-reaction');
      reaction.textContent=cheer?'✦':blocked?({water:'💦',rock:'💥',edge:'!'})[obstacle(f,el._mission)]:oops||wonder?'?':'';
      if(!prev||!f.event||f.event==='start'||paused)return;
      if(['move','blocked','miss','collect'].includes(f.event))play(f.event);
      if(reduced.matches||!p.animate)return;
      const ms=replay?245:435;
      if(f.event==='move'){
        const gap=parseFloat(getComputedStyle(el).columnGap)||0;
        const offset=n=>'calc('+(100*n)+'% + '+(n*gap)+'px)';
        const x=offset(prev.x-f.x),y=offset(prev.y-f.y);
        p.animate([{translate:x+' '+y},{translate:'0px 0px'}],{duration:ms,easing:'ease-in-out'});
        if(light)return;
        const pose=p.querySelector('.face-'+p.dataset.facing);
        for(const [part,angle] of [['.cq-toe',26],['.cq-heel',-28],['.cq-arm',24]]){
          pose?.querySelector(part)?.animate({rotate:[0,angle,-angle,0].map(v=>v+'deg')},ms);
        }
        p.querySelector('svg').animate({translate:['0 0','0 -7%','0 0','0 -7%','0 0']},ms);
      }else if(oops||cheer||f.event==='right'||f.event==='left'){
        const dir=f.event==='left'?-1:1;
        p.animate(oops?{translate:['0 0','-8% 0','6% 0','-3% 0','0 0']}:
          cheer?{translate:['0 0','0 7%','0 -24%','0 0']}:
          {rotate:['0deg',dir*13+'deg','0deg']},ms);
        if(cheer||oops)reaction.animate({scale:[.2,1.5,1]},ms);
      }
    }
    function dress(index){
      outfit=index;body.dataset.outfit=String(index);
      Array.from($('outfits').children).forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===index)));
    }
    $('locker').onclick=()=>gear.showModal();
    function updateLocker(s,p){
      const id='cq-gear/'+s.id+'/'+p.id;
      coins=p.coins||0;
      const key=[id,coins,...(p.badges||[])].join('|');
      if(key===gearData)return;
      gearData=key;
      if(locker!==id){
        locker=id;outfit=0;
        try{outfit=Number(sessionStorage.getItem(id))||0;}catch{}
      }
      $('locker').textContent='Gear · 🪙 '+coins;
      $('loot').textContent=coins+' coins · Choose your look';
      $('ribbons').textContent=p.badges?.length?'Badges · '+p.badges.join(' · '):'Solve a mission with Repeat to earn a badge.';
      const names=['⚓ Deckhand','👑 Golden hat','🦜 Parrot','⛵ Royal sails','🐒 Monkey'];
      $('outfits').replaceChildren(...names.map((name,i)=>{
        const button=document.createElement('button');
        button.disabled=coins<i*5;
        button.textContent=name+(button.disabled?' · '+i*5+' coins':'');
        button.onclick=()=>{
          dress(i);
          try{sessionStorage.setItem(id,String(i));}catch{}
          play('collect');
        };
        return button;
      }));
      dress(Number.isInteger(outfit)&&outfit>=0&&outfit<names.length&&coins>=outfit*5?outfit:0);
    }
    function sync(s,p,teacher,training,sound){
      muted=!sound;
      paused=s?.phase==='paused';
      body.classList.toggle('cq-paused',paused);
      const who=!!(s&&p?.joined&&!training&&!teacher);
      $('locker').hidden=!who;
      const key=s&&s.id+'/'+s.round+'/'+s.phase;
      if((key!==stage||!who)&&gear.open)gear.close();
      stage=key;
      if(who)updateLocker(s,p);
      else{gearData='';delete body.dataset.outfit;}
      if(!s){
        current=-1;delete body.dataset.world;$('kraken').hidden=true;return;
      }
      if(!s.raid)$('kraken').hidden=true;
      const index=Math.max(0,(s.round||1)-1)%worlds.length;
      const [name,...palette]=worlds[index];
      if(current!==index){
        current=index;body.dataset.world=String(index);
        ['sky','sun','ocean','sand','shade'].forEach((k,i)=>body.style.setProperty('--cq-'+k,palette[i]));
        $('seascape').innerHTML=art(index);
      }
      if(training)return;
      $('round').textContent+=' · '+name;
      if(s.scoring==='mastery'||s.raid)$('livesStatus').hidden=true;
      if(s.raid){
        if(!$('ready').disabled)$('ready').textContent='Ready ⚓';
        const goal=s.raid.crew===1?'One successful mission fires your cannon':'Crew goal · '+s.raid.target+' successful missions from '+s.raid.crew+' captains';
        $('versus').textContent=goal+' · Each success fires a cannon!';
        if(!$('stage').hidden){
          $('stageTitle').textContent='Take on the Kraken together!';
          $('stageNames').textContent=goal+' · No lives lost';
        }
        $('rivalStatus').textContent='Your whole class is on the same team. Every correct solution helps!';
      }else{
        const rule={speed:'First correct submission wins',efficiency:'Fewest actions wins · Repeat counts every action',mastery:'Each success earns a star · No lives lost'}[s.scoring||'speed'];
        $('versus').textContent+=($('versus').textContent?' · ':'')+rule;
      }
    }
    return {board,step,sync,sample,play,mute(value){muted=value;},
      animate(s,t){battle(s,t,reduced.matches||light);}};
  }
  return {feedback,obstacle,create};
})();
if(typeof module==='object')module.exports=CodeVoyage;
