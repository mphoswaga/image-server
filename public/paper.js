// Set the palette before the first paint. Preferences are local to this browser and origin.
(() => {
  const key = "educscope.teacher.appearance.v1";
  const root = document.documentElement;
  let select;
  function apply(value) {
    const palette = ["warm", "smooth", "classic"].includes(value)
      ? value
      : "warm";
    root.dataset.appearance = palette;
    if (select) select.value = palette;
  }
  try {
    apply(localStorage.getItem(key));
  } catch {
    apply("warm");
  }

  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
  document.addEventListener("DOMContentLoaded", () => {
    select = document.getElementById("deskAppearance");
    if (!select) return;
    select.value = root.dataset.appearance;
    // Let the native select handle its own arrows without moving through search results.
    select.addEventListener("keydown", (event) => {
      if (["ArrowDown", "ArrowUp"].includes(event.key)) event.stopPropagation();
    });
    select.addEventListener("change", () => {
      apply(select.value);
      try {
        localStorage.setItem(key, select.value);
      } catch {
        /* Session only. */
      }
    });
  });
})();
