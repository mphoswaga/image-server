const {test,expect}=require('@playwright/test');
const open=(page,grade,mission)=>page.goto(`/codequest-academy.html?grade=${grade}${mission?'&mission='+mission:''}`);
const add=(page,name)=>page.getByRole('button',{name:'+ '+name,exact:true}).click();
const run=async page=>{await page.getByRole('button',{name:'▶ Run & test',exact:true}).click();await expect(page.locator('#result')).toContainText('Mission complete!');};
test('all grades are real paths, and the Grade 3 bridge links to the original topic',async({page})=>{
 await open(page,4);await expect(page.getByRole('heading',{name:'Grade 4 · Engineer'})).toBeVisible();await expect(page.locator('.mission-card')).toHaveCount(4);
 await page.getByRole('button',{name:'Grade 5 Inventor'}).click();await expect(page.getByRole('heading',{name:'Smart lighthouse'})).toBeVisible();
 await page.getByRole('button',{name:'Grade 3 Explorer'}).click();await expect(page.getByRole('heading',{name:'One change, two routes'})).toBeVisible();
 await expect(page.locator('.mission-card').filter({hasText:'Trace and predict'}).locator('a')).toHaveAttribute('href','/practical-practice.html?activity=codequest&grade=3&topic=reef');
});
test('build a multi-action repeat and keep the draft and verified progress on reload',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await open(page,4,'repeat-patrol');await add(page,'Repeat');await page.getByLabel('Repeat count').selectOption('4');await add(page,'Move forward');await add(page,'Turn right');await run(page);
 await expect(page.locator('#board')).toHaveAttribute('aria-label',/Explorer at B2, facing right/);await page.reload();await expect(page.locator('.nested .block-list > li.block')).toHaveCount(2);await expect(page.locator('#missionStatus')).toContainText('Complete');await page.getByRole('button',{name:'← Learning path'}).click();await expect(page.locator('#progressLabel')).toHaveText('1 of 4 missions complete');
});
test('both conditional branches are tested and replayable; mobile editor stays inside viewport',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await open(page,4,'safe-passage');await page.getByRole('button',{name:'Rock ahead'}).click();
 await expect(page.locator('#scenarioHint')).toContainText('rock blocks');
 await add(page.locator('.nested').first(),'Move forward');await add(page.locator('.nested').last(),'Set beacon');await run(page);
 await expect(page.locator('#testResults li')).toHaveCount(2);await expect(page.locator('#lampText')).toHaveText('On');await page.locator('#testResults li').first().getByRole('button',{name:'Replay'}).click();await expect(page.locator('#lampText')).toHaveText('Off');await expect(page.locator('#board')).toHaveAttribute('aria-label',/Explorer at C3/);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});
test('independent events and a counter persist across inputs, with a before/after prediction check',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await open(page,4,'count-cargo');await add(page.locator('.script').first(),'Set counter');await add(page.locator('.script').last(),'Change counter');await run(page);await expect(page.locator('#counter')).toHaveText('3');
 await open(page,3,'predict-edit');await page.getByLabel('Final square of original program').selectOption('3,1');await page.getByLabel('Final square of edited program').selectOption('1,1');await page.getByRole('button',{name:'Check predictions'}).click();await expect(page.locator('#result')).toContainText('Correct!');
});
test('a wrong turn can be diagnosed, switched to a starter, undone and recovered after reload',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await open(page,4,'safe-passage');
 await page.getByRole('button',{name:'Remove If / otherwise'}).click();
 await add(page,'Turn left');await add(page,'Move forward');await page.locator('#run').click();
 await expect(page.locator('#result')).toContainText('B2');
 await expect(page.locator('#testResults li')).toHaveCount(2);
 await page.locator('#tryStarter').click();await expect(page.locator('.nested')).toHaveCount(2);
 await page.locator('#undo').click();await page.reload();
 await expect(page.getByRole('button',{name:'Remove Turn left'})).toBeVisible();
});
test('introductory route leaves the working mission untouched',async({page})=>{
 await open(page,4,'safe-passage');
 await page.getByRole('button',{name:'How to play'}).click();
 const tour=page.getByRole('dialog');
 for(const op of ['Move forward','Turn left','Move forward'])await add(tour,op);
 await tour.getByRole('button',{name:/Run my code/}).click();
 await tour.getByRole('button',{name:'Finish'}).click();
 await expect(page.locator('#missionStatus')).toBeEmpty();
 await expect(page.locator('.nested .block')).toHaveCount(0);
});
