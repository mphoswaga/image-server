// Release smoke test for the public Earth Defenders demo. Keep it out of
// offline/unit runs. No sign-in, multiplayer room, or model calls are needed.
const test = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("@playwright/test");
const { tracks } = require("../tomato-voices");

test("Deployed Earth Defenders voices decode and contain speech at the caption cues", {
  skip: process.env.GITHUB_HEAD_REF !== "codex/verify-earth-defenders-voices" && process.env.TEST_LIVE_VOICES !== "1",
  timeout: 85000,
}, async (t) => {
  const browser = await chromium.launch({channel: "chrome"});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto("https://lesson.educscope.com/tomato/?demo=1", {waitUntil:"domcontentloaded",timeout:30000});
  await page.getByRole("button", {name:"Earth Defenders", exact:true}).click({timeout:6000});
  const clips = JSON.parse(await page.locator("#voiceCast").textContent({timeout:4000}));
  console.log("Recorded roles", Object.keys(clips).sort().join(","));
  for (const [id, track] of Object.entries(tracks)) {
    await t.test("Listen for " + id, async () => {
      const clip = clips[id];
      assert.ok(clip, "Recording missing for " + id);
      assert.deepEqual(clip.lines, track.lines);
      assert.match(clip.src, /^fleet\/voices\/\w+-[a-f0-9]+\.mp3$/);
      const stats = await page.evaluate(async ({src, lines, seconds}) => {
        const response = await fetch(src, {signal:AbortSignal.timeout(7500)});
        if (!response.ok) throw Error("Audio returned " + response.status);
        const context = new OfflineAudioContext(1,24000,24000);
        const buffer = await context.decodeAudioData(await response.arrayBuffer());
        const samples = buffer.getChannelData(0);
        const windows = lines.map(([start], i) => {
          const stop = lines[i+1]?.[0] ?? seconds;
          let active = 0, peak = 0;
          for(let j=Math.round(start*24000);j+480<=stop*24000;j+=480){
            let power = 0;
            for(let k=j;k<j+480;k++) power+=samples[k]*samples[k];
            const rms=Math.sqrt(power/480);
            if(rms > .025) active+=20;
            peak=Math.max(peak,rms);
          }
          return {active,peak:Math.round(peak*1000)/1000};
        });
        return {duration:buffer.duration,windows};
      }, {...clip, seconds:track.seconds});
      console.log("Playback", id, JSON.stringify(stats), clip.src);
      assert.ok(Math.abs(stats.duration - track.seconds) < .15);
      for(const {active,peak} of stats.windows) {
        assert.ok(active>=300 && peak>.045, "Dialogue too quiet");
      }
      if(id==="captain")return;
      await page.locator("#castChoice").selectOption({index:Number(id.at(-1))});
      const control = page.locator(id.startsWith("boss")?"#listenIntro":"#listenRage");
      await control.click({timeout:2500});
      assert.equal(await page.locator("#castQuote").textContent(), "“"+track.lines[0][1]+"”");
      await control.click({timeout:2500});
      assert.equal(await page.locator("#castQuote").textContent(), "");
    });
  }
});
