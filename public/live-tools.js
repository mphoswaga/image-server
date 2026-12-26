// Temporary presentation state belongs to this dialog, never the saved lesson.
(() => {
  const confidence = {
    question: "Choose the statement that fits you best.",
    support:
      "Demonstrate just the first step again. Ask a partner to show the next one.",
    core: "Ask partners to explain the example, then change one detail and try again.",
    extend: "Make your own example.",
    quiz: {
      question: "How ready are you to try this on your own?",
      choices: ["Show me again", "I can try with help", "I can explain it"],
      key: null,
      why: "Check a fresh example before moving on. Confidence is self-reported.",
    },
  };
  const symbols = {
    pen: "M4 16L16 4Q18 2 20 4T20 8L8 20L3 21ZM14 6L18 10",
    timer:
      "M10 2H14M12 2V5M19 5L17 7M12 9V13L15 15M20 13A8 8 0 1 1 4 13A8 8 0 0 1 20 13",
    check: "M4 20V14M10 20V10M16 20V15M10 5L13 8L20 2",
    guide: "M3 5Q8 3 12 6Q16 3 21 5V20Q16 18 12 21Q8 18 3 20ZM12 6V21",
  };
  const svg = (name) =>
    document.createElementNS("http://www.w3.org/2000/svg", name);
  function icon(name) {
    const drawing = svg("svg"),
      path = svg("path");
    drawing.setAttribute("viewBox", "0 0 24 24");
    drawing.setAttribute("aria-hidden", "true");
    path.setAttribute("d", symbols[name]);
    drawing.append(path);
    return drawing;
  }
  function mount({ bar, screen, signal, pilot, current, restart, jump }) {
    const { el, button, modal, classCheck } = window.lessonChecks;
    const tools = el("div", null, "tl-tools");
    tools.setAttribute("role", "group");
    tools.setAttribute("aria-label", "Classroom tools");
    bar.insertBefore(tools, bar.lastElementChild.previousElementSibling);
    const tray = el("div", null, "tl-tray");
    tray.hidden = true;
    bar.after(tray);
    function tool(id, label, action) {
      const b = button("", action),
        span = el("span", label);
      b.append(icon(id), span);
      b.title = label;
      b.setAttribute("aria-label", label);
      tools.append(b);
      return b;
    }
    let active = null;
    const pen = tool("pen", "Draw", () => toggle(pen));
    const timer = tool("timer", "Timer", () => toggle(timer));
    tool("check", "Ask class", () => check());
    const review = tool("guide", "Guide", () => guide());
    function toggle(which) {
      active = which === active ? null : which;
      for (const b of [pen, timer])
        b.setAttribute("aria-expanded", String(active === b));
      tray.hidden = !active;
      tray.replaceChildren(
        ...(active === pen
          ? inkControls
          : active === timer
            ? timerControls
            : []),
      );
      if (layer) layer.classList.toggle("is-drawing", active === pen);
      if (active) tray.scrollLeft = 0;
    }
    // A fixed deadline copes with a suspended browser tab and slow devices.
    let remaining = 60,
      deadline = 0,
      tick;
    const status = el("span", null, "tl-remaining");
    const announce = el("span", null, "tl-announce");
    announce.setAttribute("role", "status");
    bar.append(announce);
    const pause = button("Pause", () => {
      if (deadline) {
        update();
        stop();
      } else if (remaining) start(remaining);
      display();
    });
    function stop() {
      clearInterval(tick);
      deadline = 0;
    }
    function display() {
      const label =
        Math.floor(remaining / 60) +
        ":" +
        String(remaining % 60).padStart(2, "0");
      status.textContent = remaining ? label : "Time’s up";
      const show = deadline || remaining !== 60 || started;
      timer.lastElementChild.textContent = show ? status.textContent : "Timer";
      timer.setAttribute(
        "aria-label",
        show ? "Timer · " + status.textContent : "Timer",
      );
      timer.classList.toggle("is-running", !!show);
      timer.classList.toggle("is-due", remaining <= 10);
      pause.textContent = deadline ? "Pause" : "Resume";
      pause.disabled = !remaining || (!deadline && !started);
    }
    let started = false;
    function update() {
      remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      if (!remaining) {
        stop();
        started = false;
        announce.textContent = "Time’s up";
      }
      display();
    }
    function start(seconds) {
      stop();
      started = true;
      announce.textContent = "";
      deadline = Date.now() + seconds * 1000;
      update();
      tick = setInterval(() => {
        if (
          remaining !== Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
        )
          update();
      }, 250);
    }
    const done = () => toggle(null);
    const timerControls = [
      status,
      ...[30, 60, 120, 300].map((n) =>
        button(n < 60 ? "30 sec" : n / 60 + " min", () => start(n)),
      ),
      pause,
      button("Reset", () => {
        stop();
        remaining = 60;
        started = false;
        announce.textContent = "";
        display();
      }),
      button("Done", done),
    ];
    display();
    signal.addEventListener("abort", stop, { once: true });

    // Each reveal owns its own marks. The SVG travels with scrollable content.
    let layer,
      path,
      stroke,
      pointer,
      mode = "Pen",
      matrix;
    const pages = new Map();
    function finish() {
      pointer = null;
      path = null;
      stroke = null;
    }
    function refresh() {
      undo.disabled = clear.disabled = !layer?.childElementCount;
    }
    const undo = button("Undo", () => {
      finish();
      layer?.lastElementChild?.remove();
      refresh();
    });
    const clear = button("Clear", () => {
      finish();
      layer?.replaceChildren();
      refresh();
    });
    const modes = ["Pen", "Highlighter"].map((name) => {
      const b = button(name, () => {
        finish();
        mode = name;
        for (const item of modes)
          item.setAttribute("aria-pressed", String(item === b));
      });
      b.setAttribute("aria-pressed", String(name === mode));
      return b;
    });
    const inkControls = [...modes, undo, clear, button("Done", done)];
    function point(e) {
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix);
      return p.x.toFixed(2) + "," + p.y.toFixed(2);
    }
    function place() {
      finish();
      layer?.remove();
      const { deck, index, step } = current();
      const key = [deck, index, step].join("/");
      layer = pages.get(key);
      if (!layer) {
        layer = svg("svg");
        const diagram = screen.querySelector(".tl-diagram");
        layer.setAttribute(
          "viewBox",
          diagram?.getAttribute("viewBox") || "0 0 1000 1000",
        );
        if (!diagram) layer.setAttribute("preserveAspectRatio", "none");
        layer.setAttribute("aria-hidden", "true");
        layer.classList.add("tl-ink");
        layer.onpointerdown = (e) => {
          if (
            !e.isPrimary ||
            e.button !== 0 ||
            pointer != null ||
            e.currentTarget !== layer
          )
            return;
          e.preventDefault();
          pointer = e.pointerId;
          layer.setPointerCapture(pointer);
          matrix = layer.getScreenCTM().inverse();
          const p = point(e);
          stroke = p + " " + p;
          path = svg("polyline");
          path.setAttribute("points", stroke);
          path.setAttribute("vector-effect", "non-scaling-stroke");
          path.classList.toggle("marker", mode === "Highlighter");
          if (layer.childElementCount >= 80) layer.firstElementChild.remove();
          layer.append(path);
          pages.delete(key);
          pages.set(key, layer);
          if (pages.size > 60) pages.delete(pages.keys().next().value);
          refresh();
        };
        layer.onpointermove = (e) => {
          if (pointer !== e.pointerId || !path || stroke.length > 42000) return;
          stroke += " " + point(e);
          path.setAttribute("points", stroke);
        };
        layer.onlostpointercapture =
          layer.onpointercancel =
          layer.onpointerup =
            (e) => {
              if (e.pointerId === pointer) finish();
            };
      }
      screen.firstElementChild.append(layer);
      layer.classList.toggle("is-drawing", active === pen);
      refresh();
    }

    const rounds = [];
    let saved = 0;
    function check() {
      const { plan, deck, index, step } = current();
      const coach = plan?.coach?.quiz ? plan.coach : confidence;
      classCheck({ coach }, pilot, restart, (result) => {
        const prior = rounds.findLast(
          (r) =>
            r.deck === deck &&
            r.index === index &&
            r.question === coach.quiz.question,
        );
        const comparison =
          prior && prior.correct !== null && result.correct !== null
            ? "Previous round: " +
              prior.summary +
              ". Current round: " +
              result.summary +
              "."
            : "";
        rounds.push({
          deck,
          index,
          reveal: step,
          question: coach.quiz.question,
          choices: coach.quiz.choices,
          comparison,
          ...result,
        });
        review.lastElementChild.textContent = "Review · " + rounds.length;
        review.setAttribute("aria-label", "Review class checks");
        review.title = "Review class checks";
      });
    }
    function guide() {
      const d = modal(rounds.length ? "Class review" : "Teaching guide");
      if (rounds.length) {
        d.append(
          el(
            "p",
            "Anonymous totals for this presentation only. Repeat rounds may include the same pupils. Closing Teach live clears these results.",
          ),
        );
        const report = [
          "LessonScope · Class review",
          "Anonymous rounds, not individual marks.",
        ];
        for (const [n, r] of rounds.entries()) {
          const label =
            "Round " +
            (n + 1) +
            " · Deck " +
            (r.deck + 1) +
            " · Slide " +
            (r.index + 1);
          const stats = r.counts
            .map((c, j) => "ABC"[j] + " " + c)
            .join("   ·   ");
          const row = el("div", null, "tip");
          const go = button("Return to slide " + (r.index + 1), () => {
            d.close();
            jump(r);
          });
          row.append(
            el("small", label),
            el("h3", r.question),
            el("p", stats + "  —  " + r.summary),
            el("strong", r.label),
            el("p", r.step),
            go,
          );
          if (r.comparison) row.insertBefore(el("p", r.comparison), go);
          report.push(
            "",
            label,
            r.question,
            ...r.choices.map(
              (choice, j) =>
                "ABC"[j] + " · " + choice + " — " + r.counts[j] + " votes",
            ),
            r.summary,
            r.comparison,
            r.label,
            r.step,
          );
          d.append(row);
        }
        const download = button(
          "Save summary",
          () => {
            const url = URL.createObjectURL(
              new Blob([report.join("\n")], {
                type: "text/plain;charset=utf-8",
              }),
            );
            const a = el("a");
            a.href = url;
            a.download = "LessonScope-class-review.txt";
            d.append(a);
            a.click();
            a.remove();
            saved = rounds.length;
            setTimeout(() => URL.revokeObjectURL(url), 30000);
          },
          "go",
        );
        d.querySelector("header").after(download);
      }
      const tips = el("details");
      tips.open = !rounds.length;
      tips.append(el("summary", "How to teach this lesson"));
      for (const [name, detail] of [
        [
          "Reveal",
          "Tap the slide or press → for the next step. Press ← to go back.",
        ],
        [
          "Interact",
          "Open a matching model, or choose one from Interactive tools. Done returns to the same step.",
        ],
        [
          "Draw",
          "Mark this step with a pen or highlighter. Choose Done to advance by tapping again.",
        ],
        [
          "Timer",
          "Start a countdown for partner work. Done keeps the clock running.",
        ],
        [
          "Ask class",
          "Use a practice question when available or check confidence. Count hands" +
            (pilot ? " or open anonymous device voting" : "") +
            ". Review rounds before exiting.",
        ],
      ]) {
        const row = el("p");
        row.append(el("strong", name + "  "), detail);
        tips.append(row);
      }
      d.append(tips);
    }
    function confirmExit(close) {
      if (saved === rounds.length) return false;
      const dialog = modal("Finish teaching?");
      dialog.append(
        el(
          "p",
          "Your class checks will clear when you exit. Save a summary now if you want to keep the results.",
        ),
      );
      const actions = el("div", null, "row");
      actions.append(
        button(
          "Review and save",
          () => {
            dialog.close();
            guide();
          },
          "go",
        ),
        button("Exit without saving", () => {
          dialog.close();
          close();
        }),
      );
      dialog.append(actions);
      return true;
    }
    return {
      place,
      confirmExit,
      escape() {
        if (!active) return false;
        const b = active;
        done();
        b.focus();
        return true;
      },
    };
  }
  window.lessonLiveTools = { mount };
})();
