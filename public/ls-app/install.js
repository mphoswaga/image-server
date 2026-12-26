// One app identity for the teacher workspace and the student entry points.
// Only offer Chrome's install prompt in response to a deliberate click.
(() => {
  "use strict";
  if (window.top !== window.self) return;
  const standalone = matchMedia("(display-mode: standalone)");
  const triggers = [...document.querySelectorAll("[data-ls-install]")];
  const guide = document.getElementById("installGuide");
  const cta = document.getElementById("installAction");
  const status = document.getElementById("installStatus");
  let promptEvent = null;
  let busy = false;
  let installed = standalone.matches || navigator.standalone === true;

  function render() {
    for (const trigger of triggers) {
      trigger.hidden = installed;
      if (installed) trigger.style.setProperty("display", "none", "important");
      else trigger.style.removeProperty("display");
    }
    if (cta) {
      cta.disabled = busy;
      document.getElementById("installedTitle").hidden = !installed;
      document.getElementById("installTitle").hidden = installed;
      guide.hidden = installed;
      if (installed)
        status.textContent = "Open LessonScope from your device’s apps.";
    }
  }
  function complete() {
    installed = true;
    promptEvent = null;
    render();
  }
  window.addEventListener("appinstalled", complete);
  window.addEventListener("beforeinstallprompt", (event) => {
    if (!triggers.length || installed) return;
    event.preventDefault();
    promptEvent = event;
    if (status)
      status.textContent =
        "Ready to install. Confirm in your browser when asked.";
  });
  standalone.addEventListener?.("change", (event) => {
    if (event.matches) complete();
  });
  for (const trigger of triggers) {
    trigger.addEventListener("click", async (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      if (busy || installed) {
        event.preventDefault();
        return;
      }
      if (!promptEvent) {
        // Keep the normal link on working pages. It opens instructions in a
        // separate tab so a draft, classroom or student session stays open.
        if (trigger === cta) {
          event.preventDefault();
          guide.open = true;
          status.textContent =
            "Use the steps below, or try again once Chrome is ready.";
          guide.querySelector("summary").focus();
        }
        return;
      }
      event.preventDefault();
      busy = true;
      const offer = promptEvent;
      promptEvent = null;
      render();
      try {
        await offer.prompt();
        const choice = await offer.userChoice;
        if (status && !installed) {
          status.textContent =
            choice.outcome === "accepted"
              ? "Installing LessonScope…"
              : "Installation cancelled. You can carry on in your browser.";
        }
      } catch {
        if (guide) {
          guide.open = true;
          status.textContent = "Use your browser menu to install LessonScope.";
        } else {
          // A new, explicit click will now open the installation guide.
          trigger.focus();
        }
      } finally {
        busy = false;
        render();
      }
    });
  }
  render();

  if (window.isSecureContext && "serviceWorker" in navigator) {
    const register = async () => {
      try {
        await navigator.serviceWorker.register("/lesson-worker.js", {
          scope: "/",
          updateViaCache: "none",
        });
        if (cta) {
          await navigator.serviceWorker.ready;
          const note = document.getElementById("modelStatus");
          if (note)
            note.textContent =
              "Classroom models and CodeQuest Academy are ready for offline use on this device.";
        }
      } catch {
        const note = document.getElementById("modelStatus");
        if (note)
          note.textContent =
            "Offline models are unavailable in this browser. You can still use LessonScope online.";
      }
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }
})();
