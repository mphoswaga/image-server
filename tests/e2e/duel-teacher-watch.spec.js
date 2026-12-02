const {test,expect}=require('@playwright/test'),E=require('../../codequest-engine');
test('teacher watches live saved code and animated test, switches students and projects',async({page})=>{
 const s=E.create({students:[{id:'a',name:'Mia'},{id:'b',name:'Leo'}],preview:true,staged:false,generated:false},Date.now());E.start(s,Date.now());
 await page.route('**/api/game/watch/codequest**',r=>r.fulfill({json:{teacher:true,preview:true,joinUrl:'/play/watch',state:E.view(s,null,true)}}));
 await page.goto('/codequest.html?game=watch');await page.locator('#watchStudentPicker').selectOption('a');
 await expect(page.locator('#watchStudentStatus')).toContainText('Mia');
 const program=[{op:'move'}];E.action(s,'a',{action:'save',round:s.round,revision:0,program},Date.now());E.action(s,'a',{action:'test',round:s.round,program},Date.now());
 await expect(page.locator('#watchStudentCode')).toContainText('Move 1 square');await expect(page.locator('#watchStudentResult')).toContainText('Latest run:');
 await expect(page.locator('#watchStudentIsland .pirate')).toBeVisible();
 await page.locator('#projectStudent').click();await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.id)).toBe('watchStudentPanel');
 await page.locator('#watchStudentPicker').selectOption('b');await expect(page.locator('#watchStudentStatus')).toContainText('Leo');await expect(page.locator('#watchStudentResult')).toContainText('Waiting');
});
test('ColonyQuest teacher can select a student and see answers arrive live',async({page})=>{
 const {ColonyMatch}=require('../../colonyquest-multiplayer');
 const game={id:'watch-colony',lessonTitle:'Live colonies',questions:[{question:'Which is a habitat?',options:['Forest','Pencil'],correctIndex:0}]};
 const m=new ColonyMatch(game,{pacing:'individual',duels:true,storyEnabled:false,now:Date.now()});
 const a=m.join({studentId:'a',name:'Mia'},Date.now());m.join({studentId:'b',name:'Leo'},Date.now());m.start(Date.now()-5001);m.tick(Date.now());
 await page.route('**/api/game/watch-colony/colonyquest-live',r=>r.fulfill({json:{title:game.lessonTitle,classes:[],rosterIds:[],history:[],attendance:[],match:m.snapshot(null,true)}}));
 await page.goto('/colonyquest-live/watch-colony');await page.locator('#studentWorkSelect').selectOption(a.id);await expect(page.locator('#studentWorkDetail')).toContainText('No answers submitted yet');
 m.answer(a.id,0,0,Date.now());await expect(page.locator('#studentWorkDetail')).toContainText('Forest — ✓ Correct');
});
