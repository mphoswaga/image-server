// The slideshow runs inside a localpresent frame when started from the editor.
(() => {
  if (
    !/^\/presentation\/(?:u\/\d+\/)?d\/(?:e\/)?[\w-]+\/(?:localpresent|present|preview|pub|embed)\/?$/.test(
      location.pathname,
    )
  )
    return;
  const lab = window.teachingLab;
  function decode(url) {
    const parts =
      /^https:\/\/lesson\.educscope\.com\/interactive\.html#([a-z][a-z0-9-]{0,30})\/(-?\d{1,6}(?:,-?\d{1,6}){0,5})$/.exec(
        url,
      );
    if (!parts) return null;
    const id = parts[1],
      v = parts[2].split(",").map(Number);
    if (lab.link(id, v) !== url) return null;
    return { id, v };
  }
  let active;
  const getModel = (e) => {
    if (
      !e.isTrusted ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    )
      return;
    const anchor = e.composedPath().find((el) => el.localName === "a");
    if (anchor)
      return decode(
        anchor.getAttribute("href") || anchor.getAttribute("xlink:href"),
      );
  };
  // Do not let a pointer press on a model advance the slide before click.
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
    window.addEventListener(
      type,
      (e) => {
        if (active || getModel(e)) e.stopImmediatePropagation();
      },
      true,
    );
  }
  window.addEventListener(
    "click",
    (e) => {
      if (active) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      const start = getModel(e);
      if (!start) return;
      // A separate browsing context prevents Slides' capture-phase listeners
      // receiving diagram taps, annotation strokes, wheels and keyboard input.
      // This frame is local about:blank. No remote document or code is fetched.
      const host = document.createElement("iframe");
      const previous = document.activeElement;
      host.title = "LessonScope interactive teaching board";
      host.style.cssText =
        "position:fixed;inset:0;display:block;width:100%;height:100%;max-width:none;max-height:none;z-index:2147483647;border:0;margin:0;padding:0;background:transparent";
      try {
        (document.fullscreenElement || document.body).append(host);
        const frame = host.contentDocument;
        const sheet = new host.contentWindow.CSSStyleSheet();
        sheet.replaceSync(
          "html,body{background:transparent!important;margin:0}" +
            window.lessonScopeBoardCSS,
        );
        frame.adoptedStyleSheets = [sheet];
        const dialog = window.openTeachingBoard(start, {
          overlay: true,
          mount: frame.body,
        });
        active = { host };
        dialog.addEventListener(
          "close",
          () => {
            host.remove();
            active = null;
            if (previous?.isConnected) previous.focus({ preventScroll: true });
          },
          { once: true },
        );
        e.preventDefault();
        e.stopImmediatePropagation();
      } catch {
        host.remove();
        active = null;
        // Leave the original link working if a browser limits local frames.
      }
    },
    true,
  );
})();
