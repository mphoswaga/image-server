// Library thumbnails and the presentation use one SVG renderer.
window.drawTeachingFrame = function (
  svg,
  frames,
  step = frames.length - 1,
  motion = false,
) {
  svg.replaceChildren();
  let layer;
  const make = (tag, attrs) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const k in attrs) node.setAttribute(k, attrs[k]);
    layer.append(node);
    return node;
  };
  const spoken = new Map();
  for (const f of frames.slice(0, step + 1)) {
    layer = document.createElementNS(svg.namespaceURI, "g");
    svg.append(layer);
    if (motion && f === frames[step] && layer.animate)
      layer.animate(
        [
          { opacity: 0, transform: "translateY(6px)" },
          { opacity: 1, transform: "translateY(0px)" },
        ],
        { duration: 240, easing: "ease-out" },
      );
    for (const o of f.objects) {
      if (o.shape === "line") {
        make("line", {
          x1: o.x + (o.flipH ? o.w : 0),
          x2: o.x + (o.flipH ? 0 : o.w),
          y1: o.y + (o.flipV ? o.h : 0),
          y2: o.y + (o.flipV ? 0 : o.h),
          stroke: "#" + o.line,
          "stroke-width": o.weight,
        });
        continue;
      }
      if (o.line || o.fill)
        make(o.shape === "ellipse" ? "ellipse" : "rect", {
          ...(o.shape === "ellipse"
            ? {
                cx: o.x + o.w / 2,
                cy: o.y + o.h / 2,
                rx: o.w / 2,
                ry: o.h / 2,
              }
            : {}),
          ...(o.rotate
            ? {
                transform:
                  "rotate(" +
                  o.rotate +
                  " " +
                  (o.x + o.w / 2) +
                  " " +
                  (o.y + o.h / 2) +
                  ")",
              }
            : {}),
          ...(o.shape === "roundRect" ? { rx: Math.min(o.w, o.h) / 6 } : {}),
          x: o.x,
          y: o.y,
          width: o.w,
          height: o.h,
          fill: o.fill ? "#" + o.fill : "none",
          stroke: o.line ? "#" + o.line : "none",
          "stroke-width": 2.8,
        });
      if (o.text) {
        spoken.set([o.x, o.y, o.w, o.h].join(","), o.text);
        make("text", {
          x: o.align === "left" ? o.x : o.x + o.w / 2,
          y: o.y + o.h / 2,
          "dominant-baseline": "central",
          "text-anchor": o.align === "left" ? "start" : "middle",
          "font-family":
            o.font === "Georgia" ? "Georgia,serif" : "Arial,sans-serif",
          "font-weight": o.bold === false ? 400 : 700,
          "font-size": (o.size * 100) / 72,
          fill: "#" + o.color,
        }).textContent = o.text;
      }
    }
  }

  svg.setAttribute("aria-label", [...spoken.values()].join(", "));
};
window.rehearseTeaching = function (data, apply) {
  const dialog = document.createElement("dialog");
  dialog.className = "ls-rehearsal";
  dialog.setAttribute("aria-label", "Teaching preview");
  dialog.style.cssText =
    "margin:auto;width:min(760px,95vw);max-height:94dvh;overflow:auto;border:0;border-radius:16px;padding:20px;color:#153f37;background:#fffcf4";
  dialog.innerHTML = `<style>
 .smart-row{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:10px 0}
 .smart-row button,.smart-row select{padding:9px 12px;border:1px solid #aec6bb;border-radius:8px;background:white;color:#174438;font:600 14px system-ui;cursor:pointer}
 .smart-row button:disabled{opacity:.55;cursor:default}
 .smart-row button.primary{background:#126148;color:white}
 .ls-rehearsal::backdrop{background:#102520ab}
 .ls-rehearsal .smart-row select{max-width:100%;flex:1 1 310px;min-width:0}
 .ls-rehearsal [data-prompt]{border-left:4px solid #d4a13b;background:#fff0c7;padding:12px;color:#43341b;min-height:2.8em}
 .ls-rehearsal progress{width:100%;height:7px;accent-color:#13765a;display:block}
 .ls-rehearsal .smart-row button:focus-visible{outline:3px solid #edaf3a;outline-offset:2px}
 .ls-rehearsal.is-class{position:fixed;inset:0;background:#0d2623!important;color:white!important;width:100vw!important;height:100dvh;max-height:100dvh!important;max-width:100vw;border-radius:0!important;padding:8px!important;box-sizing:border-box}
 .ls-rehearsal.is-class [data-private],.ls-rehearsal:not(.is-class) [data-exit],.ls-rehearsal:not(.is-class) [data-ink],.ls-rehearsal:not(.is-class) [data-clear]{display:none!important}
 .ls-rehearsal.is-class section{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;gap:6px}
 .ls-rehearsal.is-class svg{height:calc(100dvh - 110px);border:none!important;cursor:pointer}
 .ls-rehearsal.is-class .smart-row{justify-content:center;margin:0;gap:6px}
 .ls-rehearsal:not(.is-class) [data-jump]{display:none!important}
 .ls-rehearsal.is-class .smart-row select[data-jump]{flex:0 1 230px;min-width:120px}
 .ls-rehearsal.is-class section>svg{min-height:0;flex:1}
 .ls-rehearsal.is-class [data-launch-model]{background:#ffdb89;color:#143855;border-color:#ffdb89}
 .ls-rehearsal.is-class svg:not(.inking) [data-live-title]{cursor:pointer;text-decoration:underline;fill:#1a5a98}
 .ls-rehearsal.is-class svg.inking{touch-action:none;cursor:crosshair}
 .ls-rehearsal [data-ink][aria-pressed=true]{background:#ffe0aa;color:#66270d}
 .ls-rehearsal [hidden]{display:none!important}
 </style>
 <div class="smart-row" data-private><h2 style="margin-right:auto;font:600 23px Georgia">Teaching preview</h2><button data-close>Close</button></div>
 <p data-private role="status">Checking teacher examples…</p>
 <section hidden>
 <div class="smart-row" data-private><select aria-label="Worked example"></select><label><input type="checkbox" checked> Animate this slide</label><button data-present>Class view</button></div>
 <div class="smart-row" data-private data-layout hidden><label>Slide design <select aria-label="Slide design" data-design></select></label><button type="button" data-compare aria-expanded="false">Compare designs</button></div>
 <div data-choices data-private hidden class="smart-row" style="align-items:stretch;flex-wrap:wrap"></div>
 <svg viewBox="0 0 1000 562.5" style="display:block;width:100%;border:1px solid #ded9c8" role="img" aria-label="Teaching steps"></svg>
 <progress aria-label="Steps revealed"></progress>
 <div class="smart-row"><button data-first>Reset</button><button data-prev>Previous</button><strong aria-live="polite"></strong><button class="primary" data-next>Next</button><button data-private data-last>Final</button><button data-ink aria-pressed="false" title="Draw on this example only. Marks stay on this device.">Pen</button><button data-clear disabled>Clear ink</button><button data-play hidden>Play rhythm</button><button data-exit>Exit class view</button></div>
 <p data-private data-prompt aria-live="polite"></p>
 <div class="smart-row" data-private><button class="primary" data-save></button><label><input data-reduce type="checkbox"> Reduce motion for selected slides</label></div>
 <small data-private>The slide count stays the same. Use PowerPoint Slide Show to reveal each step. Class view hides notes and starts again. Pen marks clear on reset or exit and are never exported.</small>
 </section>`;
  document.body.append(dialog);
  const q = (s) => dialog.querySelector(s),
    status = q("[role=status]"),
    select = q("select"),
    include = q("input"),
    svg = q("svg"),
    save = q("[data-save]");
  q("[data-close]").onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
  const chosen = new Set(data.chosen);
  data.options.forEach((p, i) =>
    select.add(
      new Option(
        p.level +
          " · Slide " +
          ((p.page ?? p.index) + 1) +
          " · " +
          (p.task || p.a + " " + p.op + " " + p.b) +
          " · " +
          (p.frames.length - 1) +
          " clicks",
        i,
      ),
    ),
  );
  const initial = data.options.findIndex((p) => p.index === data.startIndex);
  if (initial >= 0) select.selectedIndex = initial;
  const plan = () => data.options[select.selectedIndex];
  let step = 0;
  const designs = { ...data.designs },
    design = q("[data-design]");
  const compare = q("[data-compare]"),
    choices = q("[data-choices]");
  function hideChoices() {
    choices.hidden = true;
    choices.replaceChildren();
    compare.setAttribute("aria-expanded", "false");
  }
  compare.onclick = () => {
    if (!choices.hidden) return hideChoices();
    for (const opt of design.options) {
      const b = document.createElement("button");
      b.type = "button";
      b.style.cssText = "flex:1 1 140px;min-width:0";
      const thumb = document.createElementNS(svg.namespaceURI, "svg");
      thumb.setAttribute("viewBox", "0 0 1000 562.5");
      thumb.setAttribute("aria-hidden", "true");
      thumb.style.cssText = "display:block;width:100%;margin-bottom:6px";
      window.drawTeachingFrame(
        thumb,
        plan().alternatives?.[opt.value] || plan().frames,
      );
      b.append(thumb, opt.text);
      b.setAttribute("aria-pressed", String(design.value === opt.value));
      b.onclick = () => {
        design.value = opt.value;
        design.onchange();
        compare.focus();
      };
      choices.append(b);
    }
    choices.hidden = false;
    compare.setAttribute("aria-expanded", "true");
  };
  function chooseLayout() {
    hideChoices();
    design.replaceChildren(new Option("Studio", "studio"));
    for (const [id, name] of [
      ["paper", "Paper"],
      ["classic", "Classic"],
    ]) {
      if (plan().alternatives?.[id]) design.add(new Option(name, id));
    }
    design.value = designs[plan().index] || "studio";
    q("[data-layout]").hidden = design.options.length === 1;
  }
  design.onchange = () => {
    hideChoices();
    designs[plan().index] = design.value;
    clearInk();
    draw(step);
  };
  const reduced = q("[data-reduce]");
  reduced.checked =
    data.reducedMotion ??
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
  const isClass = () => dialog.classList.contains("is-class");
  const pen = q("[data-ink]"),
    clear = q("[data-clear]");
  const ink = document.createElementNS(svg.namespaceURI, "g");
  ink.setAttribute("aria-hidden", "true");
  let stroke = null;
  function clearInk() {
    stroke = null;
    ink.replaceChildren();
    clear.disabled = true;
  }
  function setPen(on) {
    stroke = null;
    pen.setAttribute("aria-pressed", String(on));
    svg.classList.toggle("inking", on);
  }
  pen.onclick = () => setPen(!svg.classList.contains("inking"));
  clear.onclick = clearInk;
  function mark(e) {
    if (!stroke || stroke.id !== e.pointerId) return;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      matrix.inverse(),
    );
    if (
      p.x < 0 ||
      p.y < 0 ||
      p.x > 1000 ||
      p.y > 562.5 ||
      stroke.line.points.numberOfItems >= 3000
    )
      return;
    const point = svg.createSVGPoint();
    point.x = p.x;
    point.y = p.y;
    stroke.line.points.appendItem(point);
  }
  svg.onpointerdown = (e) => {
    if (
      !isClass() ||
      !svg.classList.contains("inking") ||
      !e.isPrimary ||
      e.button !== 0
    )
      return;
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    const line = document.createElementNS(svg.namespaceURI, "polyline");
    for (const [key, value] of Object.entries({
      stroke: "#d63a12",
      "stroke-width": 5,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      fill: "none",
    }))
      line.setAttribute(key, value);
    if (ink.childElementCount >= 100) ink.firstElementChild.remove();
    ink.append(line);
    stroke = { line, id: e.pointerId };
    mark(e);
    clear.disabled = false;
  };
  svg.onpointermove = mark;
  svg.onpointerup =
    svg.onpointercancel =
    svg.onlostpointercapture =
      (e) => {
        if (stroke?.id === e.pointerId) stroke = null;
      };
  // Schedule all four beats against the audio clock. A rest has a visual
  // pulse but no sound. No network or audio permission is needed.
  let audio, pulse, timer;
  const play = q("[data-play]");
  function stopRhythm() {
    clearTimeout(timer);
    if (audio) {
      audio.close().catch(() => {});
      audio = null;
    }
    pulse?.remove();
    play.textContent = "Play rhythm";
  }
  dialog.addEventListener("close", stopRhythm);
  play.onclick = async () => {
    if (audio) return stopRhythm();
    try {
      const ctx = (audio = new AudioContext());
      play.textContent = "Stop rhythm";
      await ctx.resume();
      if (ctx !== audio) return;
      const origin = ctx.currentTime + 0.06,
        period = 0.64;
      plan().frames[0].beats.forEach((beat, i) => {
        if (beat.toLowerCase() !== "clap") return;
        const t = origin + period * i,
          buf = ctx.createBuffer(
            1,
            Math.ceil(0.14 * ctx.sampleRate),
            ctx.sampleRate,
          );
        const samples = buf.getChannelData(0);
        for (let j = 0; j < samples.length; j++) {
          const sec = j / ctx.sampleRate;
          samples[j] =
            (Math.random() - 0.5) *
            0.65 *
            Math.exp(-sec * 27) *
            (sec < 0.035 ? Math.cos(sec * 215) ** 2 : 1);
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 1450;
        src.connect(filter).connect(ctx.destination);
        src.start(t);
      });
      pulse = document.createElementNS(svg.namespaceURI, "circle");
      for (const [attr, v] of Object.entries({
        cy: 262,
        r: 87,
        fill: "none",
        stroke: "#fff",
        "stroke-width": 6,
      }))
        pulse.setAttribute(attr, v);
      function tick() {
        if (ctx !== audio) return;
        const elapsed = ctx.currentTime - origin,
          i = Math.floor(elapsed / period);
        if (i >= 4) return stopRhythm();
        if (i >= 0) {
          pulse.setAttribute("cx", 155 + i * 230);
          svg.append(pulse);
        }
        timer = setTimeout(
          tick,
          Math.max(12, ((i + 1) * period - elapsed) * 1000),
        );
      }
      tick();
    } catch {
      stopRhythm();
      play.textContent = "Audio unavailable";
    }
  };
  function classView(on) {
    stopRhythm();
    setPen(false);
    clearInk();
    dialog.classList.toggle("is-class", on);
    if (on) {
      hideChoices();
      draw(0);
    }
    dialog.scrollTop = 0;
    q(on ? "[data-next]" : "[data-present]").focus();
  }
  q("[data-present]").onclick = () => classView(true);
  q("[data-exit]").onclick = () => classView(false);
  dialog.oncancel = (e) => {
    if (isClass()) {
      e.preventDefault();
      classView(false);
    }
  };
  const jump = document.createElement("select");
  jump.dataset.jump = "";
  jump.setAttribute("aria-label", "Jump to teaching slide");
  jump.hidden = data.options.length < 2;
  data.options.forEach((item, i) =>
    jump.add(
      new Option(i + 1 + " · " + (item.task || item.kind || "Example"), i),
    ),
  );
  jump.onchange = () => {
    setPen(false);
    select.selectedIndex = jump.selectedIndex;
    select.onchange();
  };
  q("[data-first]").before(jump);
  svg.onclick = (event) => {
    if (
      isClass() &&
      !svg.classList.contains("inking") &&
      event?.target?.closest?.("[data-live-title]")
    ) {
      q("[data-launch-model]").click();
      return;
    }
    if (isClass() && !svg.classList.contains("inking")) draw(step + 1);
  };
  dialog.onkeydown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches("input, select"))
      return;
    const keys = {
      ArrowLeft: step - 1,
      ArrowRight: step + 1,
      Home: 0,
      End: Infinity,
    };
    if (Object.hasOwn(keys, e.key)) {
      e.preventDefault();
      if (!e.repeat) draw(keys[e.key]);
    }
  };
  function draw(n) {
    stopRhythm();
    const { index, alternatives } = plan();
    const frames = alternatives?.[design.value] || plan().frames;
    q("[data-play]").hidden = !frames[0].beats || n < 4 || !window.AudioContext;
    const forward = n === step + 1 && n < frames.length;
    step = Math.max(0, Math.min(n, frames.length - 1));
    if (!step) clearInk();
    include.checked = chosen.has(index);
    include.disabled = !include.checked && chosen.size >= 8;
    status.textContent = include.disabled
      ? "Eight slides selected. Untick another example to include this one."
      : "Use Next or the left and right arrow keys to rehearse each click.";
    q("progress").max = frames.length - 1;
    q("progress").value = step;
    window.drawTeachingFrame(svg, frames, step, forward && !reduced.checked);
    jump.selectedIndex = select.selectedIndex;
    if (
      isClass() &&
      q("[data-launch-model]") &&
      !q("[data-launch-model]").hidden &&
      window.teachingLab?.modelFor(plan())
    ) {
      const heading = frames[0].objects.find((o) => o.text)?.text;
      const node = Array.from(svg.querySelectorAll("text")).find(
        (n) => n.textContent === heading,
      );
      if (node) node.dataset.liveTitle = "";
    }
    svg.append(ink);
    q("strong").textContent = step + " / " + (frames.length - 1);
    q("[data-first]").disabled = q("[data-prev]").disabled = step === 0;
    q("[data-next]").disabled = q("[data-last]").disabled =
      step === frames.length - 1;
    q("[data-prompt]").textContent = "Ask the class · " + frames[step].prompt;
    save.disabled = !chosen.size || chosen.size > 8;
    save.textContent =
      "Apply to export (" +
      chosen.size +
      " slide" +
      (chosen.size === 1 ? "" : "s") +
      ")";
  }

  const refreshGuide = window.lessonChecks?.mount(
    dialog,
    plan,
    data.connected === true,
    () => classView(true),
    stopRhythm,
  );
  refreshGuide?.();
  if (data.example) {
    q("h2").textContent = data.options[0].task;
    select.hidden = true;
    include.parentElement.hidden = true;
    save.parentElement.hidden = true;
    q("small").hidden = true;
  }
  q("section").hidden = false;
  chooseLayout();
  select.onchange = () => {
    refreshGuide?.();
    chooseLayout();
    draw(0);
  };
  include.onchange = () => {
    if (include.checked) chosen.add(plan().index);
    else chosen.delete(plan().index);
    draw(step);
  };
  for (const [name, value] of Object.entries({
    first: () => 0,
    prev: () => step - 1,
    next: () => step + 1,
    last: () => Infinity,
  }))
    q("[data-" + name + "]").onclick = () => draw(value());
  save.onclick = () => {
    apply(chosen, reduced.checked, designs);
    dialog.close();
  };
  draw(0);
  if (data.present) classView(true);
  return dialog;
};
