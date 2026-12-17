const test = require("node:test");
const assert = require("node:assert/strict");
const { Match } = require("../public/tomato/engine");
const { pack, unpack } = require("../public/tomato/wire");
function launch(lives, mode = "defense") {
  const game = new Match([{question:"A?",options:["A","B"],correctIndex:0}],lives,5,"keyboard",mode);
  game.join("a","A");game.join("b","B");game.start();
  return game;
}
test("A lone defender can still win, and the final life ends the mission",()=>{
  for (const n of [-1,1.5,11,"2"]) assert.throws(()=>launch(n));
  for (let n=1;n<=10;n++) assert.equal(launch(n).players[0].lives,n);
  const game=launch(1);
  for(const p of game.players){
    game.ask(p,true);
    game.answer(p,p.quiz.id,1);
    game.tick();
    assert.equal(game.phase,p.id ? "ended":"play");
  }
});
test("Shield stacks with attack, survives pause, expires and adds no packet bytes",()=>{
  const game=launch(3,"tag"), p=game.players[0];
  const bytes=pack(game).byteLength;
  const box=game.crates[1];
  box.x=p.x;box.y=p.y;
  p.firePower=2; p.powerUntil=8000;
  assert.equal(unpack(pack(game)).crates[1].kind,"shield");
  assert.equal(pack(game).byteLength,bytes);
  game.tick();
  assert.equal(p.quiz.crate.kind,"shield");
  game.answer(p,p.quiz.id,0);
  const pilot=()=>unpack(pack(game)).players[0];
  assert.equal(pilot().shield,10000);
  assert.equal(pilot().boost,7950);
  assert.equal(pilot().splash,0);
  game.phase="paused";game.tick();
  assert.equal(pilot().shield,10000);
  game.phase="play";game.crates=[];
  game.shots.push({x:p.x,y:p.y,vx:0,vy:0,owner:1,expires:200});
  game.tick();assert.equal(p.quiz,null);
  for(let i=0;i<199;i++)game.tick();
  assert.equal(pilot().shield,0);
  assert.equal(pilot().powerShield,false);
});
test("Hearts repair lost lives, shield full pilots and require correct answers",()=>{
  const game=launch(3), p=game.players[0];
  p.lives=2;
  for(const choice of [1,0,0]){
    game.crates=[{x:p.x,y:p.y,kind:"repair"}];
    game.tick();
    game.answer(p,p.quiz.id,choice);
    assert.equal(p.lives,choice?2:3);
  }
  assert.equal(p.shield-game.time,10000);
  assert.equal(p.boost,0);
  assert.equal(launch(0).players[0].lives,-1);
});
