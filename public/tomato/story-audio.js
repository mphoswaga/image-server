// Only the current story segment owns the speaker. No media operation can
// advance, pause, or delay the authoritative classroom clock.
const StoryAudio = (() => {
  const pool = new Map();
  let current;
  function load(id) {
    const src = FleetVoices[id]?.src;
    if (!src) return null;
    if (!pool.has(id)) {
      const clip = new Audio();
      clip.preload = "auto";
      clip.src = src;
      pool.set(id, clip);
    }
    return pool.get(id);
  }
  function warm(id) {
    if (!navigator.connection?.saveData && !document.hidden) load(id);
  }
  function stop() {
    const job = current;
    if (!job) return;
    current = null;
    if (job.clip) {
      job.clip.onerror = null;
      job.clip.pause();
    }
    if (job.utterance) window.speechSynthesis.cancel();
  }
  // If a new release is still making its recordings, use only a local
  // English voice, and only for fixed story text. No roster content here.
  function fallback(job) {
    if (current !== job || document.hidden) return;
    const synth = window.speechSynthesis;
    if (!synth || !window.SpeechSynthesisUtterance) return;
    const cues = StoryScript[job.id].cues;
    if (job.last >= 0 && job.time >= cues[job.last][0] && job.time < (cues[job.last + 1]?.[0] ?? Infinity)) return;
    const line = cues.findLastIndex(([start]) => start <= job.time);
    if (line < 0 || line === job.last) return;
    // Some browsers populate their local voice list asynchronously.
    if (!job.voice && job.time >= (job.nextProbe || 0)) {
      job.voice = synth.getVoices().find((v) => v.localService && /^en(?:[-_]|$)/i.test(v.lang));
      job.nextProbe = job.time + 0.5;
    }
    const voice = job.voice;
    if (!voice) return;
    if (job.utterance) synth.cancel();
    job.utterance = null;
    job.last = line;
    const [at, text] = cues[line];
    const until = cues[line + 1]?.[0] ?? StoryScript[job.id].seconds;
    if (job.time - at > 0.9 && until - job.time < text.split(" ").length * 0.31) return;
    const say = new SpeechSynthesisUtterance(text);
    say.voice = voice;
    say.lang = voice.lang;
    say.rate = Math.max(1, Math.min(1.22, (text.split(" ").length * 0.36) / (until - job.time)));
    job.utterance = say;
    say.onend = say.onerror = () => {
      if (job.utterance === say) job.utterance = null;
    };
    synth.speak(say);
  }
  function failed(job, err) {
    if (current !== job) return;
    if (err?.name === "NotAllowedError") {
      job.blocked = true;
      job.onBlocked?.();
      return;
    }
    if (job.clip) {
      job.clip.onerror = null;
      job.clip.pause();
      pool.delete(job.id);
      job.clip = null;
    }
    fallback(job);
  }
  function play(job) {
    job.blocked = false;
    if (!job.clip) return fallback(job);
    job.clip.onerror = () => failed(job);
    job.clip.currentTime = job.time;
    job.clip.play().catch((error) => failed(job, error));
  }
  function retry() {
    if (!current?.blocked) return false;
    play(current);
    return true;
  }
  function sync(id, time, muted, onBlocked) {
    if (muted || document.hidden || time < 0 || time >= StoryScript[id].seconds) {
      stop();
      return null;
    }
    if (current?.id !== id) {
      stop();
      current = { id, time, clip: load(id), checked: time, last: -1, onBlocked };
      play(current);
    } else {
      const job = current;
      job.time = time;
      if (!job.clip) fallback(job);
      else if (!job.blocked && (time - job.checked > 0.5 || time < job.checked)) {
        job.checked = time;
        if (job.clip.readyState >= 2 && !job.clip.seeking && Math.abs(job.clip.currentTime - time) > 0.32)
          job.clip.currentTime = time;
      }
    }
    return current?.clip;
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
  return { sync, stop, warm, retry };
})();
