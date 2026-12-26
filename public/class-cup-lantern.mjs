// Anchor the base at the wick. Each layer follows the rising air at a
// different speed so the tip curls before the body catches up.
function contour(height, width, bend, curl) {
  const tip = 300 + bend;
  const waist = 300 + curl;
  const top = 306 - height;
  const shoulder = 306 - height * 0.42;
  return `M300 306
    C${300 - width} 305 ${waist - width} ${shoulder} ${waist - width * 0.48} ${shoulder - height * 0.1}
    Q${tip + curl} ${top + height * 0.19} ${tip} ${top}
    C${tip + width * 0.22} ${top + height * 0.22} ${waist + width} ${shoulder} ${300 + width * 0.74} ${306 - height * 0.21}
    Q${300 + width * 0.6} 306 300 306Z`;
}

export function createLantern(svg) {
  const part = (id) => svg.querySelector('#' + id);
  const mantle = part('mantle'),
    tongue = part('tongue'),
    core = part('core');
  const spill = part('lightSpill'),
    glass = part('reflected'),
    rim = part('rim');
  const smoke = part('smoke'),
    wick = part('wick');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let state = 'lit',
    energy = 1,
    target = 1,
    noise = 0,
    active = true;
  let previous = 0,
    change = -10000,
    frame = 0,
    relighting = false;
  const opacity = (node, value) =>
    node.setAttribute('opacity', Math.min(1, Math.max(0, value)).toFixed(3));

  function paint(now) {
    const still = reduced.matches;
    const age = (now - change) / 1000;
    const dt = Math.max(0, Math.min(0.09, (now - previous) / 1000));
    previous = now;
    const rate = target === 0 ? 10 : target > energy ? 5 : 4;
    energy = still
      ? target
      : energy + (target - energy) * (1 - Math.exp(-dt * rate));
    if (energy < 0.006 && !target) energy = 0;
    const t = still ? 0 : now / 1000;
    const wave = Math.sin;
    const gust = still
      ? 0
      : wave(4.1 * t) + 0.44 * wave(10.7 * t) + 0.2 * wave(17.4 * t);
    const flicker = still
      ? 0
      : 0.045 * wave(7 * t) + 0.029 * wave(13.7 * t) + 0.014 * wave(22 * t);
    const flare =
      relighting && !still
        ? 0.24 * Math.exp(-Math.pow((age - 0.43) / 0.17, 2))
        : 0;
    const light = energy * (1 + flicker + flare);
    opacity(spill, light);
    opacity(glass, light * 0.96);
    opacity(rim, light * 0.92);
    opacity(
      wick,
      state === 'out' && !still && age < 1.9
        ? Math.max(energy, 0.6 * Math.exp(-age * 2))
        : energy,
    );
    const height = Math.min(106, 86 * light);
    const width = 34 * Math.sqrt(energy) * (1 - flicker);
    const bend = (7 + noise * 6) * gust * Math.sqrt(energy);
    const curl = still ? 0 : 5 * wave(5.3 * t - 1.2) * energy;

    mantle.setAttribute('d', contour(height, width * 1.18, bend, curl));
    tongue.setAttribute(
      'd',
      contour(height * 0.91, width, bend * 0.82, curl * 1.1),
    );
    core.setAttribute(
      'd',
      contour(height * (0.54 + flicker), width * 0.58, -curl, bend * 0.19),
    );
    const smoking = !still && state === 'out' && age < 1.9;
    if (smoking) {
      const y = 301 - age * 49,
        drift = 13 * wave(t * 3);
      smoke.setAttribute(
        'd',
        `M300 ${Math.min(303, y + 44)} q${drift} -13 1 -24 t${-drift} -24`,
      );
    }
    opacity(smoke, smoking ? 0.45 * Math.sin((Math.PI * age) / 1.9) : 0);
    return !still && (energy > 0 || target > 0 || smoking);
  }

  function animate(now) {
    frame = 0;
    if (now - previous < 32 || paint(now))
      frame = requestAnimationFrame(animate);
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function refresh() {
    stop();
    if (!active || document.hidden) return;
    if (paint(performance.now())) frame = requestAnimationFrame(animate);
  }
  reduced.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
  refresh();
  return {
    set(next, level) {
      const changed = next !== state || !active;
      active = true;
      noise = Math.max(0, Math.min(2, level || 0));
      target =
        next === 'lit'
          ? 1 - 0.16 * Math.min(noise, 1)
          : next === 'dim'
            ? 0.51 - 0.18 * Math.max(0, noise - 1)
            : 0;
      if (changed) {
        relighting = (state === 'out' || state === 'waiting') && target > 0;
        change = performance.now();
        state = next;
        refresh();
      }
    },
    stop() {
      active = false;
      stop();
    },
  };
}
