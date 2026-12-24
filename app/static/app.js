const OFFLINE = "Couldn't reach the server. Check your connection and try again.";
const alertBox = document.querySelector(".alert");

function showAlert(text) {
  alertBox.textContent = text;
  alertBox.hidden = !text;
}

function problemWith(input) {
  const { validity } = input;
  const label = input.labels[0].textContent.toLowerCase();
  if (validity.valueMissing || !input.value.trim()) return `Enter your ${label}.`;
  if (validity.typeMismatch) return "Enter a full email address, like name@example.com.";
  if (validity.tooShort || input.value.length < input.minLength) {
    return `Use at least ${input.minLength} characters.`;
  }
  return "";
}

function showProblem(input, text) {
  const box = document.getElementById(`${input.id}-error`);
  const hint = document.getElementById(`${input.id}-hint`);
  box.textContent = text;
  box.hidden = !text;
  if (hint) hint.hidden = Boolean(text);
  input.setAttribute("aria-invalid", String(Boolean(text)));
  if (text) input.setAttribute("aria-describedby", box.id);
  else if (hint) input.setAttribute("aria-describedby", hint.id);
  else input.removeAttribute("aria-describedby");
}

const form = document.querySelector("form[data-auth]");
if (form) {
  const inputs = [...form.querySelectorAll("input")];
  const button = form.querySelector("[type=submit]");
  const label = button.textContent;

  const setBusy = (busy) => {
    button.disabled = busy;
    button.textContent = busy ? button.dataset.busy : label;
  };

  inputs.forEach((input) =>
    input.addEventListener("input", () => {
      if (input.getAttribute("aria-invalid") === "true") showProblem(input, problemWith(input));
    }),
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showAlert("");
    inputs.forEach((input) => showProblem(input, problemWith(input)));
    const firstBad = inputs.find((input) => input.getAttribute("aria-invalid") === "true");
    if (firstBad) return firstBad.focus();

    setBusy(true);
    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      if (response.ok) return location.assign("/dashboard");

      const { detail } = await response.json().catch(() => ({}));
      if (Array.isArray(detail)) {
        detail.forEach(({ loc }) => {
          const input = form.elements[loc.at(-1)];
          if (input) showProblem(input, `Check your ${input.labels[0].textContent.toLowerCase()}.`);
        });
      } else {
        showAlert(detail || "Something went wrong. Try again in a moment.");
      }
    } catch {
      showAlert(OFFLINE);
    }
    setBusy(false);
  });

  // Coming back with the browser's Back button can restore a busy form.
  addEventListener("pageshow", () => setBusy(false));
}

document.querySelectorAll("[data-reveal]").forEach((button) => {
  const input = document.getElementById(button.getAttribute("aria-controls"));
  button.addEventListener("click", () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    button.textContent = show ? "Hide" : "Show";
    button.setAttribute("aria-label", show ? "Hide password" : "Show password");
  });
});

document.querySelector("[data-signout]")?.addEventListener("click", async (event) => {
  event.target.disabled = true;
  try {
    const response = await fetch("/api/auth/signout", { method: "POST" });
    if (response.ok) return location.assign("/");
    showAlert("Couldn't sign you out. Try again.");
  } catch {
    showAlert(OFFLINE);
  }
  event.target.disabled = false;
});
