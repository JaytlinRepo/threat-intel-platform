const shell = window.intellescopeShell;

const modeButtons = Array.from(document.querySelectorAll(".mode"));
const researchBar = document.getElementById("research-bar");
const urlInput = document.getElementById("url");
const urlForm = document.getElementById("url-form");
const sharePause = document.getElementById("share-pause");

function setMode(mode) {
  for (const button of modeButtons) {
    const active = button.dataset.mode === mode;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", active ? "true" : "false");
  }
  researchBar.hidden = mode === "platform";
  shell?.setMode(mode);
}

for (const button of modeButtons) {
  button.addEventListener("click", () => setMode(button.dataset.mode || "platform"));
}

document.getElementById("back")?.addEventListener("click", () => {
  shell?.researchNav("back");
});
document.getElementById("forward")?.addEventListener("click", () => {
  shell?.researchNav("forward");
});
document.getElementById("reload")?.addEventListener("click", () => {
  shell?.researchNav("reload");
});

urlForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const raw = String(urlInput?.value || "").trim();
  if (!raw) return;
  shell?.navigateResearch(raw);
});

sharePause?.addEventListener("change", () => {
  shell?.setSharingPaused(Boolean(sharePause.checked));
});

shell?.onResearchUrl((url) => {
  if (urlInput && typeof url === "string") urlInput.value = url;
});

shell?.onMode((mode) => {
  if (typeof mode === "string") {
    for (const button of modeButtons) {
      const active = button.dataset.mode === mode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
    }
    researchBar.hidden = mode === "platform";
  }
});

setMode("split");
