const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../codequest-engine");
const C = require("../public/codequest-core");
const { battle } = require("../public/codequest-kraken");
const { feedback } = require("../public/codequest-voyage");
const rules = require("../public/codequest-briefing");

function game(n, options = {}) {
  const s = E.create({
    students: Array.from({length:n}, (_,i) => ({ id: String(i), name: "Pirate " + i })),
    generated: false, staged: false, requireReturn: false, livesEnabled:true,
    rounds: 5, ...options,
  }, 1000);
  for (const player of Object.values(s.players)) player.joined = true;
  E.start(s, 2000);
  return s;
}
function ready(s, id, program, now=3000) {
  E.action(s, String(id), { action:"ready", round:s.round, revision:0, program }, now);
}
test("scoring choices, votes and class size are controlled by the teacher", () => {
  assert.throws(() => game(2, {scoring:"free"}), /scoring/);
  assert.throws(() => game(2, {raids:true}), /Kraken/);
  for (const scoring of ["speed","efficiency","mastery"]) {
    const s = game(2,{scoring});
    const short = C.solve(C.missions[0]);
    // Collect-only goal ends at the chest. The slower route adds two turns.
    ready(s, 0, [{op:"left"},{op:"right"},...short], 3000);
    ready(s, 1, short, 4000);
    assert.equal(s.pairs[0].winner, {speed:"0",efficiency:"1",mastery:null}[scoring]);
    if (scoring === "mastery") {
      assert.deepEqual(Object.values(s.players).map(p=>p.wins), [1,1]);
      assert.deepEqual(Object.values(s.players).map(p=>p.livesRemaining), [3,3]);
    }
    assert.ok(s.pairs[0].reason);
  }
});
test("efficiency counts expanded actions, ties do not cost a life", () => {
  const s=game(2,{scoring:"efficiency"});
  const code=C.solve(E.view(s,"0",false).mission);
  ready(s,0,C.compact(code));
  ready(s,1,code,4500);
  assert.equal(s.pairs[0].winner,null);
  assert.equal(s.players[1].livesRemaining,3);
});
test("every fifth round is cooperative only when enabled",()=>{
  const s=game(2,{raids:"fifth"});
  assert.equal(s.raid,null);
  s.round=4;
  E.start(s,4000);
  assert.equal(s.raid.target,2);
  assert.match(rules(E.view(s,null,true)).text,/Kraken/);
  const old=game(2);
  delete old.raids;
  old.round=4;
  E.start(old,4000);
  assert.equal(old.raid,null);
});
test("a real class of 25 has 15 required hits, no bot contributions, private rewards and one award per round",()=>{
  const s=game(25,{raids:"final",rounds:1});
  const code=C.solve(E.view(s,"0",false).mission);
  E.action(s,"0",{round:1,action:"test",program:[]},2200);
  for(let i=0;i<24;i++)ready(s,i,i<15?code:[]);
  const before=E.view(s,"24",false,3000);
  assert.deepEqual(before.raid,{crew:25,target:15});
  assert.equal(before.players.find(p=>p.id==="0").program,undefined);
  ready(s,24,[]);
  const view=E.view(s,"0",false,3100);
  assert.equal(view.raid.hits,15);
  assert.equal(view.raid.won,true);
  assert.equal(view.players.find(p=>p.id==="1").coins,undefined);
  assert.equal(s.players[0].coins,5);
  assert.deepEqual(s.players[0].badges,["Bug hunter","Kraken crew"]);
  assert.ok(s.pairs.every(p=>!p.winner));
  assert.ok(Object.values(s.players).filter(p=>!p.bot).every(p=>p.livesRemaining===3 && !p.wins));
  E.tick(s,s.replayEnd); E.tick(s,s.replayEnd+4000);
  assert.equal(s.players[0].coins,5);
  assert.equal(s.phase,"results");
});
test("Kraken volleys follow the shared clock through pause and reload",()=>{
  let s=game(3,{raids:"final",rounds:1});
  ready(s,0,C.solve(E.view(s,"0",false).mission));ready(s,1,[]);ready(s,2,[]);
  assert.equal(s.raid.hits,1);
  assert.equal(s.raid.won,false);
  const t=s.raid.fireAt+1200;
  assert.equal(battle(s.raid,t).life,1);
  E.pause(s,t);
  s=JSON.parse(JSON.stringify(s));
  E.pause(s,t+7500);
  assert.equal(battle(s.raid,t+7500).life,1);
  assert.equal(s.replayEnd,s.raid.endAt+6000);
  for(const hits of [0,1,25,100]){
    const raid={fireAt:1000,target:15,hits,won:hits>=15};
    assert.equal(battle(raid,1000).landed,0);
    const last=battle(raid,6550);
    assert.equal(last.landed,hits);
    assert.equal(last.life,Math.max(0,15-hits));
    assert.equal(last.sinking>0,raid.won);
  }
});
test("feedback distinguishes edge, rock, water and standing on a chest",()=>{
  const m={size:4,start:[0,0,1],chest:[1,0],water:[],rocks:[],requireReturn:false};
  const run=m=>feedback(C.run(m,[{op:"move"}]),m);
  assert.match(run(m),/on the chest/);
  assert.match(run({...m,start:[0,0,0]}),/off the island/);
  assert.match(run({...m,rocks:[[1,0]]}),/rock/);
  assert.match(run({...m,water:[[1,0]]}),/water/);
});
