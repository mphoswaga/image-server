(() => {
  const input = document.querySelector("input"),
    out = document.querySelector("[role=status]"),
    buttons = [...document.querySelectorAll("button")];
  let token = crypto.randomUUID().replaceAll("-", "");
  try {
    token = sessionStorage.getItem("classVote") || token;
    sessionStorage.setItem("classVote", token);
  } catch {}
  input.oninput = () => {
    out.textContent = "";
    for (const b of buttons) {
      b.disabled = false;
      b.removeAttribute("aria-pressed");
    }
  };
  buttons.forEach(
    (b, choice) =>
      (b.onclick = async () => {
        const code = input.value.replace(/\s/g, "");
        if (!/^\d{8}$/.test(code)) {
          out.textContent = "Enter the eight digits on the board.";
          input.focus();
          return;
        }
        input.disabled = true;
        buttons.forEach((n) => (n.disabled = true));
        out.textContent = "Sending…";
        try {
          const r = await fetch("/api/teaching-class/vote", {
            method: "POST",
            credentials: "omit",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code, choice, token }),
          });
          if (!r.ok) throw Error();
          b.setAttribute("aria-pressed", "true");
          out.textContent =
            "Answer received. Enter a new code for the next question.";
        } catch {
          input.oninput();
          out.textContent =
            "Check your connection and code. Only one answer per round is accepted.";
        } finally {
          input.disabled = false;
        }
      }),
  );
})();
