(() => {
  const api = window.OfflineLessons;
  const $ = (id) => document.getElementById(id);
  const message = (text) => ($("offlineMessage").textContent = text);
  const element = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const button = (text, action, primary = false) => {
    const b = element(
      "button",
      text,
      "ols-action" + (primary ? " primary" : ""),
    );
    b.type = "button";
    b.onclick = action;
    return b;
  };
  async function showList() {
    $("offlinePlan").hidden = true;
    $("offlineList").hidden = false;
    $("offlineList").replaceChildren();
    const rows = await api.metadata();
    if (!rows.length) {
      message(
        "No lessons saved offline yet. Choose Make available offline from My lessons while connected.",
      );
      return;
    }
    message("");
    for (const row of rows.sort((a, b) => b.savedAt.localeCompare(a.savedAt))) {
      const lesson = await api.describe(row.id);
      const card = element("article"),
        actions = element("div", undefined, "ols-actions");
      card.append(
        element("h3", lesson.title || "Untitled lesson"),
        element(
          "p",
          [lesson.subject, lesson.grade].filter(Boolean).join(" · "),
          "ols-muted",
        ),
        element(
          "p",
          "Available offline · Saved " +
            new Date(row.savedAt).toLocaleString() +
            " · " +
            (row.size / 1048576).toFixed(1) +
            " MB",
          "ols-muted",
        ),
      );
      if (lesson.hasPlan)
        actions.append(
          button(
            "Open lesson plan",
            async () => {
              try {
                showPlan(await api.open(row.id));
              } catch (err) {
                message(err.message);
              }
            },
            true,
          ),
        );
      if (lesson.hasDeck)
        actions.append(
          button(
            "Present offline",
            () =>
              window.launchTeachLive(
                async () => (await api.open(row.id)).decks,
                { offline: true },
              ),
            !lesson.hasPlan,
          ),
        );
      actions.append(
        button("Remove offline copy", async () => {
          try {
            await api.remove(row.id);
            await showList();
          } catch (err) {
            message(err.message);
          }
        }),
      );
      card.append(actions);
      $("offlineList").append(card);
      if (location.hash.slice(1) === encodeURIComponent(row.id))
        card.scrollIntoView({ block: "nearest" });
    }
  }
  function showPlan(lesson) {
    $("offlineList").hidden = true;
    $("offlinePlan").hidden = false;
    $("offlineTitle").textContent = lesson.title;
    const content = $("offlineContent");
    content.replaceChildren();
    for (const [index, plan] of lesson.plans.entries()) {
      if (lesson.plans.length > 1)
        content.append(element("h2", "Lesson " + (index + 1)));
      for (const section of plan.sections || []) {
        const block = element("article");
        block.append(
          element("h3", section.heading || "Lesson plan"),
          element("div", section.content || "", "ols-section"),
        );
        content.append(block);
      }
    }
    window.scrollTo(0, 0);
  }
  $("offlineBack").onclick = () => {
    $("offlinePlan").hidden = true;
    $("offlineList").hidden = false;
  };
  $("offlineClear").onclick = async () => {
    if (
      !confirm(
        "Remove every offline lesson and reset the offline passphrase on this device? Your online lessons will stay saved.",
      )
    )
      return;
    try {
      await api.clearAll();
      $("offlinePlan").hidden = true;
      $("offlineList").replaceChildren();
      $("offlineUnlock").hidden = true;
      $("offlineClear").hidden = true;
      message(
        "Offline copies removed. Save a lesson online to set up offline access again.",
      );
    } catch (err) {
      message(err.message);
    }
  };
  const owner = api.rememberedOwner();
  if (!owner) {
    $("offlineUnlock").hidden = true;
    $("offlineClear").hidden = true;
    message("Sign in online and save a lesson for offline use first.");
    return;
  }
  api.setOwner(owner);
  $("offlineUnlock").onclick = async () => {
    try {
      await api.unlock();
      $("offlineUnlock").hidden = true;
      await showList();
    } catch (err) {
      message(err.message);
      $("offlineUnlock").hidden = false;
    }
  };
})();
