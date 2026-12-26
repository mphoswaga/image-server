const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const Lantern = require('../public/tomato/cinema');
const {tracks} = require('../tomato-voices');
test('Last Lantern victory needs a won sector, not a score, timeout or teacher finish', () => {
  const m = { w:2200, defense:{ won:false }, players:[{ score:500 }] };
  assert.equal(Lantern.saved(m),false);
  assert.equal(Lantern.saved({...m, defense:{won:true}}),true);
  assert.equal(Lantern.saved({...m, squads:[{won:false},{won:true}]}),true);
  assert.equal(Lantern.saved({...m, squads:[{won:false},{won:false}]}),false);
  assert.equal(Lantern.saved({...m, defense:null}),false);
});
test('City lights brighten with damage, dim on an escape and resume from current frame alone',()=>{
  const d = { stage:1, earth:100 };
  const start=Lantern.lights(d,{health:100});
  const damaged=Lantern.lights(d,{health:44});
  const clear=Lantern.lights(d,null);
  assert.ok(start<damaged && damaged<clear && clear<1);
  assert.equal(Lantern.lights({stage:2,earth:100},{health:100}),clear);
  assert.ok(Lantern.lights({stage:2,earth:80},{health:100})<damaged);
  assert.equal(Lantern.lights({stage:5,earth:0},null),0);
  assert.deepEqual(d,{stage:1,earth:100});
});
test('Sol uses the existing captain voice, respects mute and yields to boss dialogue',()=>{
  const arena={room:{you:-1,phase:'play',defense:{}},muted:false};
  const played=[];
  const label={toggleAttribute:(key,v)=>label.active=v};
  class Audio{
    readyState=4;
    play(){played.push(this.src);return Promise.resolve();}
    pause(){}
  }
  const FleetVoices={};
  for(const id of ['charge','beam','vortex','shield']){
    assert.equal(tracks['sol_'+id].voice,tracks.captain.voice);
    FleetVoices['sol_'+id]={src:id};
  }
  const env={document:{getElementById:()=>label},arena,FleetVoices,Audio,navigator:{}};
  const radio=vm.runInNewContext(fs.readFileSync(require.resolve('../public/tomato/cinema'),'utf8')+'\nLantern',env);
  radio.sync({you:-1,phase:'lobby',defense:{},briefingMs:100},false);
  const call=(time,talking=false)=>radio.call({time,defense:{stage:4}},true,true,talking,'Beam!');
  assert.equal(call(60000),tracks.sol_beam.lines[0][1]);
  assert.equal(label.active,true);
  call(60050);call(70000);
  assert.equal(call(90000,true),'Beam!');
  assert.equal(label.active,false);
  arena.muted=true;call(100000);
  arena.muted=false;arena.room.you=0;call(110000);
  assert.deepEqual(played,['beam']);
});
test('Solar wings deploy on the match clock and preserve the canvas transform',()=>{
  const lens=()=>{const points=[];let depth=0;
    const c={save(){depth++},restore(){depth--},rotate(r){points.push(r)},translate(){},
      scale(x,y){points.push(x,y)},stroke(){},fill(){},beginPath(){},moveTo(){},closePath(){},lineTo(){},
      bezierCurveTo(){},quadraticCurveTo(){},arc(){},createLinearGradient:()=>({addColorStop(){}})};
    return {c,points,depth:()=>depth};};
  const run=(time,quiet=false)=>{
    const l=lens();Lantern.eclipse(l.c,100,200,{time},quiet);
    assert.equal(l.depth(),0);assert.ok(l.points.every(Number.isFinite));return l.points;
  };
  const c={clearRect(){}};
  const art=vm.runInNewContext(fs.readFileSync(require.resolve('../public/tomato/cinema'),'utf8')+'\nLantern',
    {document:{getElementById:()=>({getContext:()=>c})},LanternArt:{earth(){}}});
  const f={time:780000,defense:{stage:5,earth:100,rage:1}};
  art.update(f,{health:49});
  const draw=(t,quiet=false)=>{const l=lens();art.eclipse(l.c,0,0,{time:t},quiet);assert.equal(l.depth(),0);return l.points;};
  assert.notDeepEqual(draw(780300),draw(781600));
  assert.deepEqual(draw(781600),draw(781600));
  assert.deepEqual(draw(780300,true),draw(789000,true));
  assert.ok(run(2,true).length>6);
});

test('all five films can seek, pause, and replay without simulation or asset loading', () => {
  const script = require('../public/tomato/origin-script');
  const {duration,memoryMs} = require('../public/tomato/defense');
  const src = ['lantern','faces','origins'].map(file =>
    fs.readFileSync(require.resolve('../public/tomato/'+file),'utf8')).join('\n');
  const noop = () => {};
  const art = vm.runInNewContext(src+'\nOrigins', {
    document:{querySelector:()=>({naturalWidth:600})},
    Path2D:class {moveTo(){} lineTo(){}},
  });
  const assets = Object.fromEntries(script.map((_,i)=>['fleet'+i,{}]));
  const render = (stage,t,quiet=false) => {
    const motion=[];
    let depth=0;
    const gradient = () => ({addColorStop:noop});
    const c = new Proxy({
      save(){depth++;}, restore(){assert.ok(depth>0);depth--;},
      translate(x,y){motion.push(x,y);},rotate(a){motion.push(a);},
      ellipse(x,y,r,h){assert.ok(r>=0 && h>=0);motion.push(x,y,r,h);},
      createLinearGradient:gradient,createRadialGradient:gradient,
    },{get:(obj,k)=>obj[k]??noop});
    if(stage===5)art.reunion(c,t,assets);
    else art.draw(c,stage,t,assets,null,quiet);
    assert.equal(depth,0);
    assert.ok(motion.length && motion.every(Number.isFinite));
    return motion;
  };
  for(let i=0;i<5;i++){
    assert.equal((tracks['origin'+i].seconds+tracks['boss'+i].seconds)*1000+memoryMs,duration);
    assert.deepEqual(tracks['origin'+i].lines,script[i].lines);
    for(const t of [0,2.2,4,6.5,9.7,12,15,18,23.7,25]){
      const shot=render(i,t);
      if(t<25)assert.notDeepEqual(shot,render(i,t+.16));
      assert.deepEqual(shot,render(i,t));
    }
    assert.deepEqual(render(i,17,true),render(i,21,true));
  }
  assert.notDeepEqual(render(5,1),render(5,4));
});

test("films pace at 30 fps on 60 Hz, skip missed frames and reduce resolution under load",()=>{
  let tick;
  const c={setTransform(){}, fillRect(){}, save(){}, restore(){}, translate(){}};
  const canvas={getContext:()=>c};
  const art=vm.runInNewContext(fs.readFileSync(require.resolve('../public/tomato/cinema'),'utf8')+'\nLantern',{
    arena:{},innerWidth:1280,innerHeight:720,document:{getElementById:()=>canvas},
    performance:{now:()=>0},cancelAnimationFrame(){},requestAnimationFrame(fn){tick=fn;}
  });
  const times=[];
  art.film('test',0,(_,time)=>times.push(time));
  for(let i=1;i<60;i++)tick(i*1000/60);
  assert.equal(times.length,30);
  tick(3000);
  assert.equal(times.length,31);
  assert.equal(times.at(-1),3);
  const width=canvas.width;
  for(let i=1;i<=6;i++)tick(3000+i*100);
  assert.ok(canvas.width<width);
  assert.equal(times.at(-1),3.6);
});

test("reduced motion can be switched to animated scenes without restarting the film",()=>{
  let tick;
  const arena={quiet:true}, button={}, seen=[];
  const canvas={getContext:()=>({setTransform(){},fillRect(){},save(){},restore(){}})};
  const art=vm.runInNewContext(fs.readFileSync(require.resolve('../public/tomato/cinema'),'utf8')+'\nLantern',{
    arena,innerWidth:1280,innerHeight:720,document:{getElementById:id=>id==='enableStory'?button:canvas},
    performance:{now:()=>0},cancelAnimationFrame(){},requestAnimationFrame(fn){tick=fn;}
  });
  art.film('test',0,(_,time,quiet)=>seen.push([time,quiet]));
  assert.equal(button.hidden,false);
  arena.storyQuiet=false;
  tick(500);
  assert.deepEqual(seen,[[0,true],[.5,false]]);
  assert.equal(arena.quiet,true);
});

test("holding a reduced-motion shot avoids clearing or redrawing it while captions and sound continue",()=>{
  let tick, clears=0, paints=0, updates=0;
  const arena={quiet:true};
  const canvas={getContext:()=>({setTransform(){},fillRect(){clears++},save(){},restore(){}})};
  const art=vm.runInNewContext(fs.readFileSync(require.resolve('../public/tomato/cinema'),'utf8')+'\nLantern',{
    arena,innerWidth:1280,innerHeight:720,document:{getElementById:()=>canvas},
    performance:{now:()=>0},cancelAnimationFrame(){},requestAnimationFrame(fn){tick=fn;}
  });
  art.film("test",0,(_,time,quiet,redraw)=>{updates++;if(redraw)paints++},false,time=>Math.floor(time/5));
  for(let i=1;i<=40;i++)tick(i*250);
  assert.equal(updates,41);
  assert.equal(clears,3);
  assert.equal(paints,3);
  arena.storyQuiet=false;
  tick(10250);
  assert.equal(paints,4);
});
