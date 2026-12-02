const { test, expect } = require('@playwright/test');
const pptxgen = require('pptxgenjs');
const { signInDisposableTeacher, expectNoPageOverflow } = require('./helpers');
const questions = [
  {
    question: 'Which place is a habitat?',
    options: ['Forest', 'Pencil', 'Spoon', 'Shoe'],
    correctIndex: 0,
    explanation: 'A forest gives living things food and shelter.',
  },
  {
    question: 'What do plants need?',
    options: ['Water', 'Plastic', 'Metal', 'Glass'],
    correctIndex: 0,
    explanation: 'Water helps plants grow.',
  },
];
async function create(page) {
  await signInDisposableTeacher(page, '-colonyrivals');
  const pptx = new pptxgen();
  pptx.addSlide().addText('Habitats provide food, water and shelter.', { x: 1, y: 1, w: 7, h: 1 });
  const buffer = await pptx.write({ outputType: 'nodebuffer' });
  const r = await page.request.post('/api/game/from-pptx', {
    multipart: {
      file: {
        name: 'habitats.pptx',
        mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        buffer,
      },
      subject: 'Science',
      topic: 'Colony habitats',
      grade: 'Grade 3',
      questionCount: '4',
      mode: 'arcade',
    },
  });
  expect(r.ok(), await r.text()).toBeTruthy();
  const { gameId } = await r.json();
  const edited = await page.request.patch(`/api/game/${gameId}/questions`, { data: { questions } });
  expect(edited.ok(), await edited.text()).toBeTruthy();
  return gameId;
}
test('learner name and PIN join, locked answer, one upgrade, reconnect and permanent report', async ({
  page,
  browser,
}, info) => {
  test.skip(!['windows-100', 'mobile', 'desktop-safari'].includes(info.project.name));
  test.setTimeout(190000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = await create(page);
  const roster = await (
    await page.request.post('/api/roster', {
      data: {
        name: 'Rivals class',
        rows: [{ ID: 'LIVE-' + id, Name: 'Amina Test' }],
        idCol: 'ID',
        nameCol: 'Name',
      },
    })
  ).json();
  expect(
    (await page.request.patch(`/api/game/${id}/classes`, { data: { rosterIds: [roster.id] } })).ok(),
  ).toBeTruthy();
  await page.goto('/colonyquest-live/' + id);
  await page.getByRole('button', { name: 'Open lobby', exact: true }).click();
  await expect(page.locator('#hostPhase')).toHaveText('Lobby open');
  const context = await browser.newContext({ viewport: info.project.use.viewport });
  const learner = await context.newPage();
  learner.on('pageerror', (e) => errors.push(e.message));
  try {
    await learner.goto('/play/' + id + '?activity=colonyquest-live');
    await expect(learner.locator('#nameGrid button')).toHaveCount(1);
    await learner.locator('#nameGrid button').click();
    await learner.locator('#authForm button[type=submit]').click();
    await learner.locator('#auPinNew').fill('2468');
    await learner.locator('#auPinConfirm').fill('2468');
    await learner.locator('#authForm button[type=submit]').click();
    await expect(learner).toHaveURL(new RegExp('/colonyquest-live-play/' + id));
    await expect(learner.locator('#question')).toHaveText('Your colony is ready!');
    await expect(page.locator('#hostCount')).toContainText('1 colonies');
    await page.locator('#start').click();
    await expect(learner.locator('#question')).toHaveText('Build our home');
    await expect(learner.locator('#choices button')).toHaveCount(0);
    await expect(learner.locator('#question')).toHaveText(questions[0].question, { timeout: 70000 });
    await learner.locator('#sound').click();
    await expect
      .poll(() => learner.locator('audio[data-colony-music]').evaluate((el) => el.currentTime))
      .toBeGreaterThan(0.1);
    await learner.getByRole('button', { name: 'A. Forest', exact: true }).click();
    await expect(learner.locator('#question')).toHaveText('Correct! Grow your colony.', {timeout:3000});
    const cheat = await learner.request.post(`/api/game/${id}/answer`, {
      data: { questionIndex: 0, choice: 0 },
    });
    expect(cheat.status()).toBe(409);
    await expect(learner.locator('#question')).toHaveText('Correct! Grow your colony.');
    await learner.getByRole('button', { name: /Worker ant/ }).click();
    await expect(learner.locator('#resources')).toContainText('2 workers');
    await page.locator('#pause').click();
    await expect(learner.locator('#question')).toHaveText('The meadow is resting');
    await expect
      .poll(() => learner.locator('audio[data-colony-music]').evaluate((el) => el.paused))
      .toBe(true);
    await learner.reload();
    await expect(learner.locator('#question')).toHaveText('The meadow is resting');
    await expect(learner.locator('#resources')).toContainText('2 workers');
    await page.locator('#resume').click();
    await expect(learner.locator('#question')).toHaveText(questions[1].question, { timeout: 35000 });
    await learner.getByRole('button', { name: 'A. Water', exact: true }).click();
    await expect(learner.locator('#question')).toHaveText('Correct! Grow your colony.');
    await learner.getByRole('button', { name: /^Collect materials/ }).click();
    await expect(learner.locator('#question')).toHaveText('Your colony made it through!', { timeout: 45000 });
    await expect(page.locator('#hostPhase')).toHaveText('Game complete');
    await expect(learner.locator('#cqCelebration')).toBeVisible();
    await expect(page.locator('#cqCelebration')).toBeVisible();
    await page.getByRole('button', { name: 'View results', exact: true }).click();
    const payload = await (await page.request.get(`/api/game/${id}/colonyquest-live`)).json();
    await page.selectOption('#history', payload.match.id);
    await page.locator('#viewReport').click();
    await expect(page.locator('#report')).toContainText('Amina Test');
    await expect(page.locator('#report')).toContainText('2 correct · 2 answered · 0 unanswered');
    expect((await learner.request.get(`/api/game/${id}/colonyquest-live/report`)).status()).toBe(401);
    await page.reload();
    await page.getByRole('button', { name: 'View results', exact: true }).click();
    await page.selectOption('#history', payload.match.id);
    await page.locator('#viewReport').click();
    await expect(page.locator('#report')).toContainText('Amina Test');
    await expectNoPageOverflow(learner);
    await expectNoPageOverflow(page);
    expect(errors).toEqual([]);
    await learner.screenshot({ path: info.outputPath('colony-rivals-learner.png') });
    await page.screenshot({ path: info.outputPath('colony-rivals-report.png'), fullPage: true });
  } finally {
    await context.close();
  }
});
test('teacher can test against computer colonies without changing the smartboard setup', async ({
  page,
}, info) => {
  test.skip(!['windows-100', 'mobile', 'desktop-safari'].includes(info.project.name));
  test.setTimeout(110000);
  const id = await create(page);
  await page.goto('/colonyquest/' + id);
  await expect(page.locator('#setup')).toBeVisible();
  const before = await (await page.request.get(`/api/game/${id}/colonyquest`)).json();
  await page.locator('#multiplayerLink').click();
  const pop = page.waitForEvent('popup');
  await page.getByRole('link', { name: 'Test against computer colonies' }).click();
  const learner = await pop;
  await expect(learner.locator('#connection')).toHaveText('Practice vs computer');
  await expect(learner.locator('#rank')).toContainText('of 4');
  await expect(learner.locator('#choices button')).toHaveCount(4, { timeout: 70000 });
  await expect(learner.locator('#colonyCanvas')).toHaveAttribute('data-ants', 'illustrated');
  await expect(learner.locator('#survival')).toContainText('Earth nest');
  await expect(learner.locator('#survival [role="progressbar"]')).toHaveAttribute('aria-valuemax', '12');
  await expect(learner.locator('#survival')).toContainText('Store food for drought');
  expect(await learner.locator('#timer').evaluate((el) => getComputedStyle(el).color)).toBe(
    'rgb(25, 60, 46)',
  );
  const music = learner.locator('audio[data-colony-music]');
  await expect.poll(() => music.evaluate((el) => el.paused)).toBe(true);
  await learner.locator('#sound').click();
  await expect.poll(() => music.evaluate((el) => el.currentTime)).toBeGreaterThan(0.1);
  await expect.poll(() => music.evaluate((el) => el.currentSrc)).toContain('ghibli-station');
  await learner.locator('.music-settings summary').click();
  await expect(learner.locator('#musicTrackLabel')).toContainText('The Mini Vandals');
  await learner.locator('#musicVolume').fill('25');
  await expect.poll(() => music.evaluate((el) => el.volume)).toBe(0.125);
  await expectNoPageOverflow(learner);
  await learner.locator('.music-settings summary').click();
  await learner.locator('#sound').click();
  await expect.poll(() => music.evaluate((el) => el.paused)).toBe(true);
  await learner.locator('#sound').click();
  await expect.poll(() => music.evaluate((el) => el.paused)).toBe(false);
  await expectNoPageOverflow(learner);
  await learner.screenshot({ path: info.outputPath('colony-rivals-playing.png') });
  await learner.getByRole('button', { name: 'A. Forest', exact: true }).click();
  await expect(learner.locator('#question')).toHaveText('Correct! Grow your colony.', { timeout: 15000 });
  await expect(learner.locator('.choices.upgrades img').first()).toBeVisible();
  expect(
    await learner
      .locator('.choices.upgrades img')
      .evaluateAll((images) => images.every((image) => image.complete && image.naturalWidth > 0)),
  ).toBe(true);
  await learner.screenshot({ path: info.outputPath('colony-rivals-upgrades.png'), fullPage: true });

  const after = await (await page.request.get(`/api/game/${id}/colonyquest`)).json();
  expect(after.game.colonyquest).toEqual(before.game.colonyquest);
  expect(after.session).toEqual(before.session);
  const live = await (await page.request.get(`/api/game/${id}/colonyquest-live`)).json();
  expect(live.match).toBeNull();
  expect(live.history).toHaveLength(0);
  await learner.close();
});

test('multiplayer opening uses recorded voice with ten computer rivals',async({page})=>{
 const id=await create(page);await page.goto('/colonyquest-live/'+id);
 const popup=page.waitForEvent('popup');await page.getByRole('link',{name:'Test against 10 computer colonies'}).click();const learner=await popup;
 const errors=[];learner.on('pageerror',e=>errors.push(e.message));
 await expect(learner.locator('#rank')).toContainText('of 11');
 await expect(learner.locator('#openingVoice')).toBeVisible();
 await learner.locator('#question').click();
 await expect.poll(()=>learner.locator('audio[data-opening-narration]').evaluate(a=>a.currentTime)).toBeGreaterThan(0);
 await expect.poll(()=>learner.locator('audio[data-opening-narration]').evaluate(a=>a.currentSrc)).toContain('colony-0.mp3');
 await learner.locator('#openingVoice').click();expect(await learner.locator('audio[data-opening-narration]').evaluate(a=>a.paused)).toBe(true);
 expect(errors).toEqual([]);await learner.close();
});
test('host can pause and resume one named learner from their colony card',async({page})=>{
 const {ColonyMatch}=require('../../colonyquest-multiplayer');
 const m=new ColonyMatch({id:'pause-ui',questions},{pacing:'individual',storyEnabled:false});
 const learner=m.join({studentId:'A',name:'Amina Test'});m.start();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route(/\/api\/game\/pause-ui\/colonyquest-live(?:\/player-pause)?$/,async route=>{
  if(route.request().method()==='POST') {const body=route.request().postDataJSON();expect(body.matchId).toBe(m.state.id);m.pausePlayer(body.playerId,body.paused);}
  return route.fulfill({json:{title:'Habitats',classes:[],rosterIds:[],history:[],attendance:[],match:m.snapshot(null,true)}});
 });
 await page.goto('/colonyquest-live/pause-ui');
 await expect(page.locator('#leaderboard')).toContainText('Amina Test');
 await page.getByRole('button',{name:'Pause learner',exact:true}).click();
 await expect(page.locator('#leaderboard')).toContainText('Paused by teacher');expect(learner.teacherPaused).toBe(true);
 await page.getByRole('button',{name:'Resume learner',exact:true}).click();
 await expect(page.getByRole('button',{name:'Pause learner',exact:true})).toBeVisible();expect(learner.teacherPaused).toBe(false);expect(errors).toEqual([]);
});

test('independent learner sees computer mode and starts a private two-colony match',async({page,browser},info)=>{
 test.skip(info.project.name!=='windows-100');test.setTimeout(60000);
 const id=await create(page);
 const context=await browser.newContext({baseURL:'http://127.0.0.1:4341'});
 try {
  const entered=await context.request.post('/api/game/'+id+'/enter',{data:{studentId:'SOLOPLAYER',name:'Solo Learner',pin:'4829'}});
  expect(entered.ok(),await entered.text()).toBeTruthy();
  const learner=await context.newPage();const errors=[];learner.on('pageerror',e=>errors.push(e.message));
  await learner.goto('/play/'+id);await learner.locator('#startBtn').click();
  await expect(learner.locator('[data-game="colonyquest-live"]')).toHaveCount(0);
  await expect(learner.locator('[data-game="colonyquest-solo"]')).toContainText('Play against the computer');
  await learner.locator('[data-game="colonyquest-solo"]').click();
  await expect(learner).toHaveURL(/solo=1/);
  await expect(learner.locator('#connection')).toHaveText('You vs Computer colony');
  await expect(learner.locator('#roundLabel')).toContainText('FIELD GUIDE');
  await learner.reload();await expect(learner.locator('#connection')).toHaveText('You vs Computer colony');
  expect(errors).toEqual([]);
  const teacher=await(await page.request.get('/api/game/'+id+'/colonyquest-live')).json();expect(teacher.match).toBeNull();
 }finally{await context.close();}
});

test('teacher lobby keeps its classroom through an incomplete room update', async ({page}) => {
  const room = {title:'Grade 3 meadow',classes:[{id:'3B3',name:'Grade 3B3',count:25}],
    rosterIds:['3B3'],match:null,history:[],attendance:[]};
  let response = room;
  await page.route('**/api/game/lobby-recovery/colonyquest-live', route=>route.fulfill({json:response}));
  await page.goto('/colonyquest-live/lobby-recovery');
  await expect(page.getByRole('checkbox',{name:/Grade 3B3/})).toBeChecked();
  response = {};
  await expect(page.locator('#error')).toContainText('Reconnecting');
  await expect(page.locator('#lessonTitle')).toHaveText(room.title);
  response = room;
  await expect(page.locator('#error')).toBeHidden();
  await expect(page.getByRole('checkbox',{name:/Grade 3B3/})).toBeChecked();
});
