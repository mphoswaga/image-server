const {test,expect}=require('@playwright/test');
const selector='#natureView';
async function setup(page,theme='ants'){
 await page.goto('/class-cup.html');
 await page.fill('#nickname','Nature class');await page.press('#nickname','Enter');
 if(theme==='bees')await page.click('#pickBee');
 await expect(page.locator(selector)).toBeVisible({timeout:20000});
}
function attr(page,name,value){return expect(page.locator(selector)).toHaveAttribute('data-'+name,String(value));}
test('life cycle BEFORE the adult, fish first, flowers next, bees last, and active habitat',async({page})=>{
 test.setTimeout(120000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await setup(page,'bees');
 await page.clock.install();await page.click('#manual');
 await attr(page,'rank',0);await attr(page,'animals',0);
 await page.clock.runFor(16500);
 await attr(page,'rank',2);await attr(page,'species','');
 await attr(page,'event','fish');await attr(page,'phase','life');
 await page.clock.runFor(2500);await attr(page,'species','fish');await attr(page,'phase','reveal');
 expect(Number(await page.locator(selector).getAttribute('data-zoom'))).toBeGreaterThan(1.2);
 let gotFrogLife=false,gotFrogReveal=false,gotFlowers=false,gotBeeLife=false,gotBeeReveal=false;
 for(let i=0;i<52;i++){
  await page.clock.runFor(1000);
  const d=await page.locator(selector).evaluate(el=>({...el.dataset}));
  if(d.event==='frog'&&d.phase==='life'){gotFrogLife=true;expect(d.species).not.toContain('frog');}
  if(d.event==='frog'&&d.phase==='reveal'){gotFrogReveal=true;expect(d.species).toContain('frog');}
  if(d.event==='flowers'){gotFlowers=true;expect(d.species).not.toContain('bee');}
  if(d.event==='bee-founding'&&d.phase==='life'){gotBeeLife=true;expect(d.species).not.toContain('bee');expect(gotFlowers).toBe(true);}
  if(d.event==='bee-founding'&&d.phase==='reveal'){gotBeeReveal=true;expect(d.species).toContain('beeworker');}
 }
 expect([gotFrogLife,gotFrogReveal,gotFlowers,gotBeeLife,gotBeeReveal]).toEqual([true,true,true,true,true]);
 const x=Number(await page.locator(selector).getAttribute('data-frog-x'));
 await page.clock.runFor(2500);
 const x2=Number(await page.locator(selector).getAttribute('data-frog-x'));
 expect(Math.abs(x2-x)).toBeGreaterThan(3);
 const before=await page.locator('#clock').innerText();
 await page.clock.runFor(2200);expect(await page.locator('#clock').innerText()).not.toBe(before);
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.click('#void');await attr(page,'rank',0);
 expect(await page.locator(selector).getAttribute('data-event')).toBeNull();
 expect(errors).toEqual([]);
});
test('ant room construction, visible workers and progressive tasks',async({page})=>{
 test.setTimeout(120000);
 await page.addInitScript(()=>sessionStorage.setItem('lessonscope.class-cup.v1',JSON.stringify({classes:[{name:'Built nest',total:170000,work:170000,weeks:{}}],selected:0,target:25})));
 await page.goto('/class-cup.html');
 await expect(page.locator(selector)).toBeVisible({timeout:20000});
 await page.clock.install();await page.click('#manual');
 await page.clock.runFor(700);
 await attr(page,'rooms',3);expect(await page.locator(selector).getAttribute('data-species')).toContain('antworker');
 const jobs=new Set();
 for(let i=0;i<15;i++){
   await page.clock.runFor(600);
   for(const j of (await page.locator(selector).getAttribute('data-jobs')).split(','))jobs.add(j);
 }
 expect(jobs.size).toBeGreaterThanOrEqual(2);
 await page.click('#void');
});
test('new canvas shows a one-second alert and a continuing retreat',async({page})=>{
 test.setTimeout(90000);
 await setup(page);
 await page.clock.install();
 await page.evaluate(async()=>{
  const {createNatureView}=await import('/class-cup-nature.mjs');
  const host=document.createElement('div');
  host.id='testNature';host.style.cssText='position:fixed;left:0;top:0;width:720px;height:405px;z-index:9999';
  host.innerHTML='<canvas style="width:100%;height:100%"></canvas><div class="nature-event"><strong></strong><span></span></div>';
  document.body.append(host);
  const v=createNatureView(host);await v.prepare('ants');
  window.ecoShow=(rank,missing)=>v.show({theme:'ants',rank,shown:600000,wet:rank?1:0,quiet:600000,work:600000,level:2,fraction:.4,healthy:!missing,playing:true,missing,camera:'full'});
  window.ecoShow(10,false);
 });
 const h=page.locator('#testNature');
 await page.clock.runFor(200);
 await page.evaluate(()=>window.ecoShow(9,true));
 await page.clock.runFor(200);await expect(h).toHaveAttribute('data-alerts','1');await expect(h).toHaveAttribute('data-retreats','1');
 await page.clock.runFor(600);await expect(h).toHaveAttribute('data-alerts','1');
 await page.clock.runFor(600);await expect(h).toHaveAttribute('data-alerts','0');await expect(h).toHaveAttribute('data-retreats','1');
 await page.clock.runFor(1900);await expect(h).toHaveAttribute('data-retreats','0');
 await page.evaluate(()=>window.ecoShow(8,true));await page.clock.runFor(200);await expect(h).toHaveAttribute('data-alerts','1');
 await page.clock.runFor(3300);await expect(h).toHaveAttribute('data-retreats','0');
 await expect(h).toHaveAttribute('data-species','worm,woodlouse,millipede,beetle,glowworm,mole');
});
test('fixed view does not zoom, and reduced-motion preference is respected',async({page})=>{
 test.setTimeout(90000);
 await page.emulateMedia({reducedMotion:'reduce'});
 await setup(page);
 await page.selectOption('#cameraMode','fixed');
 await page.clock.install();await page.click('#manual');await page.clock.runFor(17500);
 await attr(page,'rank',2);await attr(page,'species','worm');await attr(page,'zoom','1.00');
 expect(await page.locator(selector).getAttribute('data-event')).toBeNull();
});
test('unseen ant queen and worker stay hidden through founding even after a noise interruption',async({page})=>{
 test.setTimeout(90000);
 await setup(page);await page.clock.install();
 await page.evaluate(async()=>{
  const {createNatureView}=await import('/class-cup-nature.mjs');
  const h=document.createElement('div');h.id='foundingTest';h.style.cssText='position:fixed;left:0;top:0;width:720px;height:405px;z-index:9999';
  h.innerHTML='<canvas style="width:100%;height:100%"></canvas><div class="nature-event"><strong></strong><span></span></div>';document.body.append(h);
  const v=createNatureView(h);await v.prepare('ants');
  window.antState=(quiet,rank,healthy)=>v.show({theme:'ants',rank,shown:quiet,wet:1,quiet,work:quiet,level:0,fraction:quiet/120000,healthy,playing:true,missing:!healthy,camera:'full'});
  window.antState(49000,8,true);
 });
 const h=page.locator('#foundingTest');
 await page.clock.runFor(200);
 await page.evaluate(()=>window.antState(50000,10,true));await page.clock.runFor(1100);
 await expect(h).toHaveAttribute('data-phase','life');expect(await h.getAttribute('data-species')).not.toContain('antqueen');
 await page.evaluate(()=>window.antState(50000,8,false));await page.clock.runFor(1300);
 expect(await h.getAttribute('data-event')).toBeNull();
 await page.evaluate(()=>window.antState(51000,10,true));await page.clock.runFor(1000);
 await expect(h).toHaveAttribute('data-phase','life');expect(await h.getAttribute('data-species')).not.toContain('antworker');
 await page.clock.runFor(5250);await expect(h).toHaveAttribute('data-phase','reveal');
 expect(await h.getAttribute('data-species')).toContain('antqueen,antworker');
 expect(Number(await h.getAttribute('data-rooms'))).toBeGreaterThan(0);
});
test('ant visibility lighting is cached per pose and does not change Honey Kingdom artwork',async({page})=>{
 test.setTimeout(60000);
 await page.addInitScript(()=>{
  sessionStorage.setItem('lessonscope.class-cup.v1',JSON.stringify({classes:[{name:'Visible colony',total:600000,work:600000,weeks:{}}],selected:0,target:25}));
  const original=CanvasRenderingContext2D.prototype.putImageData;
  window.antLightingPaints=0;
  CanvasRenderingContext2D.prototype.putImageData=function(...args){
   window.antLightingPaints++;
   return original.apply(this,args);
  };
 });
 await page.goto('/class-cup.html');
 await expect(page.locator(selector)).toHaveAttribute('data-theme','ants');
 await page.selectOption('#cameraMode','fixed');
 await page.clock.install();await page.click('#manual');await page.clock.runFor(6000);
 const count=await page.evaluate(()=>window.antLightingPaints);
 expect(count).toBeGreaterThan(1);expect(count).toBeLessThanOrEqual(9);
 await expect(page.locator(selector)).toHaveAttribute('data-species',/antqueen,antworker/);
 await page.setViewportSize({width:844,height:390});await page.clock.runFor(2500);
 expect(await page.evaluate(()=>window.antLightingPaints)).toBeLessThanOrEqual(9);
 await page.click('#void');await page.click('#pickBee');
 await expect(page.locator(selector)).toHaveAttribute('data-theme','bees');
 const before=await page.evaluate(()=>window.antLightingPaints);
 await page.click('#manual');await page.clock.runFor(2500);
 await expect(page.locator(selector)).toHaveAttribute('data-species',/beeworker/);
 expect(await page.evaluate(()=>window.antLightingPaints)).toBe(before);
});
