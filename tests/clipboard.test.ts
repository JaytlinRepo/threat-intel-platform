import { afterEach, describe, expect, it, vi } from "vitest";
import { copyTextToClipboard } from "@/lib/clipboard";

describe("copyTextToClipboard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("uses navigator.clipboard when available", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await expect(copyTextToClipboard("45.148.10.143")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("45.148.10.143");
  });

  it("returns false when clipboard and legacy copy are unavailable", async () => {
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("document", undefined);
    await expect(copyTextToClipboard("45.148.10.143")).resolves.toBe(false);
  });
});
