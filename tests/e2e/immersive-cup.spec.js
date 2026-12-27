const {test,expect}=require('@playwright/test');
async function createClass(page,theme='ants'){
 await page.goto('/class-cup.html');
 await page.fill('#nickname','Immersive class');await page.press('#nickname','Enter');
 if(theme==='bees')await page.click('#pickBee');
 await expect(page.locator('#natureView')).toBeVisible({timeout:20000});
}
async function fit(page,width,height){
 await page.setViewportSize({width,height});
 const scene=await page.locator('#scene').boundingBox(),bar=await page.locator('#panel').boundingBox(),canvas=await page.locator('#natureView canvas').boundingBox();
 expect(scene.height/height).toBeGreaterThan(.82);
 expect(bar.y+bar.height).toBeLessThanOrEqual(height+1);
 expect(canvas.x).toBeGreaterThanOrEqual(-1);expect(canvas.y).toBeGreaterThanOrEqual(-1);
 expect(canvas.x+canvas.width).toBeLessThanOrEqual(width+1);expect(canvas.y+canvas.height).toBeLessThanOrEqual(scene.y+scene.height+1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await expect(page.locator('#void')).toBeVisible();await expect(page.locator('#clock')).toBeVisible();
 await expect(page.locator('#detailsToggle')).toBeVisible();
 return {scene,bar,canvas};
}
test('habitat occupies almost the entire viewport, teacher details stay available, and timer continues',async({page})=>{
 test.setTimeout(90000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await createClass(page);
 await page.clock.install();await page.click('#manual');
 await expect(page.locator('#roundDetails')).toBeHidden();
 await expect(page.locator('#roundProgress')).toBeVisible();
 await fit(page,1366,768);
 await page.click('#detailsToggle');
 await expect(page.locator('#roundDetails')).toBeVisible();
 await expect(page.locator('#detailsToggle')).toHaveAttribute('aria-expanded','true');
 await expect(page.locator('#crew')).toBeVisible();
 await expect(page.locator('#earned')).toBeVisible();
 const before=await page.locator('#clock').innerText();
 await page.clock.runFor(1600);expect(await page.locator('#clock').innerText()).not.toBe(before);
 await page.keyboard.press('Escape');await expect(page.locator('#roundDetails')).toBeHidden();
 await fit(page,390,844);await fit(page,844,390);await fit(page,1920,1080);
 await page.click('#toggle');await expect(page.locator('#toggle')).toHaveText('Resume');
 await page.clock.runFor(300);
 const earned=await page.locator('#roundProgress').evaluate(x=>x.value);
 await page.clock.runFor(1300);expect(await page.locator('#roundProgress').evaluate(x=>x.value)).toBe(earned);
 await page.click('#toggle');await page.clock.runFor(800);
 expect(await page.locator('#roundProgress').evaluate(x=>x.value)).toBeGreaterThan(earned);
 await page.click('#detailsToggle');await page.click('#void');
 await expect(page.locator('#roundDetails')).toBeHidden();await expect(page.locator('#setup')).toBeVisible();
 expect(errors).toEqual([]);
});
test('Honey Kingdom mic round keeps scores and noise meter updating behind collapsed details',async({page})=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:390,height:844});
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>({
   active:true,getTracks:()=>[{enabled:true,readyState:'live',stop(){}}],getAudioTracks:()=>[{enabled:true,readyState:'live',stop(){}}]
  })}});
  window.AudioContext=class {
   state='running';get currentTime(){return performance.now()/1000;}
   async resume(){}async close(){}
   createMediaStreamSource(){return {connect(){}};}
   createAnalyser(){return {fftSize:64,getFloatTimeDomainData(a){a.fill(window.input??.005);}};}
  };
 });
 await createClass(page,'bees');
 await page.click('#confirmHabitat');
 await page.clock.install();await page.click('#start');
 await expect(page.locator('#live')).toBeVisible({timeout:15000});
 await page.clock.runFor(1500);
 await fit(page,390,844);
 await expect(page.locator('#roundDetails')).toBeHidden();
 await expect(page.locator('#toggle')).toBeHidden();
 await page.click('#detailsToggle');await expect(page.locator('#reading')).toBeVisible();
 await expect(page.locator('#pace')).toContainText('Immersive class');
 await expect(page.locator('#scale')).toBeVisible();
 await page.click('#detailsToggle');
 await page.evaluate(()=>window.input=.15);await page.clock.runFor(500);
 await expect(page.locator('#caption')).toContainText(/quiet|rest/i);
 await page.click('#detailsToggle');await expect(page.locator('#reading')).toContainText('target');
 await page.locator('#scene').click({position:{x:30,y:30}});await expect(page.locator('#roundDetails')).toBeHidden();
 await page.click('#void');await expect(page.locator('#setup')).toBeVisible();
});
test('full screen control is available when supported and exits cleanly',async({page})=>{
 await createClass(page);await page.click('#manual');
 const b=page.locator('#fullscreenToggle');
 if(await page.evaluate(()=>document.fullscreenEnabled&&!!document.querySelector('main').requestFullscreen)){
  await expect(b).toBeVisible();await b.click();
  await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.tagName)).toBe('MAIN');
  await expect(b).toHaveAttribute('aria-pressed','true');
  await page.click('#void');
  await expect.poll(()=>page.evaluate(()=>document.fullscreenElement)).toBeNull();
 } else {await expect(b).toBeHidden();await page.click('#void');}
});
