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
