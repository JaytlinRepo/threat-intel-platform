import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, parseTheme } from "@/lib/theme";

describe("theme helpers", () => {
  it("parses only light and dark", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("system")).toBeNull();
    expect(parseTheme(undefined)).toBeNull();
  });

  it("defaults to light when the user has no saved preference", () => {
    expect(DEFAULT_THEME).toBe("light");
  });
});
