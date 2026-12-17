const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const vm = require('node:vm');
const fs = require('node:fs');
const express = require('express');
const { once } = require('node:events');
const { registerColonyAssets } = require('../colonyquest-assets');

test('all Colony Quest entry pages use content-addressed public assets and fresh HTML', async t => {
  const app = express(), pages = registerColonyAssets(app);
  app.get('/colonyquest/:id', pages.board);
  app.get('/colonyquest-live/:id', pages.live);
  app.get('/colonyquest-live-play/:id', pages.live);
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => server.close());
  const site = 'http://127.0.0.1:' + server.address().port;
  const urls = new Set();
  for (const name of ['colonyquest','colonyquest-live','colonyquest-live-play']) {
    const page = await fetch(site + '/' + name + '/sample');
    assert.equal(page.headers.get('cache-control'),'no-store');
    const html = await page.text();
    if (name !== 'colonyquest') assert.match(html,/colonyquest-frames\.js/);
    for (const [,url] of html.matchAll(/(?:href|src)="(\/[^"]+\.(?:css|js|webp)(?:\?[^"]*)?)"/g)) {
      if (url === '/vendor/phaser.min.js') continue;
      assert.match(url,/^\/cq-static\/[a-f0-9]{16}\//);
      urls.add(url);
    }
  }
  assert.ok(urls.size>15);
  for (const url of urls) {
    const asset = await fetch(site+url);
    assert.equal(asset.status,200,url);
    assert.match(asset.headers.get('cache-control'), /immutable/);
    const bytes = Buffer.from(await asset.arrayBuffer());
    if (url.endsWith('.webp')) continue;
    const hash = crypto.createHash('sha256').update(bytes).digest('hex').slice(0,16);
    assert.equal(hash,url.split('/')[2]);
    if (url.endsWith('.js')) new vm.Script(bytes.toString());
  }
  const pip = [...urls].find(u=>u.endsWith('/pip-worker.webp'));
  const stale = await fetch(site+pip.replace(/[\da-f]{16}/,'0000000000000000'));
  assert.equal(stale.headers.get('cache-control'),'no-store');
  const track = await fetch(site+pip.replace('pip-worker.webp','music/ghibli-station-the-mini-vandals.mp3'),{headers:{Range:'bytes=0-31'}});
  assert.equal(track.status,206);
  assert.equal((await track.arrayBuffer()).byteLength,32);
});

test('class music attaches a media URL only when activated', () => {
  const media = {dataset:{},addEventListener(){},hasAttribute(key){return key in this;},
    pause(){this.paused=true;},play(){this.paused=false;return Promise.resolve();}};
  const window = {addEventListener(){}};
  const document = {createElement:()=>media,body:{appendChild(){}},addEventListener(){}};
  vm.runInNewContext(fs.readFileSync('public/colonyquest-music.js','utf8'), {window,document,setInterval(){}});
  const player = new window.ColonyMusic();
  player.setActive(false);
  assert.equal(media.src,undefined);
  player.setActive(true);
  assert.match(media.src,/\.mp3$/);
  assert.equal(media.paused,false);
});

test('duel clock shows the configured duration before the teacher starts', () => {
  const window = {}, fields = {};
  vm.runInNewContext(fs.readFileSync('public/colonyquest-duel-view.js','utf8'), {window});
  const duel = Object.create(window.ColonyDuelView.prototype);
  duel.state={phase:'lobby',duel:{minutes:5,stage:'lobby',gameRemainingMs:900000}};
  duel.announcement = {querySelector:()=>null};
  duel.el = key => fields[key] ||= {};
  duel.clock(3000);
  assert.equal(fields['[data-clock]'].textContent,'5:00');
});
