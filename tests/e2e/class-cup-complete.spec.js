const {test,expect}=require('@playwright/test');
const host='#natureView';
const attr=(page,name,value)=>expect(page.locator(host)).toHaveAttribute('data-'+name,String(value));
function seed(){
 sessionStorage.setItem('lessonscope.class-cup.v1',JSON.stringify({classes:[{name:'Regression class',total:600000,work:600000,weeks:{}}],selected:0,target:25}));
 Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>({
  active:true,getTracks:()=>[{enabled:true,readyState:'live',stop(){}}],getAudioTracks:()=>[{enabled:true,readyState:'live',stop(){}}]
 })}});
 window.AudioContext=class{
  state='running';get currentTime(){return performance.now()/1000;}
  async resume(){}async close(){}
  createMediaStreamSource(){return {connect(){}};}
  createAnalyser(){return {fftSize:64,getFloatTimeDomainData(a){a.fill(window.input??.005);}};}
 };
}
for(const theme of ['ants','bees'])test(theme+' immersive microphone round retreats, dries, recovers in order and preserves saved progress',async({page})=>{
 test.setTimeout(150000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(seed);
 await page.goto('/class-cup.html');
 if(theme==='bees')await page.click('#pickBee');
 await attr(page,'theme',theme);
 await page.click('#confirmHabitat');await page.selectOption('#minutes','5');
 await page.clock.install();await page.click('#start');await page.clock.runFor(1500);
 const initial=Number(await page.locator(host).getAttribute('data-rank'));
 expect(initial).toBe(theme==='ants'?20:17);
 await page.evaluate(()=>window.input=.15);await page.clock.runFor(350);
 await attr(page,'rank',initial-1);await attr(page,'alerts',1);await attr(page,'retreats',1);
 await page.evaluate(()=>window.input=.005);await page.clock.runFor(700);
 await attr(page,'alerts',0);await attr(page,'retreats',1);
 await page.clock.runFor(3500);await attr(page,'retreats',0);await attr(page,'rank',initial-1);
 await page.evaluate(()=>window.input=.15);await page.clock.runFor(350);await attr(page,'rank',initial-2);
 let prior=initial-2, seen=new Set();
 for(let i=0;i<13;i++){
  await page.clock.runFor(5000);
  const d=await page.locator(host).evaluate(e=>({...e.dataset}));
  const rank=Number(d.rank);expect(rank).toBeLessThanOrEqual(prior);prior=rank;seen.add(rank);
  if(theme==='bees'&&rank<8)expect(d.species).not.toContain('bee');
  if(theme==='ants'&&rank<9)expect(d.species).not.toContain('ant');
 }
 await attr(page,'rank',0);await attr(page,'animals',0);await attr(page,'rooms',0);await attr(page,'moisture','dry');
 expect(seen.has(2)).toBe(true);expect(seen.has(1)).toBe(true);
 await page.evaluate(()=>window.input=.005);await page.clock.runFor(20500);
 await attr(page,'rank',2);await attr(page,'species',theme==='ants'?'worm':'fish');
 for(let i=3;i<=8;i++){
  await page.clock.runFor(5000);await attr(page,'rank',i);
  const species=await page.locator(host).getAttribute('data-species');
  if(theme==='ants'||i<8)expect(species).not.toContain(theme==='ants'?'ant':'bee');
  else expect(species).toContain('beequeen');
 }
 await page.click('#void');await expect(page.locator('#setup')).toBeVisible();
 const c=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('lessonscope.class-cup.v1')).classes[0]);
 expect(c.total).toBe(600000);expect(c.work).toBe(600000);expect(errors).toEqual([]);
});
test('journal replays the selected bee habitat even when starting in classic artwork',async({page})=>{
 await page.addInitScript(seed);
 await page.goto('/class-cup.html?art=classic');
 await page.click('#pickBee');
 await page.click('#journal');
 await page.locator('#journalEvents button').filter({hasText:/fish/i}).first().click();
 await expect(page.locator(host)).toBeVisible({timeout:20000});
 await attr(page,'theme','bees');
 await attr(page,'event','fish');
 await attr(page,'phase','life');
});
test('missing immersive artwork falls back to a playable classic habitat',async({page})=>{
 await page.route('**/ant-colony-dry.webp',route=>route.abort());
 await page.goto('/class-cup.html');
 await page.fill('#nickname','Fallback class');await page.press('#nickname','Enter');
 await expect(page.locator('#garden')).toBeVisible();
 await page.clock.install();await page.click('#manual');await page.clock.runFor(16500);
 await expect(page.locator('#garden')).toHaveAttribute('data-eco-rank','2');
 await page.click('#void');
 await page.click('#pickBee');
 await attr(page,'theme','bees');
});
