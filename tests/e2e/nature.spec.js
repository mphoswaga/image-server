const {test,expect}=require('@playwright/test');
const selector='#natureView';
async function setup(page,theme='ants'){
 await page.goto('/class-cup.html');
 await page.fill('#nickname','Nature class');await page.press('#nickname','Enter');
 if(theme==='bees')await page.click('#pickBee');
 await expect(page.locator(selector)).toBeVisible({timeout:20000});
}
function attr(page,name,value){return expect(page.locator(selector)).toHaveAttribute('data-'+name,String(value));}
test('default nature renderer, fish first, flowers next, bees last and close-up while timer runs',async({page})=>{
 test.setTimeout(120000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await setup(page,'bees');
 await page.clock.install();await page.click('#manual');
 await attr(page,'rank',0);await attr(page,'animals',0);
 await page.clock.runFor(16500);
 await attr(page,'rank',2);await attr(page,'species','fish');
 await attr(page,'event','fish');
 expect(Number(await page.locator(selector).getAttribute('data-zoom'))).toBeGreaterThan(1.2);
 await page.clock.runFor(25500);await attr(page,'rank',7);
 expect(await page.locator(selector).getAttribute('data-species')).not.toContain('bee');
 await page.clock.runFor(14500);
 await attr(page,'event','bee-founding');
 expect(await page.locator(selector).getAttribute('data-species')).toContain('beequeen');
 const before=await page.locator('#clock').innerText();
 await page.clock.runFor(2200);expect(await page.locator('#clock').innerText()).not.toBe(before);
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.click('#void');await attr(page,'rank',0);
 expect(await page.locator(selector).getAttribute('data-event')).toBeNull();
 expect(errors).toEqual([]);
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
