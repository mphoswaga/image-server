(() => {
  const url = "/api/teaching-class/";
  async function api(action, body) {
    const r = await fetch(url + action, {
      cache: "no-store",
      signal: AbortSignal.timeout(6500),
      ...(body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    });
    if (!r.ok) throw Error(String(r.status));
    return r.json();
  }
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function button(label, fn, cls) {
    const b = el("button", label, cls);
    b.type = "button";
    b.onclick = fn;
    return b;
  }
  function modal(title) {
    const d = el("dialog", null, "ls-check");
    d.setAttribute("aria-label", title);
    const bar = el("header");
    bar.append(
      el("strong", title),
      button("Close", () => d.close()),
    );
    d.append(bar);
    document.body.append(d);
    d.addEventListener("close", () => d.remove());
    d.onkeydown = (e) => e.stopPropagation();
    d.showModal();
    return d;
  }
  const styles = el(
    "style",
    `
.ls-check{color:#123c3c;background:#fffdf6;border:1px solid #d6e0da;border-radius:18px;width:min(880px,96vw);max-height:94dvh;padding:clamp(14px,3vw,32px);font:17px/1.45 system-ui;box-sizing:border-box}
.ls-check::backdrop{background:#102921}
.ls-check header,.ls-check .row{position:static;background:none;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin:0 0 14px;padding:0;border:none}
.ls-check h2{font:700 clamp(25px,3.4vw,42px)/1.17 Georgia;color:#143749;margin:20px 0}
.ls-check button,.ls-check input,.ls-check select{border-radius:9px;border:1px solid #9fb8ae;background:#fff;color:#15524b;padding:10px 14px;font:600 16px system-ui;max-width:100%;min-height:44px;width:auto;cursor:pointer}
.ls-check button:focus-visible,.ls-check input:focus-visible{outline:3px solid #d89122}
.ls-check .go{background:#116451;color:white}
.ls-check .option{display:flex;align-items:center;gap:14px;padding:12px 16px;background:#edf3ef;margin:9px 0;font:600 clamp(19px,2.2vw,27px) system-ui;border-radius:10px}
.ls-check .option span{flex:1;min-width:0;overflow-wrap:anywhere}
@media(max-width:550px){.ls-check .option{font-size:17px;padding:10px;gap:8px}.ls-check .option b:last-child{font-size:14px}}
.ls-check .option input{width:5em}
.ls-check .tip{border-left:4px solid #cc8832;padding:12px 18px;background:#fff1d2;margin:14px 0}
.ls-check .code{font:700 clamp(24px,3vw,38px) monospace;color:#125d55}
.ls-check button:disabled{opacity:.5;cursor:default}
.ls-check svg{width:100%;max-height:58vh;display:block}
.ls-check small{font:14px/1.4 system-ui}
.ls-check .row{margin-top:14px}
.ls-check [hidden]{display:none!important}
.ls-rehearsal .ls-guide{font:16px/1.45 system-ui;padding:10px 14px;background:#edf5ed;border-radius:10px;margin:10px 0}
.ls-rehearsal .ls-guide summary{cursor:pointer;font-weight:700}
.ls-rehearsal .ls-guide p{margin:8px 0}
.ls-rehearsal.is-class svg{min-height:0;flex:1 1 auto}
`,
  );
  document.head.append(styles);
  function advice(g, counts) {
    const total = counts.reduce((s, v) => s + v, 0);
    if (!total) return null;
    if (g.quiz.key === null) {
      const support = counts[0] > 0;
      return {
        label: "Check independently",
        step: (support ? g.support : g.core) + " " + g.quiz.why,
      };
    }
    const right = counts[g.quiz.key],
      per = right / total;
    if (total < 3)
      return {
        label: "Collect more evidence",
        step: "Ask another learner to demonstrate the reasoning. " + g.core,
      };
    if (per < 0.6) return { label: "Model again", step: g.support };
    if (per < 0.8) return { label: "Practise together", step: g.core };
    return { label: "Try a new example", step: g.extend };
  }
  function classCheck(plan, online, replay, remember) {
    const g = plan.coach,
      q = g.quiz,
      d = modal(q.key === null ? "Confidence check" : "Quick check");
    const lead = el("h2", q.question),
      answers = el("div"),
      actions = el("div", null, "row"),
      info = el("p"),
      status = el("p");
    status.setAttribute("role", "status");
    let code = "",
      timer,
      run = 0;
    const stop = () => {
      run++;
      clearTimeout(timer);
      if (code) api("close", { code }).catch(() => {});
      code = "";
    };
    d.addEventListener("close", stop);
    d.append(lead, answers, info, status, actions);
    function display(counts, manual) {
      answers.replaceChildren();
      return q.choices.map((v, i) => {
        const row = el("div", null, "option"),
          letter = "ABC"[i];
        row.append(el("b", letter), el("span", v));
        answers.append(row);
        if (manual) {
          const input = el("input");
          input.type = "number";
          input.inputMode = "numeric";
          input.min = "0";
          input.max = "100";
          input.placeholder = "0";
          input.setAttribute("aria-label", "Votes for " + letter);
          row.append(input);
          return input;
        }
        if (counts) {
          const total = counts.reduce((sum, count) => sum + count, 0);
          const percent = Math.round((100 * counts[i]) / total);
          row.style.background =
            "linear-gradient(to right,#c9e7db " +
            percent +
            "%,#edf3ef " +
            percent +
            "%)";
          row.append(el("b", counts[i] + " · " + percent + "%"));
        }
      });
    }
    function result(counts) {
      const next = advice(g, counts);
      if (!next) {
        status.textContent =
          "No responses yet. Collect votes before reviewing.";
        return;
      }
      display(counts);
      info.replaceChildren();
      status.replaceChildren();
      const total = counts.reduce((s, n) => s + n, 0);
      const summary =
        q.key === null
          ? total + " confidence responses"
          : counts[q.key] + " of " + total + " correct";
      info.textContent = summary;
      const show = button("Explain answer", () => {
        info.append(el("p", "ABC"[q.key] + " · " + q.why, "tip"));
        show.remove();
      });
      const suggestion = button("Show next activity", () => {
        status.append(el("p", next.step, "tip"));
        suggestion.remove();
      });
      actions.replaceChildren(
        ...(q.key === null ? [] : [show]),
        suggestion,
        button("Replay model", () => {
          d.close();
          replay();
        }),
        button("Check again", () => {
          d.close();
          classCheck(plan, online, replay, remember);
        }),
      );
      remember({
        counts: counts.slice(),
        summary,
        total,
        correct: q.key === null ? null : counts[q.key],
        ...next,
      });
    }
    function manual() {
      const fields = display(null, true);
      info.textContent =
        "Ask for a show of hands. Enter a count for each answer. Empty boxes count as zero.";
      actions.replaceChildren(
        button(
          "Review responses",
          () => {
            if (fields.some((i) => !i.validity.valid)) {
              status.textContent = "Use whole numbers from 0 to 100.";
              return;
            }
            result(fields.map((i) => Number(i.value)));
          },
          "go",
        ),
      );
    }
    async function live() {
      actions.replaceChildren();
      status.textContent = "Opening a five-minute check…";
      let room;
      try {
        room = await api("open", {});
      } catch {
        if (d.open) {
          status.textContent = "Live check unavailable. Count hands instead.";
          manual();
        }
        return;
      }
      if (!d.open) {
        api("close", room).catch(() => {});
        return;
      }
      code = room.code;
      info.replaceChildren(
        el("strong", location.host + "/check-in.html"),
        el("div", code.slice(0, 4) + " " + code.slice(4), "code"),
        el("small", "One vote per tab. No names. Closes after five minutes."),
      );
      let last = [0, 0, 0];
      async function poll() {
        const n = run;
        try {
          const r = await api("count", { code });
          if (n !== run) return;
          last = r.counts;
          status.textContent =
            last.reduce((s, c) => s + c, 0) + " responses received";
        } catch (e) {
          if (n !== run) return;
          status.textContent =
            "Connection interrupted. Last count may be incomplete.";
          if (e.message === "404") {
            status.textContent =
              "Check closed or expired. Review the last count or tally by hand.";
            return;
          }
        }
        timer = setTimeout(poll, 2500);
      }
      poll();
      actions.append(
        button(
          "End and review",
          async () => {
            clearTimeout(timer);
            run++;
            actions.replaceChildren();
            try {
              last = (await api("close", { code })).counts;
              code = "";
              if (!d.open) return;
              if (last.some(Boolean)) result(last);
              else {
                status.textContent = "No votes received.";
                manual();
              }
            } catch {
              status.textContent =
                "Final count unavailable. You can use the last received tally.";
              if (last.some(Boolean))
                actions.append(button("Use last tally", () => result(last)));
              actions.append(
                button("Count hands", () => {
                  stop();
                  manual();
                }),
              );
            }
          },
          "go",
        ),
        button("Switch to hands", () => {
          stop();
          manual();
        }),
      );
    }
    display();
    info.textContent =
      q.key === null
        ? g.question
        : "Choose A, B or C. Be ready to explain your choice.";
    actions.append(button("Count hands", manual, "go"));
    if (online) actions.append(button("Open device voting", live));
    if (q.key !== null)
      actions.append(
        button("Show hint", () => {
          info.textContent = g.support;
        }),
      );
    return d;
  }
  function simulate(kind) {
    const d = modal("Try a new example"),
      form = el("form", null, "row"),
      svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"),
      status = el("p"),
      bar = el("div", null, "row");
    svg.setAttribute("viewBox", "0 0 1000 562.5");
    svg.setAttribute("role", "img");
    const prompt = {
      Clock: "Time, e.g. 5:20",
      Coordinates: "Point, e.g. (2, 8)",
      "Place value": "Whole number, 10 to 99999",
    }[kind];
    const label = el("label", prompt + " "),
      input = el("input");
    input.maxLength = 12;
    label.append(input);
    const go = button("Build example", null, "go");
    go.type = "submit";
    form.append(label, go);
    d.append(form, status, svg, bar);
    svg.hidden = true;
    input.focus();
    form.onsubmit = async (e) => {
      e.preventDefault();
      go.disabled = true;
      bar.replaceChildren();
      svg.replaceChildren();
      status.textContent = "Preparing…";
      try {
        const { frames } = await api("explore", {
          kind,
          value: input.value.trim(),
        });
        let step = 0;
        const prev = button("Back", () => draw(step - 1)),
          next = button("Reveal next", () => draw(step + 1), "go");
        function draw(n) {
          step = n;
          window.drawTeachingFrame(svg, frames, step);
          svg.hidden = false;
          prev.disabled = !step;
          next.disabled = step === frames.length - 1;
          status.textContent = "Step " + step + " of " + (frames.length - 1);
        }
        bar.append(prev, next);
        draw(0);
      } catch {
        status.textContent =
          "Check the format and connection. Use a 12-hour clock, coordinates from 0 to 10 or a whole number with 2–5 digits.";
      } finally {
        go.disabled = false;
      }
    };
  }
  function mount(dialog, plan, online, replay, stopMusic) {
    const nav = dialog.querySelector("[data-next]").parentElement,
      guide = el("details", null, "ls-guide"),
      saved = new Map();
    guide.setAttribute("data-private", "");
    dialog.querySelector("[data-prompt]").after(guide);
    const custom = new Map();
    const start = button("Class check", () => {
      stopMusic();
      const p = plan(),
        coach = custom.get(p.index) || p.coach;
      classCheck({ ...p, coach }, online, replay, (v) => {
        const last = saved.get(p.index);
        if (last && last.correct !== null && v.correct !== null) {
          const diff = Math.round(
            100 * (v.correct / v.total - last.correct / last.total),
          );
          v.comparison =
            "Previous round " +
            last.summary +
            ". This round " +
            v.summary +
            " (" +
            (diff > 0 ? "+" : "") +
            diff +
            " percentage points). Responses may come from different pupils.";
        }
        saved.set(p.index, v);
        refresh();
      });
    });
    function edit() {
      const p = plan(),
        d = modal("Prepare a class question"),
        form = el("form");
      const { quiz } = custom.get(p.index) || p.coach;
      const fields = [];
      const values =
        quiz.key === null
          ? [p.coach.question, "", "", "", "", ""]
          : [quiz.question, ...quiz.choices, quiz.why, quiz.hint];
      form.append(
        el(
          "p",
          "Only for this preview. No answers or student names are saved to the lesson.",
        ),
      );
      ["Question", "A", "B", "C", "Explanation", "Hint"].forEach((label, i) => {
        const field = el("input"),
          row = el("label", label);
        field.type = "text";
        field.required = true;
        field.maxLength = i === 0 ? 240 : 160;
        field.value = values[i];
        field.style.cssText = "display:block;width:100%;margin:3px 0 10px";
        row.append(field);
        fields.push(field);
        form.append(row);
      });
      const answer = el("select");
      answer.add(new Option("Choose correct option", ""));
      answer.required = true;
      for (let i = 0; i < 3; i++) answer.add(new Option("ABC"[i], String(i)));
      answer.value = quiz.key === null ? "" : String(quiz.key);
      answer.setAttribute("aria-label", "Correct option");
      const save = button("Use this question", null, "go");
      save.type = "submit";
      const bar = el("div", null, "row"),
        error = el("p");
      error.setAttribute("role", "alert");
      bar.append(
        answer,
        save,
        button("Restore original", () => {
          custom.delete(p.index);
          saved.delete(p.index);
          refresh();
          d.close();
        }),
      );
      form.append(error, bar);
      form.onsubmit = (e) => {
        e.preventDefault();
        const [question, a, b, c, why, hint] = fields.map((n) =>
          n.value.trim(),
        );
        if (
          fields.some((n) => !n.value.trim()) ||
          new Set([a, b, c].map((x) => x.toLowerCase())).size !== 3 ||
          !answer.value
        ) {
          error.textContent =
            "Enter three different choices and select the correct answer.";
          return;
        }
        custom.set(p.index, {
          ...p.coach,
          quiz: {
            question,
            choices: [a, b, c],
            key: Number(answer.value),
            why,
            hint,
          },
          support: hint,
          watch:
            "Ask learners to explain how they ruled out the other options.",
        });
        saved.delete(p.index);
        refresh();
        d.close();
      };
      d.append(form);
      fields[0].focus();
    }
    const vary = button("Change values", () => {
      stopMusic();
      simulate(plan().kind);
    });
    const live = button("Explore live", null, "go");
    live.dataset.launchModel = "";
    nav.append(live, start, vary);
    function refresh() {
      const p = plan(),
        g = custom.get(p.index) || p.coach;
      guide.hidden = start.hidden = !g;
      live.hidden = !window.teachingLab || !window.openTeachingBoard;
      if (!live.hidden) {
        const match = window.teachingLab.modelFor(p);
        live.textContent = match ? "Explore live" : "Interactive tools";
        live.onclick = () => {
          stopMusic();
          window.openTeachingBoard(match, {
            overlay: true,
            online,
            check:
              match && g
                ? () => {
                    replay();
                    start.click();
                  }
                : null,
            reduce: dialog.querySelector("[data-reduce]")?.checked,
          });
        };
      }
      vary.hidden =
        !live.hidden ||
        !online ||
        !["Clock", "Coordinates", "Place value"].includes(p.kind);
      if (!g) return;
      const prior = saved.get(p.index);
      guide.replaceChildren(
        el(
          "summary",
          prior
            ? "Teacher guide · " + prior.summary
            : "Teacher guide and differentiated practice",
        ),
      );
      for (const [label, value] of [
        ["Class comparison", prior?.comparison],
        ["Next move", prior ? prior.label + ". " + prior.step : null],
        ["Model", g.model],
        ["Watch for", g.watch],
        ["Support", g.support],
        ["Core", g.core],
        ["Stretch", g.extend],
        ["Exit question", g.question],
      ]) {
        if (!value) continue;
        const line = el("p");
        line.append(el("b", label + "  "), value);
        guide.append(line);
      }
      const tools = el("div", null, "smart-row");
      tools.append(
        button(
          g.quiz.key === null ? "Write a question" : "Review or edit question",
          edit,
        ),
      );
      if (prior) {
        const copy = button("Copy next lesson focus", async () => {
          const task = p.source?.title || p.task || "the calculation";
          const note =
            "Revisit " +
            task +
            ". " +
            prior.step +
            " Use a different example and check independently.";
          try {
            await navigator.clipboard.writeText(note);
            copy.textContent = "Copied";
          } catch {
            const t = el("textarea");
            t.value = note;
            t.readOnly = true;
            guide.append(t);
            t.select();
          }
        });
        tools.append(copy);
      }
      guide.append(tools);
    }
    return refresh;
  }
  window.lessonChecks = { classCheck, mount, advice, api, modal, button, el };
})();
window.lessonChecks.history = async function ({
  focus,
  subject,
  grade,
  notify,
}) {
  const { modal, el, button, api } = window.lessonChecks;
  const d = modal("Plan from class evidence"),
    picker = el("select"),
    body = el("div"),
    message = el("p", "Loading marked assessments…");
  message.setAttribute("role", "status");
  picker.setAttribute("aria-label", "Class assessment");
  picker.hidden = true;
  d.append(
    el("h2", "What needs another lesson?"),
    el(
      "p",
      "Choose one marked assessment. These are original task marks for current class members, before overall adjustments. Only objectives with three or more marked learners appear.",
    ),
    picker,
    message,
    body,
  );
  try {
    const rows = await api("history");
    if (!rows.length) {
      message.textContent =
        "No marked assessments with a current class were found.";
      return;
    }
    picker.add(new Option("Choose an assessment", ""));
    rows.forEach((r, i) =>
      picker.add(
        new Option(
          [r.group, r.subject, r.title, r.date].filter(Boolean).join(" · "),
          i,
        ),
      ),
    );
    picker.hidden = false;
    message.textContent =
      "TeacherScope counts show which tasks were acknowledged by TeacherScope. Each mark is counted once per linked objective.";
    let generation = 0;
    picker.onchange = async () => {
      const current = ++generation;
      body.replaceChildren();
      if (!picker.value) return;
      const r = rows[Number(picker.value)];
      body.textContent = "Checking evidence…";
      try {
        const list = await api("history/" + encodeURIComponent(r.id));
        if (current !== generation || !d.open) return;
        body.replaceChildren();
        if (!list.length)
          body.textContent =
            "No eligible objective evidence. Missing marks and absences are excluded.";
        for (const x of list) {
          const section = el("section"),
            line = el("p"),
            prompt = el("textarea");
          prompt.rows = 3;
          prompt.style.width = "100%";
          prompt.setAttribute("aria-label", "Proposed teaching focus");
          prompt.value =
            "Revisit this objective with a new example. " +
            x.objective +
            " Ask for a prediction before modelling it. Finish with a different independent check.";
          line.append(
            el("strong", x.percent + "% of marks · " + x.objective),
            el("br"),
            el(
              "small",
              x.learners +
                " learners · " +
                x.tasks +
                " tasks · " +
                x.synced +
                " acknowledged by TeacherScope",
            ),
          );
          const note = el("p");
          note.setAttribute("role", "status");
          section.append(
            line,
            prompt,
            button(
              "Add to teaching focus",
              () => {
                const next = [focus.value.trim(), prompt.value.trim()]
                  .filter(Boolean)
                  .join("\n");
                if (!prompt.value.trim() || next.length > focus.maxLength) {
                  note.textContent =
                    "Edit the proposed text to fit the remaining " +
                    Math.max(0, focus.maxLength - focus.value.length - 1) +
                    " characters.";
                  return;
                }
                if (
                  (subject.value.trim() &&
                    r.subject &&
                    subject.value.trim() !== r.subject) ||
                  (grade.value && r.grade && grade.value !== r.grade)
                ) {
                  if (
                    !confirm(
                      "The assessment is for " +
                        [r.grade, r.subject].filter(Boolean).join(" ") +
                        ". Keep your current lesson settings and add just the proposed focus?",
                    )
                  )
                    return;
                }
                focus.value = next;
                focus.dispatchEvent(new Event("input", { bubbles: true }));
                d.close();
                notify(
                  "Teaching focus updated. Review the topic, class and grade before generating.",
                );
              },
              "go",
            ),
            note,
          );
          body.append(section);
        }
      } catch {
        if (current === generation)
          body.textContent =
            "Evidence is unavailable. Please select another assessment.";
      }
    };
  } catch {
    message.textContent =
      "Could not load assessments. Your lesson has not changed.";
  }
};
