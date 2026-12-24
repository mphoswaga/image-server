window.rehearseTeaching = function (data, apply) {
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", "Teaching preview");
  dialog.style.cssText =
    "margin:auto;width:min(760px,95vw);max-height:94dvh;overflow:auto;border:0;border-radius:16px;padding:20px;color:#153f37;background:#fffcf4";
  dialog.innerHTML = `<style>
 .smart-row{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:10px 0}
 .smart-row button,.smart-row select{padding:9px 12px;border:1px solid #aec6bb;border-radius:8px;background:white;color:#174438;font:600 14px system-ui;cursor:pointer}
 .smart-row button:disabled{opacity:.55;cursor:default}
 .smart-row button.primary{background:#126148;color:white}
 </style>
 <div class="smart-row"><h2 style="margin-right:auto;font:600 23px Georgia">Teaching preview</h2><button data-close>Close</button></div>
 <p role="status">Checking teacher examples…</p>
 <section hidden>
 <div class="smart-row"><select aria-label="Worked example"></select><label><input type="checkbox" checked> Include this slide</label></div>
 <svg viewBox="0 0 1000 562.5" style="width:100%;border:1px solid #ded9c8" role="img" aria-label="Teaching steps"></svg>
 <div class="smart-row"><button data-first>Reset</button><button data-prev>Previous</button><strong aria-live="polite"></strong><button class="primary" data-next>Next</button><button data-last>Final</button></div>
 <p data-prompt aria-live="polite"></p>
 <div class="smart-row"><button class="primary" data-save></button></div>
 <small>Each example adds one slide before its original. The standard PowerPoint stays available. Please check playback in PowerPoint before class.</small>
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
        "Slide " +
          (p.index + 1) +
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
  function draw(n) {
    const { frames, index } = plan();
    step = Math.max(0, Math.min(n, frames.length - 1));
    include.checked = chosen.has(index);
    svg.replaceChildren();
    const make = (tag, attrs) => {
      const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const k in attrs) node.setAttribute(k, attrs[k]);
      svg.append(node);
      return node;
    };
    const spoken = [];
    for (const f of frames.slice(0, step + 1))
      for (const o of f.objects) {
        if (o.line || o.fill)
          make("rect", {
            x: o.x,
            y: o.y,
            width: o.w,
            height: o.h,
            fill: o.fill ? "#" + o.fill : "none",
            stroke: o.line ? "#" + o.line : "none",
            "stroke-width": 2.8,
          });
        if (o.text) {
          spoken.push(o.text);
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
    svg.setAttribute("aria-label", spoken.join(", "));
    q("strong").textContent = step + " / " + (frames.length - 1);
    q("[data-first]").disabled = q("[data-prev]").disabled = step === 0;
    q("[data-next]").disabled = q("[data-last]").disabled =
      step === frames.length - 1;
    q("[data-prompt]").textContent = "Ask the class · " + frames[step].prompt;
    save.disabled = !chosen.size || chosen.size > 8;
    save.textContent =
      "Apply to PowerPoint (+" +
      chosen.size +
      " slide" +
      (chosen.size === 1 ? "" : "s") +
      ")";
  }
  status.textContent =
    "Choose up to eight demonstrations. Use Next to rehearse each click.";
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
    apply(chosen);
    dialog.close();
  };
  draw(0);
};
