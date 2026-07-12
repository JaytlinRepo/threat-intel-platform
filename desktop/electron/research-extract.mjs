/**
 * Injected into the research BrowserView to extract capped page material
 * for the enterprise agent (citations / context — not verdicts).
 */
export const RESEARCH_EXTRACT_SCRIPT = `(() => {
  try {
    const title = document.title || "";
    const url = location.href || "";
    const selection = String(window.getSelection?.() || "").trim().slice(0, 2000);
    const meta =
      document.querySelector('meta[name="description"]')?.getAttribute("content") ||
      document.querySelector('meta[property="og:description"]')?.getAttribute("content") ||
      "";
    const article =
      document.querySelector("article") ||
      document.querySelector("main") ||
      document.body;
    const text = (article?.innerText || "")
      .replace(/\\s+/g, " ")
      .trim()
      .slice(0, 8000);
    return {
      url,
      title: title.slice(0, 300),
      selection,
      description: String(meta).slice(0, 500),
      extractedText: text,
      capturedAt: new Date().toISOString(),
      sharingPaused: false,
    };
  } catch (error) {
    return {
      url: location.href || "",
      title: document.title || "",
      selection: "",
      description: "",
      extractedText: "",
      capturedAt: new Date().toISOString(),
      sharingPaused: false,
      error: String(error?.message || error),
    };
  }
})()`;
