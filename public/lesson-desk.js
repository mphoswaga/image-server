/* Enhance existing controls. Permissions, navigation and lesson saves stay with the app. */
(() => {
  const byId = (id) => document.getElementById(id);
  const t = (key) => window.LessonScopeI18n?.t(key) || key;
  const fold = (value) =>
    String(value ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replace(/đ/g, "d")
      .trim();
  const menu = byId("mainNavMenu"),
    dialog = byId("taskDialog"),
    input = byId("taskQuery"),
    results = byId("taskResults");
  const descriptions = {
    homeBtn: [
      "Start a lesson or return to your teaching desk.",
      "new create plan slides powerpoint objectives upload pacing guide bai hoc moi giao an",
    ],
    lessonsBtn: [
      "Reopen saved plans, slides and activities.",
      "library history resume download worksheet saved past bai giang",
    ],
    gamesBtn: [
      "Choose questions and launch a classroom game.",
      "tomato tag colony quest codequest moonquest fishquest room code tro choi",
    ],
    practiceBtn: [
      "Explore independent activities.",
      "practice code coding challenges luyen tap",
    ],
    assignmentsBtn: [
      "Create tests, mark submissions or check school records.",
      "assessment project exam quiz rubric homework classwork grading submissions bai kiem tra cham bai",
    ],
    marksBtn: [
      "Review results by class or student and export to Excel.",
      "marks score gradebook grades download report results diem ket qua",
    ],
    rostersBtn: [
      "Add a class, find a learner or manage student access.",
      "rosters students classes import upload pin password transfer profile progress hoc sinh lop",
    ],
    reportingLink: [
      "Open TeacherScope for comments and parent meetings.",
      "reporting comments student 360 family parent meeting phu huynh",
    ],
    newsletters: [
      "Prepare updates for families.",
      "newsletter parent family ban tin",
    ],
    classCupLink: [
      "Grow an ant colony with quiet classroom time.",
      "class cup classroom quiet noise sound meter rewards ants living colony behaviour behavior competition binh tinh yen lang quan ly lop",
    ],
    installLessonScope: [
      "Open LessonScope in its own window.",
      "chrome install desktop app shortcut offline download cai dat ung dung",
    ],
    guideBtnNav: [
      "Take the guided tour of LessonScope.",
      "guide help tutorial huong dan",
    ],
    assistantBtn: [
      "Ask for help with your current lesson.",
      "assistant ai support tro ly",
    ],
    creditsBtn: ["Review your plan and usage.", "usage subscription credits"],
    adminBtn: ["Manage accounts and school tools.", "admin"],
  };
  function orderMatches(list, query) {
    list.scrollTop = 0;
    if (!query) return;
    const rows = [...list.querySelectorAll("button")];
    const score = (row) => {
      const title = row.dataset.searchTitle;
      if (title === query) return 0;
      if (title.startsWith(query)) return 1;
      return title.includes(query) ? 2 : 3;
    };
    rows.sort((a, b) => score(a) - score(b));
    if (rows.length) {
      rows[0].dataset.bestMatch = "";
      list.append(...rows);
    }
  }
  function row(control, title, help) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "task-result";
    const label = document.createElement("span"),
      detail = document.createElement("small");
    button.dataset.searchTitle = fold(title);
    label.textContent = title;
    detail.textContent = help;
    label.append(detail);
    const arrow = document.createElement("span");
    arrow.textContent = control.target === "_blank" ? "↗" : "→";
    arrow.setAttribute("aria-hidden", "true");
    button.append(control.querySelector("svg").cloneNode(true), label, arrow);
    button.onclick = () => {
      dialog.close();
      control.click();
    };
    results.append(button);
  }
  function render() {
    const words = fold(input.value).split(/\s+/);
    results.replaceChildren();
    // Temporarily remove the compact layout only to check which menu items this user can access.
    menu.classList.add("reading-menu");
    try {
      const allowed = [...menu.querySelectorAll(".nav-link")].filter(
        (c) =>
          !c.hidden &&
          !c.disabled &&
          getComputedStyle(c).display !== "none" &&
          getComputedStyle(c).visibility !== "hidden",
      );
      if (
        allowed.includes(byId("homeBtn")) &&
        byId("modeSelect").offsetWidth &&
        input.value.trim()
      ) {
        for (const c of document.querySelectorAll("#modeSelect .mode-card")) {
          const aliases = {
            plan: "objectives pacing guide topic new lesson",
            havePlan: "word pdf upload lesson plan",
            haveSlides: "slides upload pptx powerpoint worksheet",
          }[c.dataset.mode];
          if (
            words.every((w) => fold(c.textContent + " " + aliases).includes(w))
          )
            row(
              c,
              c.querySelector(".mc-title").textContent,
              c.querySelector(".mc-sub").textContent,
            );
        }
      }
      for (const c of allowed) {
        const [help, aliases] = descriptions[c.id || "newsletters"] || ["", ""];
        const title = c.querySelector(".app-menu-label").textContent.trim();
        const text = fold([title, help, t(help), aliases].join(" "));
        if (words.every((w) => text.includes(w))) row(c, title, t(help));
      }
    } finally {
      menu.classList.remove("reading-menu");
    }
    if (!results.children.length) {
      const message = document.createElement("p");
      message.setAttribute("role", "status");
      message.textContent = t("No tools found. Try a shorter search.");
      results.append(message);
    }
    orderMatches(results, fold(input.value));
  }
  function open() {
    if (
      !menu.offsetWidth ||
      byId("wizardOverlay").style.display === "flex" ||
      dialog.open ||
      document.querySelector("dialog[open]")
    )
      return;
    input.value = "";
    render();
    dialog.showModal();
    input.focus();
  }
  byId("findTask").onclick = byId("deskMenu").onclick = open;
  if (/Mac|iPad|iPhone/.test(navigator.platform))
    byId("findTask").querySelector("kbd").textContent = "⌘ K";
  byId("taskClose").onclick = () => dialog.close();
  input.oninput = render;
  dialog.onkeydown = (e) => {
    if (e.isComposing) return;
    const controls = [input, ...results.querySelectorAll("button")];
    if (e.target === input && e.key === "Enter") {
      e.preventDefault();
      controls[1]?.click();
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const direction = e.key === "ArrowDown" ? 1 : -1;
      controls[
        (controls.indexOf(e.target) + direction + controls.length) %
          controls.length
      ].focus();
    }
  };
  document.addEventListener("keydown", (e) => {
    if (
      !menu.offsetWidth ||
      e.defaultPrevented ||
      !(e.ctrlKey || e.metaKey) ||
      e.key.toLowerCase() !== "k" ||
      e.target.isContentEditable ||
      document.querySelector("dialog[open]")
    )
      return;
    e.preventDefault();
    open();
  });
  document.addEventListener("pointerdown", (e) => {
    if (e.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    )
      dialog.close();
  });
  const query = byId("classQuery"),
    list = byId("rosterList");
  function filterClasses() {
    const words = fold(query.value).split(/\s+/),
      rows = [...list.querySelectorAll(":scope > .roster-row")];
    let count = 0;
    for (const r of rows) {
      const name = fold(r.querySelector(".roster-name")?.textContent);
      r.hidden = !words.every((word) => name.includes(word));
      if (!r.hidden) count++;
    }
    byId("clearClass").hidden = !query.value;
    byId("classCount").textContent = !rows.length
      ? ""
      : count
        ? t("Classes") + " · " + count + " / " + rows.length
        : t("No matching classes.");
  }
  query.oninput = filterClasses;
  byId("clearClass").onclick = () => {
    query.value = "";
    filterClasses();
    query.focus();
  };
  new MutationObserver(filterClasses).observe(list, { childList: true });
  function reveal(section, field) {
    const target = byId(section);
    target.open = true;
    byId(field).focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
  }
  byId("addClass").onclick = () => reveal("rosterAdd", "rosterName");
  byId("findStudent").onclick = () =>
    reveal("studentProfileDirectory", "studentProfileSearch");
  document.addEventListener("lessonscope:language", () => {
    filterClasses();
    if (dialog.open) render();
  });
})();
