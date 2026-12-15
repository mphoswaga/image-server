// Original looping lobby score. Render once locally, including reverb tails
// across the loop boundary. The projector leads, pupils can opt in separately.
const LobbyMusic = (() => {
  const button = document.getElementById("lobbyMusic");
  let ctx,
    buffer,
    gain,
    source,
    visible = false,
    enabled;
  function compose(context) {
    const rate = 16000;
    const loop = context.createBuffer(2, 32 * rate, rate);
    const left = loop.getChannelData(0),
      right = loop.getChannelData(1);
    function note(start, key, length, amp, pan, bell = false) {
      const step = (2 * Math.PI * 440 * 2 ** ((key - 69) / 12)) / rate;
      for (let i = 0; i < length * rate; i++) {
        const t = i / rate,
          phase = i * step;
        const shape = bell
          ? Math.min(1, t * 50) * Math.exp(-2 * t) * (1 - t / length)
          : Math.sin((Math.PI * t) / length) ** 2;
        const sample =
          amp *
          shape *
          (Math.sin(phase) + 0.28 * Math.sin(phase * (bell ? 3.003 : 1.003)));
        const at = (Math.round(start * rate) + i) % left.length;
        left[at] += sample * (1 - pan);
        right[at] += sample * (1 + pan);
      }
    }
    const chords = [
      [38, 57, 61, 66],
      [33, 52, 59, 61],
      [35, 54, 57, 62],
      [31, 50, 57, 59],
      [38, 54, 61, 64],
      [40, 55, 59, 66],
      [31, 50, 57, 62],
      [33, 52, 59, 64],
    ];
    const melody = [
      [76, 81],
      [73],
      [78, 76, 74],
      [71],
      [69, 76],
      [79, 78, 71],
      [74, 81],
      [76, 73],
    ];
    chords.forEach((chord, bar) => {
      chord.forEach((key, i) =>
        note(
          bar * 4 - 1 + 32,
          key,
          6,
          i ? 0.052 : 0.073,
          [0, -0.36, 0.35, -0.14][i],
        ),
      );
      melody[bar].forEach((key, i) => {
        const start = bar * 4 + [0.5, 2, 2.75][i],
          pan = bar % 2 ? 0.32 : -0.32;
        note(start, key, 3, 0.068, pan, true);
        note(start + 0.75, key, 3, 0.021, -pan, true);
      });
    });
    return loop;
  }
  function refresh() {
    const play =
      visible && enabled && !document.hidden && ctx?.state === "running";
    if (play && !source) {
      buffer ??= compose(ctx);
      gain = ctx.createGain();
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain).connect(ctx.destination);
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.57, ctx.currentTime + 1.4);
      source.start();
    } else if (!play && source) {
      const now = ctx.currentTime;
      const volume = gain.gain.value;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.22);
      source.stop(now + 0.23);
      source = null;
    }
    button.textContent = source ? "♫ Mute space music" : "♫ Play space music";
    button.setAttribute("aria-pressed", String(!!source));
  }
  function unlock() {
    if (enabled === false) return;
    try {
      ctx ??= new AudioContext();
      enabled = true;
      ctx.onstatechange = refresh;
      ctx
        .resume()
        .then(refresh)
        .catch(() => {
          enabled = false;
          refresh();
        });
    } catch {
      button.hidden = true;
    }
  }
  button.onclick = () => {
    if (source) {
      enabled = false;
      refresh();
    } else {
      enabled = true;
      unlock();
    }
  };
  document.addEventListener("visibilitychange", refresh);
  return {
    unlock,
    show(value) {
      visible = value;
      refresh();
    },
  };
})();
