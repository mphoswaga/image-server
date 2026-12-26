// Prepare public resources during the lobby/first visit. Existing game
// loading and reconnect controls remain responsible for match timing.
(() => {
  if (
    window.top !== window.self ||
    !("serviceWorker" in navigator) ||
    !window.isSecureContext
  )
    return;
  const path = location.pathname;
  const pack = path.startsWith("/tomato/")
    ? "tomato"
    : path.includes("colonyquest")
      ? "colony"
      : path.includes("codequest")
        ? "code"
        : null;
  if (!pack) return;
  async function prepare() {
    if (!navigator.onLine || navigator.connection?.saveData) return;
    try {
      await navigator.serviceWorker.register("/lesson-worker.js", {
        scope: "/",
        updateViaCache: "none",
      });
      const registration = await navigator.serviceWorker.ready;
      registration.active?.postMessage({ prepareGame: pack });
    } catch {}
  }
  function schedule() {
    if ("requestIdleCallback" in window)
      requestIdleCallback(prepare, { timeout: 3500 });
    else setTimeout(prepare, 1000);
  }
  window.addEventListener("online", schedule);
  if (document.readyState === "complete") schedule();
  else window.addEventListener("load", schedule, { once: true });
})();
