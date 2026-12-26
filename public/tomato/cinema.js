// Playback and decoration only. Never advance the match or hold a player input.
const Lantern = (() => {
  let reel, handle, ending, lightKey, transformedAt, radio, nextCall=-1;
  const voices = new Map();
  const get = id => document.getElementById(id);
  const radioText = {
    charge:"He's charging! Move sideways!",
    beam:"Watch the beam! Fly clear!",
    vortex:"Stay clear of the vortex!",
    shield:"Answer together! Break that shield!",
  };
  function saved(m) {
    return !!(m.defense && m.w && (m.squads ? m.squads.some(g=>g.won) : m.defense.won));
  }
  // Brightness represents city lights, not extra shield points. An escaping
  // boss costs 20 shield points. A cleared sector restores part of the network.
  function lights(d,boss) {
    const cleared=Math.max(0,d.stage-(boss?1:0)-(100-d.earth)/20);
    const progress=boss?1-boss.health/100:0;
    return Math.min(.93, (.09+.185*(cleared+progress))*(d.earth/100));
  }
  function stopFilm() {
    cancelAnimationFrame(handle);
    if(reel){
      reel.canvas.hidden=true;
      if(typeof StoryAudio!=="undefined")StoryAudio.stop();
      reel.voice?.pause();
      reel.bus?.disconnect();
    }
    reel=null;
    const motion=get("enableStory");
    if(motion)motion.hidden=true;
  }
  function film(id,start,paint,still=false,pose) {
    stopFilm();
    const canvas=get(id),c=canvas.getContext('2d');
    if(!c)return;
    const small=arena.reduced || arena.preflight?.slow || innerWidth<740;
    const resolution=small?.6:1;
    const ratio=innerWidth/Math.max(innerHeight,1);
    const height=Math.max(675,Math.min(2160,1200/ratio));
    let scale=Math.min(resolution,Math.sqrt(840000/(1200*height)));
    function resize(){
      canvas.width=Math.round(1200*scale);canvas.height=Math.round(height*scale);
    }
    resize();
    const now=performance.now();
    // Accumulate frame deadlines so a 60 Hz display shows 30 evenly spaced
    // frames. Skip missed slots rather than replaying frames after a stall.
    const motion=get("enableStory");
    const quiet=()=>arena.storyQuiet ?? arena.quiet;
    if(motion)motion.hidden=still || !quiet();
    let period=arena.reduced || arena.preflight?.slow ? 50 : 1000/30;
    let next=now,slow=0,lastPose;
    const job=reel={canvas,start:now-start*1000};
    canvas.hidden=false;
    function draw(at) {
      if(job!==reel)return;
      const time=Math.max(0,(at-job.start)/1000);
      if(!document.hidden && at+1>=next){
        if(!quiet() && at-next>24)slow++;
        else slow=Math.max(0,slow-1);
        if(slow>=4 && scale>.48){
          scale=Math.max(.48,scale*.75);
          resize();slow=0;period=50;
        }
        const step=quiet()?250:period;
        next+=step*(1+Math.floor((at+1-next)/step));
        // Reduced motion holds the painted frame. Audio and captions still
        // follow the live clock, including while the illustration is held.
        const key=quiet() && pose ? pose(time) : undefined;
        const redraw=key===undefined || key!==lastPose;
        lastPose=key;
        if(redraw){
          c.setTransform(scale,0,0,scale,0,0);
          c.fillStyle='#060d28';c.fillRect(0,0,1200,height);
          c.save();
          if(height>675)c.translate(0,(height-675)*.35);
        }
        paint(c,time,quiet(),redraw);
        if(redraw)c.restore();
      }
      if(!still)handle=requestAnimationFrame(draw);
    }
    draw(now);
  }
  // One local instrument per film. Drive notes from the same clock as the
  // pictures so that a background tab never builds a backlog of sound.
  const theme=[0,7,14,16,12,7,9,4,5,12,19,17,16,12,7,2];
  const keys=[-2,-7,3,0,-5,5,0,-2];
  function accompany(t,key=5){
    if(!reel||arena.muted||document.hidden)return;
    const ctx=arena.audio?.state==="running"?arena.audio:director.audio;
    if(!ctx||ctx.state!=="running")return;
    const pulse=Math.floor(t*(key===1||key===4?3.2:2.5));
    if(reel.pulse===pulse)return;
    reel.pulse=pulse;
    const root=196*Math.pow(2,keys[key]/12);
    const minor=key<5||key===7||key===5&&t>=10&&t<26;
    if(!reel.bus){
      reel.bus=ctx.createGain();
      reel.bus.gain.value=.48;
      reel.bus.connect(ctx.destination);
    }
    function note(frequency,volume,hold,type){
      const now=ctx.currentTime;
      const wave=ctx.createOscillator(),gain=ctx.createGain();
      wave.frequency.value=frequency;
      wave.type=type;
      wave.connect(gain);gain.connect(reel.bus);
      gain.gain.setValueAtTime(0,now);
      gain.gain.linearRampToValueAtTime(volume,now+.04);
      gain.gain.exponentialRampToValueAtTime(.0001,now+hold);
      wave.start(now);wave.stop(now+hold+.02);
    }
    let n=theme[pulse%16];
    if(minor&&(n===4||n===9||n===16))n--;
    if(pulse%4===0)note(root*(pulse%16<8?.5:.667),.057,1.8,"triangle");
    note(root*Math.pow(2,n/12),pulse%4?.029:.048,.91,key===1?"triangle":"sine");
    if(pulse%8===2)note(2*root*Math.pow(2,n/12),.017,.62,"sine");
  }
  function opening(ms,voice,defense=true,sound=true) {
    const elapsed=FleetRules.briefingDuration(defense)-ms;
    if(reel?.canvas.id==='lanternOpen'){
      reel.start=performance.now()-elapsed;
      return;
    }
    const blocked=()=>{get("sound").textContent="Play audio"};
    film('lanternOpen',elapsed/1000,(c,t,quiet,redraw)=>{
      if(defense&&t<32&&sound) StoryAudio.sync("prologue",t,voice.muted,blocked);
      if(redraw)Adventure.opening(c,t,arena.assets,voice,quiet,!defense);
      if(defense&&t<32&&sound&&!voice.muted)accompany(t);
    },false,t=>Adventure.pose(defense?"open":"tag",t));
  }
  function stopVoice(){
    if(radio)radio.pause();
    radio=null;
  }
  function reset(){
    stopFilm();stopVoice();nextCall=-1;lightKey=null;transformedAt=null;
    const sheet=get('homecoming');
    if(sheet?.open)sheet.close();
    clearTimeout(ending);ending=null;
    get('order').removeAttribute('data-sol');
    get('heroes').hidden=true;
  }
  function sync(m,fresh) {
    if(fresh||m.phase==='ended'||m.phase==='lobby'){
      if(m.phase!=='lobby'||!m.briefingMs)reset();
    }
    if(m.phase!=='play'||m.defense?.remaining||m.waiting)stopVoice();
    if(m.phase==='lobby' && m.defense && m.you<0 && !navigator.connection?.saveData){
      for(const id of Object.keys(radioText)){
        const src=FleetVoices['sol_'+id]?.src;
        if(!src||voices.has(id))continue;
        const a=new Audio();a.preload='auto';a.src=src;voices.set(id,a);
      }
    }
  }
  function update(f,boss) {
    const d=f.defense;
    const light=Math.round(lights(d,boss)*32);
    if(light!==lightKey){
      const c=get('nightEarth').getContext('2d');
      if(c){
        c.clearRect(0,0,112,112);
        LanternArt.earth(c,56,56,46,light/32,0,true);
      }
      lightKey=light;
    }
    if(!boss||!d.rage||d.stage!==5)transformedAt=null;
    else if(transformedAt==null)transformedAt=f.time;
  }
  function call(f,boss,warning,taunting,hint){
    const d=f.defense,order=get('order');
    const id=d.barrier?'shield':warning?({2:'charge',4:'beam',5:'vortex'})[d.stage]:null;
    const urgent=boss&&id&&!taunting;
    order.toggleAttribute('data-sol',!!urgent);
    if(!urgent||arena.muted||arena.room.waiting||arena.room.phase!=='play'||document.hidden){
      stopVoice();return hint;
    }
    if(f.time>=nextCall && arena.room.you<0 && (d.barrier||f.time%10000<500)){
      nextCall=f.time+26500;
      stopVoice();
      radio=voices.get(id);
      if(radio?.readyState>=2){
        radio.currentTime=0;radio.play().catch(()=>{});
      }
    }
    return id==='shield'?hint:radioText[id];
  }
  // The surviving core opens a solar corona. This is not another hitbox.
  function eclipse(c,x,y,f,quiet){
    const age=Math.max(0,f.time-(transformedAt??f.time));
    const u=quiet?1:Math.min(1,age/1450),angle=quiet?0:age/1850;
    const scale=1-Math.pow(1-u,3);
    if(!scale)return;
    c.save();c.translate(x,y);
    if(!quiet&&age<1100){
      c.globalAlpha=.8*(1-age/1100);c.lineWidth=5;
      c.strokeStyle='#fff3b3';c.beginPath();c.arc(0,0,125+age*.18,0,2*Math.PI);c.stroke();
    }
    c.globalAlpha=.88;
    // Three pairs of hinged solar vanes deploy in sequence behind the broken hull.
    for(const side of [-1,1]){
      c.save();c.scale(side,1);
      for(let k=2;k>=0;k--){
        const v=Math.min(1,Math.max(0,(u-.16*k)*1.56));
        if(!v)continue;
        c.save();c.translate(63,26);
        c.rotate(1.25-(1.95-.48*k)*v+.085*Math.sin(angle*5+k));
        c.scale(.46+.54*v,v);
        const core=c.createLinearGradient(0,0,149,0);
        core.addColorStop(0,'#8b1639');core.addColorStop(.62,'#ff6532');core.addColorStop(1,'#fff89b');
        c.fillStyle=core;c.strokeStyle='#ffdba8';c.lineWidth=2;
        c.beginPath();c.moveTo(0,-21);c.bezierCurveTo(45,-47,104,-28,159,-78);
        c.quadraticCurveTo(142,-6,67,17);c.lineTo(7,33);c.closePath();c.fill();c.stroke();
        c.beginPath();c.moveTo(7,0);c.quadraticCurveTo(76,-4,139,-53);c.stroke();
        c.restore();
      }
      c.restore();
    }
    c.rotate(angle);
    for(let i=0;i<12;i++){
      c.rotate(Math.PI/6);
      const length=(i%2?61:91)*scale*(1+.06*Math.sin(i+angle*5));
      c.fillStyle=i%2?'#ff875b':'#ffc458';c.strokeStyle='#ffeed4';c.lineWidth=2.5;
      c.beginPath();c.moveTo(-17,-130);
      c.quadraticCurveTo(0,-130-length*.45,21,-130-length);
      c.quadraticCurveTo(20,-140,16,-130);c.closePath();c.fill();c.stroke();
    }
    for(const [width,color] of [[19,'#f4475875'],[9,'#ff974a'],[3,'#fff6bd']]){
      c.lineWidth=width;c.strokeStyle=color;c.beginPath();c.arc(0,0,134,0,Math.PI*2);c.stroke();
    }
    c.restore();
  }
  function home(m,after,chime,salute,preview=false,mode="end") {
    const sheet=get('homecoming'), title=get('homeTitle'),copy=get('homeText');
    const name=m.sectionCode||'Aurora Fleet';
    const victory=mode==="end",intro=mode==="open"||mode==="tag";
    const id=intro?"prologue":victory?"ending":mode==="loss"?"regroup":"homeward";
    const parts=victory?["ending","reunion","heroes"]:[id];
    let seconds=0, buffered=-1;
    const scenes=parts.map(key=>{
      const start=seconds, {cues,seconds:length}=StoryScript[key];
      seconds+=length;
      return {key,start,end:seconds,cues};
    });
    if(intro)seconds=FleetRules.briefingDuration(mode==="open")/1000;
    const delay=victory&&!preview?1.65:0;
    let beat=-1,spoken=false,voice,started=false;
    const audioButton=get("filmSound");
    const blocked=()=>{if(audioButton && sheet.open)audioButton.hidden=false};
    let personal=false;
    if(audioButton){
      audioButton.hidden=true;
      audioButton.onclick=()=>{
        audioButton.hidden=true;
        if(!StoryAudio.retry()&&voice)voice.play().catch(blocked);
      };
    }
    if(victory&&!preview){
      get('heroes').textContent='Heroes of Earth · '+name;get('heroes').hidden=false;
    }
    get('showScores').textContent=preview?'Close preview':'Show scores →';
    function finish(){
      if(!sheet.open)return;
      clearTimeout(ending);ending=null;
      sheet.close();stopFilm();after(spoken);
    }
    get('showScores').onclick=finish;
    sheet.oncancel=e=>{e.preventDefault();finish();};
    if(!sheet.showModal){after(false);return;}
    if(victory||mode==="open")arena.loadFleet();
    sheet.showModal();
    const offset=mode==="open"?32:0;
    const take=intro?(offset?FleetVoices.captain:FleetVoices.starlight):null;
    if(intro){
      voice=new Audio(take?.src||(offset?"fleet/5.m4a":"aurora.mp3"));
      voice.preload="auto";
      if(offset){voice.play().catch(()=>{});voice.pause()}
    }
    // Keep the spark breathing under the hull breakup, then join the usual timeline.
    const sceneTime=time=>delay && time<5+delay ? time*5/(5+delay) : Math.max(0,time-delay);
    film('lanternEnd',0,(c,time,quiet,redraw)=>{
      const t=sceneTime(time);
      let words,subtitle;
      if(intro){
        const at=t-offset;
        const script=at<0?StoryScript.prologue.cues:(take?.lines||(offset?Mission.briefing:lines));
        const item=script.findLast(row=>row[0]<=(at<0?t:at))||script[0];
        words=offset?"The Last Lantern":"Operation Starlight";
        subtitle=item[1];
        if(at<0){
          StoryAudio.sync("prologue",t,arena.muted,blocked);
          accompany(t);
        }
        else if(!started){
          started=true;
          StoryAudio.stop();
          if(audioButton)audioButton.hidden=true;
          voice.currentTime=at;
          if(!arena.muted)voice.play().catch(blocked);
        }
        if(redraw)Adventure.opening(c,t,arena.assets,voice,quiet,!offset);
      }else{
        const index=scenes.findLastIndex(part=>part.start<=t);
        const part=scenes[index];
        const shot=part.cues.findLast(row=>row[0]<=t-part.start);
        words=shot[2];subtitle=shot[1];
        if(!arena.muted && index!==buffered && scenes[index+1] && part.end-t<6){
          buffered=index;
          StoryAudio.warm(scenes[index+1].key);
        }
        const finalLine=(victory&&t>=46)||(mode==="race"&&t>=6);
        if(finalLine){
          words=victory?name+" saved Earth!":"Welcome home, "+name+"!";
          if(!spoken) {
            spoken=true;
            personal=!!salute(()=>{personal=false});
            if(personal){
              StoryAudio.stop();
              if(audioButton)audioButton.hidden=true;
            }
          }
          if(personal)subtitle="Brilliant flying, "+name+"! Captain Sol here. You've made the whole fleet proud!";
        }
        // Use real elapsed time for the audio during the victory hull break.
        // The first pose eases in over the extra 1.65s, subsequent cuts line up.
        const narration=!personal&&!arena.muted&&time>=delay
          ? StoryAudio.sync(part.key,time-delay-part.start,false,blocked) : null;
        if(redraw)Adventure.ending(c,t,arena.assets,quiet,mode,narration);
        accompany(t,mode==="loss"?7:6);
        const note=Math.floor((t-1.2)/.71);
        if(victory&&note>beat&&note<19){beat=note;chime(note);}
      }
      if(title.textContent!==words)title.textContent=words;
      if(copy.textContent!==subtitle)copy.textContent=subtitle;
    },false,t=>Adventure.pose(mode,sceneTime(t)));
    if(reel)reel.voice=voice;
    ending=setTimeout(finish,(seconds+delay)*1000);
  }
  return {opening,film,accompany,sync,update,call,eclipse,home,stopFilm,stopVoice,reset,lights,saved};
})();
if(typeof module==='object')module.exports=Lantern;
