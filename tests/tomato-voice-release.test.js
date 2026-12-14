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
        const file = await response.arrayBuffer();
        const buffer = await context.decodeAudioData(file);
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
        // Brief, low-bitrate listening samples of the publicly released game audio.
        // Only include known music and dialogue. No microphone or session audio.
        const excerpts = {
          'fleet/voices/boss0-4918e149fb89.mp3': [1.4, 6.9],
          'fleet/voices/rage1-14ac51f96975.mp3': [0, 2.8],
          'fleet/voices/boss2-d8217aa0e051.mp3': [1.4, 7.6],
          'fleet/voices/rage3-36034c5f71d5.mp3': [0, 2.6],
          'fleet/voices/boss4-b588b5bf6da9.mp3': [1.4, 8],
        };
        const excerpt = excerpts[src];
        let review;
        if (excerpt) {
          const [start, end] = excerpt;
          const low = new OfflineAudioContext(1,Math.ceil((end-start)*16000),16000);
          const source = low.createBufferSource();
          source.buffer = buffer;
          source.connect(low.destination);
          source.start(0, start);
          const samples = (await low.startRendering()).getChannelData(0);
          review = Array.from(samples,s=>Math.round(Math.min(1,Math.max(-1,s))*32767));
        }
        return {duration:buffer.duration,windows,review};
      }, {...clip, seconds:track.seconds});
      if (stats.review) {
        const {Mp3Encoder}=await import('@breezystack/lamejs');
        const encoder=new Mp3Encoder(1,16000,48);
        const pcm=Int16Array.from(stats.review);
        const frames=[];
        for(let at=0;at<pcm.length;at+=1152)
          frames.push(Buffer.from(encoder.encodeBuffer(pcm.subarray(at,at+1152))));
        frames.push(Buffer.from(encoder.flush()));
        const audio = Buffer.concat(frames).toString("base64");
        for (let i=0;i<audio.length;i+=4000)
          console.log("Preview MP3",id,audio.slice(i,i+4000));
        delete stats.review;
      }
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
