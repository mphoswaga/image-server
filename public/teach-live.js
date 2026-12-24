(() => {
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const btn = (text, fn) => {
    const b = el("button", text);
    b.type = "button";
    b.onclick = fn;
    return b;
  };
  const textList = (a) =>
    (Array.isArray(a) ? a : [a]).filter(
      (x) => typeof x === "string" && x.trim(),
    );
  function goals(p) {
    return [
      {
        type: "title",
        title: p.topic || "Today’s lesson",
        subtitle: p.learningOutcome,
      },
      ...(textList(p.successCriteria).length
        ? [
            {
              title: "What success looks like",
              bullets: textList(p.successCriteria),
            },
          ]
        : []),
    ];
  }
  function matchFor(s, p, subject) {
    const lab = window.teachingLab;
    if (!lab) return null;
    const value = lab.modelFor({ ...p, subject, task: p?.task || s.title });
    if (value?.exact) return value;
    const time = [s.title, s.example, ...textList(s.bullets)]
      .join(" ")
      .match(/\b(0?[1-9]|1[0-2]):[0-5]\d\b/g);
    if (
      (value?.id === "clock" ||
        /\b(clock|telling (the )?time|reading (the )?time)\b/i.test(s.title)) &&
      time?.length === 1
    )
      return lab.modelFor({ kind: "Clock", steps: time });
    return value || lab.modelFor({ task: s.title, subject });
  }
  function launch(load, { pilot = false } = {}) {
    if (document.querySelector("dialog.tl-live[open]")) return;
    const d = el("dialog", null, "tl-live");
    d.setAttribute("aria-label", "Teach live");
    const bar = el("div", null, "tl-bar"),
      footer = el("div", null, "tl-bar tl-bottom"),
      screen = el("div", null, "tl-screen");
    const decks = el("select"),
      slides = el("select"),
      count = el("span"),
      progress = el("progress");
    decks.setAttribute("aria-label", "Choose lesson");
    slides.setAttribute("aria-label", "Choose slide");
    count.setAttribute("aria-live", "polite");
    progress.setAttribute("aria-label", "Lesson progress");
    const abort = new AbortController();
    let list = [],
      deck,
      i = 0,
      step = 0,
      parts = [],
      selected,
      plan,
      diagram,
      model,
      board,
      owned = false;
    const exit = btn("Exit", () => d.close());
    const full = btn("Full screen", toggle);
    const interact = btn("Interact", () => openModel(model));
    const picker = el("select");
    picker.setAttribute("aria-label", "Choose interactive model");
    const back = btn("Previous", () => move(-1)),
      next = btn("Next", () => move(1)),
      reset = btn("Restart slide", () => {
        step = 0;
        paint();
      });
    function openModel(m) {
      if (!m || board?.open) return;
      board = window.openTeachingBoard(m, { overlay: true, online: pilot });
      board.querySelector(".lb-top button:last-child").textContent = "Done";
      board.addEventListener(
        "close",
        () => {
          board = null;
          if (d.open) (model ? interact : picker).focus();
        },
        { once: true },
      );
    }
    bar.append(el("strong", "Teach live"), decks, slides, full, exit);
    footer.append(back, reset, count, picker, interact, next);
    d.append(bar, screen, progress, footer);
    screen.append(el("p", "Opening lesson…"));
    footer.hidden = slides.hidden = decks.hidden = progress.hidden = true;
    document.body.append(d);
    async function toggle() {
      try {
        if (owned && document.fullscreenElement) {
          await document.exitFullscreen();
          return;
        }
        if (
          !document.fullscreenElement &&
          document.documentElement.requestFullscreen
        ) {
          owned = true;
          await document.documentElement.requestFullscreen();
        }
      } catch {
        owned = false;
        full.title = "Your browser kept the presentation in this tab.";
      }
    }
    const sync = () => {
      full.textContent = document.fullscreenElement
        ? "Windowed"
        : "Full screen";
      full.hidden =
        !document.fullscreenEnabled || (!owned && !!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", sync, {
      signal: abort.signal,
    });
    d.addEventListener(
      "close",
      () => {
        abort.abort();
        board?.close();
        d.remove();
        if (owned && document.fullscreenElement === document.documentElement)
          document.exitFullscreen().catch(() => {});
      },
      { once: true },
    );
    toggle().then(() => {
      if (
        !d.open &&
        owned &&
        document.fullscreenElement === document.documentElement
      )
        document.exitFullscreen().catch(() => {});
      sync();
    });
    d.showModal();
    function move(n) {
      if (n > 0 && step < parts.length) {
        step++;
        paint();
        return;
      }
      if (n < 0 && step > 0) {
        step--;
        paint();
        return;
      }
      const j = i + n;
      if (j >= 0 && j < deck.slides.length) {
        i = j;
        render(n < 0);
      }
    }
    d.onkeydown = (e) => {
      if (
        !deck ||
        e.target.matches("select,input") ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey
      )
        return;
      if (["ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(e.key)) {
        e.preventDefault();
        if (!e.repeat) move(["ArrowLeft", "PageUp"].includes(e.key) ? -1 : 1);
      }
    };
    screen.onclick = (e) => {
      if (
        !deck ||
        e.target.closest("button,a,select") ||
        window.getSelection()?.toString()
      )
        return;
      if (model && e.target.closest(".tl-diagram,.tl-picture,.tl-inline"))
        openModel(model);
      else move(1);
    };
    function paint() {
      if (diagram)
        window.drawTeachingFrame(
          diagram,
          plan.frames,
          step,
          !matchMedia("(prefers-reduced-motion: reduce)").matches,
        );
      else parts.forEach((n, j) => (n.hidden = j >= step));
      if (!diagram && step)
        parts[step - 1]?.scrollIntoView({ block: "nearest" });
      if (!step) screen.scrollTop = 0;
      back.disabled = i === 0 && step === 0;
      reset.disabled = step === 0;
      next.disabled = i === deck.slides.length - 1 && step === parts.length;
      next.textContent =
        step < parts.length
          ? "Reveal →"
          : next.disabled
            ? "End of lesson"
            : "Next →";
      count.textContent =
        i +
        1 +
        " / " +
        deck.slides.length +
        (parts.length
          ? "  ·  " + step + " of " + parts.length + " reveals"
          : "");
      progress.max = deck.slides.length;
      progress.value = i + (step + 1) / (parts.length + 1);
    }
    function render(end = false) {
      slides.selectedIndex = i;
      selected = deck.slides[i];
      screen.replaceChildren();
      screen.scrollTop = 0;
      plan = deck.options?.find((p) => p.index === i);
      model = matchFor(selected, plan, deck.subject || deck.context?.subject);
      interact.hidden = !model;
      picker.hidden = !!model || !window.teachingLab;
      if (model)
        interact.textContent =
          "Interact · " + window.teachingLab.models.get(model.id).name;
      parts = [];
      diagram = null;
      const s = selected,
        content = el("div", null, "tl-content");
      screen.append(content);
      if (plan?.frames?.length && window.drawTeachingFrame) {
        diagram = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        diagram.setAttribute("viewBox", "0 0 1000 562.5");
        diagram.setAttribute("class", "tl-diagram");
        if (model) diagram.style.cursor = "pointer";
        content.append(diagram);
        parts = plan.frames.slice(1);
      } else {
        content.append(
          el(
            "small",
            s.type === "title"
              ? deck.subject || deck.context?.subject || "Lesson"
              : "Slide " + (i + 1),
          ),
        );
        content.append(el("h1", s.title || "Lesson"));
        if (s.subtitle) content.append(el("p", s.subtitle));
        const grid = el("div", null, "tl-grid"),
          copy = el("div");
        grid.append(copy);
        content.append(grid);
        if (
          s.image &&
          /^\/(?![\/\\])/.test(s.image) &&
          s.pictureMode !== "hide"
        ) {
          const picture = el("img", null, "tl-picture");
          picture.alt = s.title || "";
          picture.src = s.image;
          picture.onerror = () => picture.remove();
          if (model) picture.style.cursor = "pointer";
          grid.append(picture);
        }
        const add = (value, hidden = false, cls = "tl-line") => {
          for (const text of textList(value)) {
            const n = el("p", text, cls);
            copy.append(n);
            if (hidden) parts.push(n);
          }
        };
        add(s.bullets);
        if (s.table?.rows?.length) {
          const wrap = el("div", null, "tl-table"),
            table = el("table");
          for (const [j, row] of [
            s.table.headers || [],
            ...s.table.rows,
          ].entries()) {
            const tr = el("tr");
            for (const cell of row)
              tr.append(el(j ? "td" : "th", String(cell ?? "")));
            table.append(tr);
          }
          wrap.append(table);
          copy.append(wrap);
        }
        if (
          model?.exact &&
          !s.image &&
          !s.table &&
          !s.youtube &&
          model.id === "clock"
        ) {
          const inline = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "svg",
          );
          inline.setAttribute("viewBox", "0 0 800 470");
          inline.setAttribute("class", "tl-inline");
          inline.setAttribute("aria-hidden", "true");
          inline.innerHTML = window.teachingLab.models
            .get("clock")
            .draw(model.v, false);
          grid.append(inline);
        }
        const visual = s.classroomVisual || s.visual;
        if (visual?.items?.length && !s.bullets?.length) {
          add(visual.prompt);
          add(visual.items);
        }
        add(s.example, false, "tl-example");
        add(s.worked?.task, false, "tl-example");
        for (const sc of s.shortcuts || [])
          add([sc.action, sc.keys].filter(Boolean).join("  ·  "));
        add(s.worked?.steps, true, "tl-answer");
        add(s.reveal, true, "tl-answer");
        if (
          /^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(s.youtube?.url)
        ) {
          const a = el("a", "Play video ↗");
          a.href = s.youtube.url;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          copy.append(a);
        }
      }
      step = end ? parts.length : 0;
      paint();
    }
    function choose() {
      deck = list[decks.selectedIndex];
      i = 0;
      slides.replaceChildren();
      deck.slides.forEach((s, j) =>
        slides.add(new Option(j + 1 + " · " + (s.title || "Slide"), j)),
      );
      render();
    }
    decks.onchange = choose;
    slides.onchange = () => {
      i = slides.selectedIndex;
      render();
    };
    picker.onchange = () => {
      const id = picker.value;
      picker.selectedIndex = 0;
      if (id) openModel({ id });
    };
    Promise.all([
      Promise.resolve().then(() => load(abort.signal)),
      window.openTeachingBoard && window.teachingLab
        ? null
        : import("/teaching-lab.js?v=1").then(
            () => import("/teaching-board.js?v=2"),
          ),
      window.drawTeachingFrame ? null : import("/teaching-preview.js?v=7"),
    ])
      .then(([data]) => {
        if (!d.open) return;
        list = data
          .map((view) =>
            view.plan ? { ...view, slides: goals(view.plan) } : view,
          )
          .filter(
            (v) =>
              (v.lessonPurpose || "lesson") === "lesson" &&
              v.slides?.length &&
              !v.slides.some(
                (s) => s.assessmentProtected || s.assessmentPhaseType,
              ),
          );
        if (!list.length)
          throw Error(
            "Open a teaching lesson with slides or learning goals. Protected assessments stay in the editor.",
          );
        picker.add(new Option("Interactive tools…", ""));
        for (const m of window.teachingLab.models.values())
          picker.add(new Option(m.topic + " · " + m.name, m.id));
        list.forEach((v, j) =>
          decks.add(
            new Option(
              "Deck " + (j + 1) + " · " + (v.slides[0].title || "Lesson"),
              j,
            ),
          ),
        );
        footer.hidden = slides.hidden = progress.hidden = false;
        decks.hidden = list.length === 1;
        choose();
        next.focus();
      })
      .catch((err) => {
        if (!d.open) return;
        screen.replaceChildren(
          el("p", err.message || "Could not load this lesson."),
        );
        exit.focus();
      });
  }
  window.launchTeachLive = launch;
})();
