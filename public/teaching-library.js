export async function browseExamples({ subject, topic, focus, grade, notify }) {
  const url = "/api/teaching-examples";
  const res = await fetch(url);
  if (!res.ok) throw Error("Unavailable");
  const entries = await res.json();
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", "Teaching examples");
  dialog.className = "teaching-library";
  dialog.innerHTML = `<style>
.teaching-library{margin:auto;padding:clamp(14px,3vw,30px);color:#123d38;background:#fffcf4;max-width:min(880px,95vw);width:100%;max-height:92dvh;overflow:auto;border:0;border-radius:16px}
.teaching-library::backdrop{background:#112c29ad}
.teaching-library .filters .live-only{display:inline-flex;align-items:center;gap:6px;width:auto;margin:0}.teaching-library .filters .live-only input{width:18px;min-width:18px;height:18px;flex:none;padding:0}
.teaching-library header,.teaching-library .filters,.teaching-library .example-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:transparent;position:static;padding:0;box-shadow:none;border:none}
.teaching-library header h2{margin:0 auto 0 0;font:600 26px Georgia}
.teaching-library input,.teaching-library select{width:auto;flex:1 1 180px;min-width:0;padding:10px;background:white;border:1px solid #acc3b9;border-radius:8px;color:inherit}
.teaching-library .example-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:18px}
.teaching-library .example-list{max-height:47dvh;overflow:auto;border-block:1px solid #c9dad0}
.teaching-library .example-list button{color:inherit;padding:10px;text-align:left;background:none;border:0;border-bottom:1px solid #e1e3da;width:100%;font:600 15px system-ui;cursor:pointer}
.teaching-library .example-list small{display:block;color:#43665d;font:12px system-ui;margin-top:3px}
.teaching-library .example-list button[aria-pressed=true]{background:#d6ebdf;border-left:4px solid #10624e}
.teaching-library .example-list button:hover{background:#e7f2ea}
.teaching-library .example-info{padding:16px;background:white;border:1px solid #d8e2db;border-radius:12px;overflow-wrap:anywhere}
.teaching-library .example-info h3{font:600 24px Georgia;margin:0}
.teaching-library p{margin:12px 0;line-height:1.5}
@media(max-width:650px){.teaching-library .example-layout{grid-template-columns:1fr}.teaching-library .example-list{max-height:24dvh}}
</style>
<header><h2>Teaching examples</h2><button class="btn ghost" data-close>Close</button></header>
<p>Choose an example to rehearse it or use it as a starting point for a lesson.</p>
<div class="filters"><input type="search" aria-label="Search topics" placeholder="Try computer parts or fractions"><select aria-label="Filter subject"><option value="">All subjects</option></select><label class="live-only"><input type="checkbox" data-live-only> Interactive only</label></div>
<p role="status"></p><div class="example-layout"><div class="example-list"></div>
<div class="example-info"><h3></h3><svg data-sample role="img" viewBox="0 0 1000 562.5" style="display:block;width:100%;margin-top:12px;border:1px solid #d8e2db" hidden></svg><p data-body></p><div class="example-actions">
<button class="btn accent" data-preview>Play example</button>
<button type="button" class="btn ghost" data-live hidden>Explore live</button>
<button class="btn ghost" data-download>Download PowerPoint</button>
<button class="btn ghost" data-use>Use in lesson</button></div>
<p class="hint">Use in lesson fills the subject and topic, and adds this example to your teaching focus. Check the grade and objectives before generating.</p></div></div>`;
  const q = (s) => dialog.querySelector(s),
    search = q("input"),
    filter = q("select"),
    liveOnly = q("[data-live-only]"),
    list = q(".example-list"),
    info = q(".example-info"),
    status = q("[role=status]");
  for (const s of [...new Set(entries.map((r) => r.subject))].sort())
    filter.add(new Option(s, s));
  filter.value =
    entries.find(
      (r) => r.subject.toLowerCase() === subject.value.trim().toLowerCase(),
    )?.subject || "";
  let current, request;
  const buttons = [...info.querySelectorAll("button")];
  async function open(row, btn) {
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    current = null;
    q("[data-sample]").style.display = "none";
    buttons.forEach((b) => (b.disabled = true));
    for (const b of list.children)
      b.setAttribute("aria-pressed", String(btn === b));
    q("h3").textContent = row.title;
    q("[data-body]").textContent = "Loading example…";
    try {
      const r = await fetch(
        url +
          "?id=" +
          row.index +
          "&grade=" +
          encodeURIComponent(grade?.value || ""),
        { signal },
      );
      if (!r.ok) throw Error();
      const d = await r.json();
      if (signal.aborted) return;
      current = { ...d, row };
      const match = window.teachingLab?.modelFor(d.plan);
      q("[data-live]").hidden = !match || !window.openTeachingBoard;
      q("[data-live]").onclick = () =>
        window.openTeachingBoard(match, { online: true });
      const sample = q("[data-sample]");
      window.drawTeachingFrame(sample, d.plan.frames);
      sample.removeAttribute("hidden");
      sample.style.display = "block";
      q("[data-body]").textContent = d.example;
      buttons.forEach((b) => (b.disabled = false));
    } catch {
      if (!signal.aborted)
        q("[data-body]").textContent = "Choose the example again to retry.";
    }
  }
  function render() {
    const term = search.value.toLowerCase().trim();
    const rows = entries.filter(
      (r) =>
        (!filter.value || filter.value === r.subject) &&
        (!liveOnly.checked ||
          window.teachingLab?.modelFor({ task: r.title, level: r.subject })) &&
        [r.title, r.subject, r.format].join(" ").toLowerCase().includes(term),
    );
    list.replaceChildren();
    list.scrollTop = 0;
    request?.abort();
    current = null;
    q("[data-sample]").style.display = "none";
    status.textContent = rows.length
      ? rows.length + " of " + entries.length + " examples"
      : "No matches. Try another term or choose All subjects.";
    info.hidden = !rows.length;
    rows.forEach((r) => {
      const b = document.createElement("button"),
        small = document.createElement("small");
      b.textContent = r.title;
      const live = window.teachingLab?.modelFor({
        task: r.title,
        level: r.subject,
      });
      small.textContent =
        r.subject + " · " + r.format + (live ? " · Interactive" : "");
      b.append(small);
      b.onclick = () => open(r, b);
      list.append(b);
    });
    if (rows.length) open(rows[0], list.firstElementChild);
  }
  q("[data-close]").onclick = () => dialog.close();
  dialog.onclose = () => {
    request?.abort();
    dialog.remove();
  };
  q("[data-preview]").onclick = () => {
    if (current)
      window.rehearseTeaching(
        {
          options: [current.plan],
          chosen: [current.row.index],
          connected: true,
          example: true,
        },
        () => {},
      );
  };
  q("[data-download]").onclick = async () => {
    if (!current) return;
    const { row } = current;
    try {
      const response = await fetch(url + "?id=" + row.index + "&format=pptx");
      if (!response.ok) throw Error();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await response.blob());
      a.download = "LessonScope-" + row.title.replaceAll(" ", "-") + ".pptx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch {
      status.textContent = "The download failed. Please try again.";
    }
  };
  q("[data-use]").onclick = () => {
    if (!current) return;
    const { row, example } = current;
    const note = "Model " + row.title + " using this example: " + example;
    const next = focus.value.includes(note)
      ? focus.value
      : [focus.value, note].filter(Boolean).join("\n");
    if (focus.maxLength > 0 && next.length > focus.maxLength) {
      status.textContent =
        "There is not enough space in Teaching focus. Shorten it first. Your lesson is unchanged.";
      return;
    }
    if (
      [
        [subject, row.subject],
        [topic, row.title],
      ].some(([field, value]) => field.value.trim() && field.value !== value) &&
      !confirm(
        "Replace your current subject and topic with " +
          row.subject +
          " — " +
          row.title +
          "? Your teaching focus will be kept.",
      )
    )
      return;
    for (const [field, value] of [
      [subject, row.subject],
      [topic, row.title],
      [focus, next],
    ]) {
      field.value = value;
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.dispatchEvent(new Event("change", { bubbles: true }));
    }
    dialog.close();
    notify("Example added. Review the grade and objectives before generating.");
  };
  liveOnly.parentElement.hidden = !window.teachingLab;
  liveOnly.onchange = search.oninput = filter.onchange = render;
  document.body.append(dialog);
  dialog.showModal();
  render();
  search.focus();
}
