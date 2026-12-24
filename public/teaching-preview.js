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
 .ls-rehearsal.is-class .smart-row{justify-content:center;margin:0}
 .ls-rehearsal.is-class svg.inking{touch-action:none;cursor:crosshair}
 .ls-rehearsal [data-ink][aria-pressed=true]{background:#ffe0aa;color:#66270d}
 .ls-rehearsal [hidden]{display:none!important}
 </style>
 <div class="smart-row" data-private><h2 style="margin-right:auto;font:600 23px Georgia">Teaching preview</h2><button data-close>Close</button></div>
 <p data-private role="status">Checking teacher examples…</p>
 <section hidden>
 <div class="smart-row" data-private><select aria-label="Worked example"></select><label><input type="checkbox" checked> Animate this slide</label><button data-present>Class view</button></div>
 <svg viewBox="0 0 1000 562.5" style="display:block;width:100%;border:1px solid #ded9c8" role="img" aria-label="Teaching steps"></svg>
 <progress aria-label="Steps revealed"></progress>
 <div class="smart-row"><button data-first>Reset</button><button data-prev>Previous</button><strong aria-live="polite"></strong><button class="primary" data-next>Next</button><button data-private data-last>Final</button><button data-ink aria-pressed="false" title="Draw on this example only. Marks stay on this device.">Pen</button><button data-clear disabled>Clear ink</button><button data-exit>Exit class view</button></div>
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
  const plan = () => data.options[select.selectedIndex];
  let step = 0;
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
  function classView(on) {
    setPen(false);
    clearInk();
    dialog.classList.toggle("is-class", on);
    if (on) draw(0);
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
  svg.onclick = () => {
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
    const { frames, index } = plan();
    step = Math.max(0, Math.min(n, frames.length - 1));
    if (!step) clearInk();
    include.checked = chosen.has(index);
    include.disabled = !include.checked && chosen.size >= 8;
    status.textContent = include.disabled
      ? "Eight slides selected. Untick another example to include this one."
      : "Use Next or the left and right arrow keys to rehearse each click.";
    q("progress").max = frames.length - 1;
    q("progress").value = step;
    svg.replaceChildren();
    const make = (tag, attrs) => {
      const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const k in attrs) node.setAttribute(k, attrs[k]);
      svg.append(node);
      return node;
    };
    const spoken = new Map();
    for (const f of frames.slice(0, step + 1))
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
            x: o.x + o.w / 2,
            y: o.y + o.h / 2,
            "dominant-baseline": "central",
            "text-anchor": "middle",
            "font-family": "Arial,sans-serif",
            "font-weight": 700,
            "font-size": (o.size * 100) / 72,
            fill: "#" + o.color,
          }).textContent = o.text;
        }
      }
    svg.append(ink);
    svg.setAttribute("aria-label", [...spoken.values()].join(", "));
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

  if (data.example) {
    q("h2").textContent = data.options[0].task;
    select.hidden = true;
    include.parentElement.hidden = true;
    save.parentElement.hidden = true;
    q("small").hidden = true;
  }
  q("section").hidden = false;
  select.onchange = () => draw(0);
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
    apply(chosen, reduced.checked);
    dialog.close();
  };
  draw(0);
};
