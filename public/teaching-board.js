(function () {
  "use strict";
  const make = (tag, cls, content) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (content != null) n.textContent = content;
    return n;
  };
  const button = (title, action, cls) => {
    const b = make("button", cls, title);
    b.type = "button";
    b.onclick = action;
    return b;
  };
  const svgEl = (name) =>
    document.createElementNS("http://www.w3.org/2000/svg", name);
  function openBoard(
    start,
    {
      online = false,
      standalone = false,
      overlay = false,
      mount = null,
      reduce = false,
      check = null,
    } = {},
  ) {
    const { models, clean, link } = window.teachingLab;
    const dialog = make("dialog", "ls-board");
    dialog.setAttribute("aria-label", "Interactive classroom");
    const top = make("div", "lb-top"),
      picker = make("select"),
      main = make("div", "lb-layout"),
      stage = make("div", "lb-stage"),
      svg = svgEl("svg"),
      drawing = svgEl("g"),
      ink = svgEl("g"),
      result = make("output", "lb-result");
    const side = make("div", "lb-side"),
      hint = make("p", "lb-hint"),
      fields = make("div", "lb-fields"),
      quick = make("div", "lb-quick"),
      ask = make("div", "lb-ask"),
      tools = make("div", "lb-tools"),
      store = make("div", "lb-storage"),
      status = make("div", "lb-notice");
    const mode = make("span", "lb-kicker");
    status.setAttribute("role", "status");
    picker.setAttribute("aria-label", "Interactive model");
    const subjects = new Map();
    for (const m of models.values()) {
      if (!subjects.has(m.topic)) {
        const group = make("optgroup");
        group.label = m.topic;
        picker.add(group);
        subjects.set(m.topic, group);
      }
      subjects.get(m.topic).append(new Option(m.name, m.id));
    }
    const motion =
      reduce ||
      !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let model,
      initial,
      v,
      shown = true,
      locked = false,
      pen = false,
      playing = false,
      timer,
      gesture,
      queued,
      frame,
      goal = null,
      busy = false;
    const controls = [];
    const stop = () => {
      clearTimeout(timer);
      playing = false;
      play.textContent = "Play";
      play.setAttribute("aria-pressed", "false");
      svg.pauseAnimations?.();
    };
    const play = button(
      "Play",
      () => {
        if (playing) {
          stop();
          return;
        }
        if (model.stop?.(v)) {
          v = v.slice();
          v[model.counter ?? v.length - 1] = 0;
          paint();
        }
        playing = true;
        play.textContent = "Pause";
        play.setAttribute("aria-pressed", "true");
        if (!motion) svg.unpauseAnimations?.();
        function tick() {
          if (!playing || !dialog.open) return;
          apply(model.advance(v), true);
          if (model.stop?.(v)) {
            stop();
            return;
          }
          timer = setTimeout(
            tick,
            Math.max(motion ? 1100 : 0, model.speed || 1050),
          );
        }
        timer = setTimeout(tick, model.speed || 900);
      },
      "lb-primary",
    );
    const step = button("Step", () => apply(model.advance(v)));
    const reveal = button("Hide answer", () => {
      shown = !shown;
      paint();
    });
    const pencil = button("Pen", () => {
      stop();
      pen = !pen;
      sync();
    });
    const clear = button("Clear ink", () => {
      ink.replaceChildren();
      sync();
    });
    const lock = button("Lock", () => {
      stop();
      cancelDrag();
      locked = !locked;
      sync();
    });
    const reset = button("Reset", () => {
      cancelDrag();
      goal = null;
      ink.replaceChildren();
      pen = false;
      shown = true;
      status.replaceChildren();
      apply(initial);
      setQuestion();
    });
    const random = button("New example", () => {
      goal = null;
      ink.replaceChildren();
      setQuestion();
      let next;
      for (let i = 0; i < 16; i++) {
        next = clean(
          model,
          model.fields.map(
            (f) => f.min + Math.floor(Math.random() * (f.max - f.min + 1)),
          ),
        );
        if (model.stop) next[model.counter ?? next.length - 1] = 0;
        if (next.some((x, i) => x !== v[i])) break;
      }
      apply(next);
    });
    const challenge = button("Challenge", () => {
      stop();
      pen = false;
      if (goal) {
        goal = null;
        shown = true;
        setQuestion();
        paint();
        return;
      }
      const next = model.challenge?.(v);
      if (!next) return;
      goal = next;
      if (goal.test(v)) {
        // Start a challenge unsolved, including after an earlier correct try.
        for (const f of model.fields.keys()) {
          const field = model.fields[f];
          const alt = v.slice();
          alt[f] = v[f] === field.min ? field.max : field.min;
          const candidate = clean(model, alt);
          if (!goal.test(candidate)) {
            v = candidate;
            break;
          }
        }
      }
      shown = false;
      setQuestion();
      paint();
    });
    const review = button("Class check", () => {
      stop();
      dialog.close();
      check?.();
    });
    const test = button(
      "Check",
      () => {
        if (!goal) return;
        const ok = goal.test(v);
        feedback.textContent = ok
          ? "Correct. Explain how you knew."
          : goal.hint;
        if (ok) {
          shown = true;
          paint();
        }
      },
      "lb-primary",
    );
    const feedback = make("div", "lb-notice");
    feedback.setAttribute("role", "status");
    const share = button("Copy link", async () => {
      const url = link(model.id, v);
      try {
        await navigator.clipboard.writeText(url);
        status.textContent =
          "Link copied. It opens these values in a new classroom board.";
      } catch {
        const field = make("input");
        field.readOnly = true;
        field.value = url;
        field.setAttribute("aria-label", "Model link");
        status.replaceChildren(field);
        field.select();
      }
    });
    const download = button("Download workbook", () => exportBoard(false)),
      google = button("Save to Google Sheets", () => exportBoard(true));
    async function exportBoard(toGoogle) {
      if (busy) return;
      stop();
      busy = true;
      download.disabled = google.disabled = true;
      status.textContent = toGoogle
        ? "Creating a new spreadsheet…"
        : "Building workbook…";
      const id = model.id,
        savedName = model.name;
      try {
        if (!toGoogle && !online && window.downloadTeachingWorkbook) {
          const file = window.downloadTeachingWorkbook(model, v);
          const a = make("a");
          a.href = URL.createObjectURL(file);
          a.download = "LessonScope-" + id + ".xlsx";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 60000);
          status.textContent =
            "Workbook ready. Open in Excel or import into Google Sheets.";
          return;
        }
        const response = await fetch(
          "/api/teaching-class/" + (toGoogle ? "sheets" : "workbook"),
          {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id, values: v }),
          },
        );
        if (!response.ok) {
          if (response.status === 409 && toGoogle) {
            const a = make("a", null, "Connect Google Drive");
            a.href = "/integrations/google-drive/connect";
            a.rel = "noopener";
            a.target = "_blank";
            status.replaceChildren("Connect, then retry here. ", a);
            return;
          }
          if (response.status === 401 || response.status === 404) {
            status.textContent =
              "Sign in with the LessonScope pilot account to export.";
            return;
          }
          throw Error();
        }
        const a = make("a");
        a.rel = "noopener noreferrer";
        if (toGoogle) {
          const data = await response.json();
          if (!/^[a-zA-Z0-9_-]+$/.test(data.id || "")) throw Error();
          a.href =
            "https://docs.google.com/spreadsheets/d/" + data.id + "/edit";
          a.target = "_blank";
          a.textContent = "Open Google Sheet ↗";
          status.replaceChildren(savedName + " saved. ", a);
        } else {
          if (!response.headers.get("content-type")?.includes("spreadsheetml"))
            throw Error();
          a.href = URL.createObjectURL(await response.blob());
          a.download = "LessonScope-" + id + ".xlsx";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 60000);
          status.textContent =
            "Workbook ready. You can also import it into Google Sheets.";
        }
      } catch {
        status.textContent = toGoogle
          ? "Could not confirm the save. Check Drive before retrying or download the workbook."
          : "Could not download the workbook. Try again.";
      } finally {
        busy = false;
        download.disabled = google.disabled = false;
      }
    }
    function setQuestion() {
      ask.replaceChildren(
        make("b", null, goal ? "Your challenge" : "Ask the class"),
        goal?.prompt || model.ask,
      );
      feedback.textContent = "";
    }
    function sync() {
      picker.disabled = locked;
      lock.textContent = locked ? "Unlock" : "Lock";
      reveal.textContent = shown ? "Hide answer" : "Reveal";
      challenge.hidden = !model.challenge;
      challenge.textContent = goal ? "End challenge" : "Challenge";
      test.hidden = !goal;
      challenge.setAttribute("aria-pressed", String(!!goal));
      pencil.setAttribute("aria-pressed", String(pen));
      lock.setAttribute("aria-pressed", String(locked));
      svg.classList.toggle("pen", pen);
      clear.hidden = !pen && !ink.firstChild;
      fields.hidden =
        !shown &&
        (goal?.hide === true ||
          [
            "clock",
            "plant",
            "cell",
            "body",
            "river",
            "water",
            "binary",
            "percent",
          ].includes(model.id));
      review.hidden = !check || model.id !== start?.id;
      store.hidden = !!goal && !shown;
      quick.hidden = !model.quick;
      for (const el of [
        play,
        step,
        reset,
        random,
        challenge,
        ...fields.querySelectorAll("button,input,select"),
        ...quick.children,
      ])
        el.disabled = locked;
      if (goal) {
        random.disabled = true;
        play.disabled = step.disabled =
          locked ||
          !["loop", "algorithm", "network", "columns"].includes(model.id);
      }
      for (const [i, input] of controls.entries()) {
        const hiddenOption = model.id === "cell" && i === 1;
        if (hiddenOption)
          Array.from(input.options).forEach(
            (opt, j) => (opt.disabled = !v[0] && j >= 3),
          );
        if (model.id === "transform" && i > 0)
          input.parentElement.parentElement.hidden = v[0] !== [0, 0, 2][i];
        input.value = String(v[i]);
        if (input.tagName === "INPUT") {
          if (model.id === "clock") continue;
          if (model.id === "loop" && i === 3) input.max = v[2];
          if (model.id === "fractions" && i > 0) input.max = v[0];
          if (model.id === "ruler" && i === 0) input.max = v[1] - 1;
          if (model.id === "ruler" && i === 1) input.min = v[0] + 1;
          if (model.id === "network" && i === 0) input.max = v[1] ? 10 : 5;
          input.previousElementSibling.disabled =
            locked || v[i] <= Number(input.min);
          input.nextElementSibling.disabled =
            locked || v[i] >= Number(input.max);
        }
      }
    }
    function paint() {
      // Model markup is assembled solely from fixed strings and bounded integers.
      drawing.innerHTML = model.draw(v, shown);
      if (motion)
        drawing
          .querySelectorAll("animate,animateTransform")
          .forEach((node) => node.remove());
      if (
        motion ||
        (!playing && !drawing.querySelector("animate,animateTransform"))
      )
        svg.pauseAnimations?.();
      else svg.unpauseAnimations?.();
      const answer = String(model.answer(v));
      result.textContent = shown ? answer : "Answer hidden";
      svg.setAttribute(
        "aria-label",
        model.name + (shown ? ". " + answer : "") + ". " + model.hint,
      );
      sync();
    }
    function apply(next, auto = false) {
      if (locked) return;
      if (!auto) stop();
      if (goal) {
        feedback.textContent = "";
        shown = false;
      }
      v = clean(model, next);
      paint();
    }
    function change(i, n) {
      if (!Number.isInteger(n)) {
        sync();
        return;
      }
      const f = model.fields[i];
      const next = v.slice();
      next[i] = Math.max(f.min, Math.min(f.max, n));

      if (
        ["loop", "columns", "algorithm"].includes(model.id) &&
        i < next.length - 1
      )
        next[next.length - 1] = 0;
      if (model.id === "fractions" && i === 2)
        next[1] = Math.min(next[1], next[0] - next[2]);
      if (model.id === "fractions" && i === 2) next[1] = Math.max(next[1], 0);
      apply(next);
    }
    function choose(id, raw, exact = false) {
      stop();
      cancelDrag();
      model = models.get(id) || models.get("clock");
      initial = clean(model, raw);
      v = initial.slice();
      goal = null;
      locked = pen = false;
      shown = true;
      picker.value = model.id;
      ink.replaceChildren();
      status.replaceChildren();
      fields.replaceChildren();
      quick.replaceChildren();
      controls.length = 0;
      mode.textContent = exact ? "From this example" : "Practice example";
      hint.textContent = model.hint;
      model.fields.forEach((f, i) => {
        const row = make("div", "lb-field"),
          wrap = make("div", "lb-row"),
          input = make(f.options ? "select" : "input");
        row.append(make("span", null, f.name));
        input.setAttribute("aria-label", f.name);
        if (f.options) {
          f.options.forEach((caption, j) =>
            input.add(new Option(caption, String(f.min + j))),
          );
          row.append(input);
        } else {
          input.type = "number";
          input.min = f.min;
          input.max = f.max;
          input.step = "1";
          input.inputMode = f.min < 0 ? "text" : "numeric";
          const nudge = (delta) =>
            model.id === "clock"
              ? apply(window.teachingLab.shift(v, delta * (i === 0 ? 60 : 1)))
              : change(i, v[i] + delta);
          const minus = button("−", () => nudge(-1)),
            plus = button("+", () => nudge(1));
          minus.setAttribute("aria-label", "Decrease " + f.name);
          plus.setAttribute("aria-label", "Increase " + f.name);
          wrap.append(minus, input, plus);
          row.append(wrap);
          input.onkeydown = (e) => {
            if (e.key === "Enter") input.blur();
          };
          input.onfocus = () => {
            stop();
            input.select();
          };
        }
        input.onchange = () =>
          change(i, input.value === "" ? NaN : Number(input.value));
        controls.push(input);
        fields.append(row);
      });
      for (const [name, fn] of model.quick || [])
        quick.append(button(name, () => apply(fn(v))));
      setQuestion();
      paint();
    }
    function point(e) {
      const m = svg.getScreenCTM?.();
      if (m) {
        const p = svg.createSVGPoint();
        p.x = e.clientX;
        p.y = e.clientY;
        return p.matrixTransform(m.inverse());
      }
      const r = svg.getBoundingClientRect(),
        scale = Math.min(r.width / 800, r.height / 470) || 1;
      return {
        x: (e.clientX - r.left - r.width / 2) / scale + 400,
        y: (e.clientY - r.top - r.height / 2) / scale + 235,
      };
    }
    function cancelDrag() {
      if (frame) window.cancelAnimationFrame(frame);
      if (gesture && svg.hasPointerCapture?.(gesture.id))
        svg.releasePointerCapture(gesture.id);
      gesture = queued = frame = null;
    }
    function update(p) {
      if (!gesture) return;
      if (gesture.stroke) {
        const s = gesture.stroke;
        s.setAttribute(
          "d",
          s.getAttribute("d") + " L" + p.x.toFixed(1) + " " + p.y.toFixed(1),
        );
        return;
      }
      if (model.move && !locked) {
        const next = clean(
          model,
          model.move(v, gesture.key, p.x, p.y, gesture),
        );
        if (next.some((value, i) => value !== v[i])) apply(next);
      }
    }
    svg.addEventListener("pointerdown", (e) => {
      if (gesture || e.button > 0) return;
      const key = e.target.closest("[data-move]")?.dataset.move;
      if (!pen && (key == null || locked || !model.move)) return;
      e.preventDefault();
      stop();
      const p = point(e);
      gesture = { x: p.x, y: p.y, id: e.pointerId, key, v: v.slice() };
      if (pen) {
        const s = svgEl("path");
        s.setAttribute("d", "M" + p.x + " " + p.y + " l.2 .2");
        s.setAttribute("stroke", "#A51F55");
        s.setAttribute("fill", "none");
        s.setAttribute("stroke-width", 5);
        s.setAttribute("stroke-linecap", "round");
        s.setAttribute("stroke-linejoin", "round");
        ink.append(s);
        gesture.stroke = s;
        sync();
      } else if (model.tap || model.tapKeys?.includes(key)) {
        update(p);
        gesture = null;
        return;
      } else if (
        !["clock", "magnet", "algorithm", "sentence"].includes(model.id)
      )
        update(p);
      svg.setPointerCapture?.(e.pointerId);
    });
    svg.addEventListener("pointermove", (e) => {
      if (!gesture || e.pointerId !== gesture.id) return;
      queued = point(e);
      if (!frame)
        frame = window.requestAnimationFrame(() => {
          frame = null;
          if (queued) update(queued);
          queued = null;
        });
    });
    svg.addEventListener("pointerup", (e) => {
      if (!gesture || e.pointerId !== gesture.id) return;
      const p = point(e);
      if (Math.hypot(p.x - gesture.x, p.y - gesture.y) > 1 || queued) update(p);
      cancelDrag();
    });
    for (const name of ["lostpointercapture", "pointercancel"])
      svg.addEventListener(name, (e) => {
        if (e.pointerId === gesture?.id) cancelDrag();
      });
    picker.onchange = () => choose(picker.value);
    const close = button(standalone ? "Close" : "Back to slide", () =>
      dialog.close(),
    );
    top.append(make("span", "lb-mark", "LessonScope"), picker);
    if (overlay) {
      dialog.classList.add("lb-floating");
      const sideButton = button("Move left", () => {
        const left = dialog.classList.toggle("lb-left");
        sideButton.textContent = left ? "Move right" : "Move left";
      });
      const compactButton = button("Compact", () => {
        const compact = dialog.classList.toggle("lb-compact");
        compactButton.textContent = compact ? "Controls" : "Compact";
        compactButton.setAttribute("aria-pressed", String(compact));
      });
      // Challenges need the question and feedback panel.
      challenge.addEventListener("click", () => {
        if (dialog.classList.contains("lb-compact")) compactButton.click();
      });
      const sizeButton = button("Expand", () => {
        const floating = dialog.classList.toggle("lb-floating");
        sizeButton.textContent = floating ? "Expand" : "Restore";
        sideButton.hidden = compactButton.hidden = !floating;
        sizeButton.setAttribute("aria-pressed", String(!floating));
      });
      top.append(sideButton, compactButton, sizeButton);
      dialog.addEventListener("keydown", (event) => {
        if (
          event.key === "Escape" &&
          !event.isComposing &&
          event.target.tagName !== "SELECT"
        ) {
          event.preventDefault();
          dialog.close();
        }
      });
    }
    top.append(close);
    svg.setAttribute("role", "img");
    svg.setAttribute("viewBox", "0 0 800 470");
    ink.setAttribute("pointer-events", "none");
    svg.append(drawing, ink);
    stage.append(svg, result);
    const exports = make("div", "lb-row");
    exports.append(google, download);
    exports.hidden = !online && !window.downloadTeachingWorkbook;
    google.hidden = !online;
    share.hidden = !online && !standalone && !window.downloadTeachingWorkbook;
    if (standalone && online) {
      // Keep shared boards usable without a login. Only the pilot sees Drive controls.
      exports.hidden = true;
      fetch("/api/me", { credentials: "same-origin", cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.smartMathsPilot === true) exports.hidden = false;
        })
        .catch(() => {});
    }
    store.append(share, exports, status);
    side.append(mode, hint, fields, quick, ask, feedback, store);
    main.append(stage, side);
    tools.append(
      play,
      step,
      reveal,
      challenge,
      test,
      review,
      pencil,
      clear,
      lock,
      reset,
      random,
    );
    step.dataset.boardStep = "";
    dialog.append(top, main, tools);
    dialog.onkeydown = (e) => {
      e.stopPropagation();
      if (
        e.target.matches("input,select") ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey
      )
        return;
      if (e.key === "ArrowRight" && !step.disabled) {
        e.preventDefault();
        step.click();
      }
    };
    const visibility = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", visibility);
    dialog.addEventListener(
      "close",
      () => {
        stop();
        cancelDrag();
        document.removeEventListener("visibilitychange", visibility);
        dialog.remove();
      },
      { once: true },
    );
    (mount || document.body).append(dialog);
    try {
      dialog.showModal();
      choose(start?.id, start?.v, start?.exact);
      if (overlay) close.focus({ preventScroll: true });
    } catch (error) {
      document.removeEventListener("visibilitychange", visibility);
      dialog.remove();
      throw error;
    }
    return dialog;
  }
  window.openTeachingBoard = openBoard;
  const launch =
    location.hostname !== "docs.google.com" &&
    document.getElementById("lab-launch");
  if (launch) {
    const open = () => {
      if (document.querySelector("dialog.ls-board[open]")) return;
      const [id, raw] = location.hash.slice(1, 110).split("/");
      const v = raw?.split(",").map(Number);
      openBoard(
        { id, v },
        {
          standalone: true,
          online:
            location.protocol === "https:" || location.hostname === "localhost",
        },
      );
    };
    launch.onclick = open;
    open();
  }
})();
