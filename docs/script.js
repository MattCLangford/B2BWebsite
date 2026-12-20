const modal = document.getElementById("modal");
const title = document.getElementById("panel-title");
const closeButton = modal.querySelector(".close");
const panelAction = modal.querySelector(".panel-action");
const panels = modal.querySelectorAll("[data-panel]");

const form = document.getElementById("review-form");
const request = modal.querySelector(".request");
const confirmation = modal.querySelector(".confirmation");
const errorText = document.getElementById("form-error");
const submitButton = form.querySelector("button[type=submit]");
const spinner = submitButton.querySelector(".spinner");
const submitLabel = submitButton.querySelector(".label");
let busy = false;

function show(name) {
  panels.forEach((panel) => {
    panel.hidden = panel.dataset.panel !== name;
    if (!panel.hidden) title.textContent = panel.dataset.title;
  });
  panelAction.hidden = name === "review";
  if (!modal.open) modal.showModal();
  closeButton.focus({ preventScroll: true });
  modal.scrollTop = 0;
}

function showSent(sent) {
  request.hidden = sent;
  confirmation.hidden = !sent;
  if (sent) {
    title.textContent = "Request received";
    modal.scrollTop = 0;
    confirmation.querySelector("button").focus();
  }
}

function setError(message) {
  errorText.textContent = message;
  errorText.hidden = !message;
}

function setBusy(value) {
  busy = value;
  submitButton.disabled = value;
  spinner.hidden = !value;
  submitLabel.textContent = value ? "Sending…" : "Send request";
}

document.querySelectorAll("[data-open]").forEach((button) => {
  button.addEventListener("click", () => show(button.dataset.open));
});
modal.querySelectorAll("[data-close]").forEach((button) => {
  button.addEventListener("click", () => modal.close());
});
modal.addEventListener("click", (event) => {
  if (event.target === modal) modal.close();
});
modal.addEventListener("close", () => {
  if (!confirmation.hidden) form.reset();
  showSent(false);
  setError("");
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;
  if (form.action.includes("YOUR_FORM_ID")) {
    setError("This form isn’t connected yet. Please try again later.");
    return;
  }
  setBusy(true);
  setError("");
  try {
    const response = await fetch(form.action, {
      method: "POST",
      body: new FormData(form),
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20000),
    });
    if (response.ok) {
      if (modal.open) showSent(true);
    } else if (response.status === 422) {
      setError("Check your email address and fill in each required field.");
    } else if (response.status === 429) {
      setError("We’ve received several requests. Please try again in ten minutes.");
    } else {
      setError("We couldn’t send your request. Please try again in a moment.");
    }
  } catch {
    setError("We couldn’t confirm your request. Check your connection and try again.");
  } finally {
    setBusy(false);
  }
});
