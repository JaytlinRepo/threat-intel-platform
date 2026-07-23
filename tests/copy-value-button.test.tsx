/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CopyValueButton } from "@/components/ui/copy-value-button";

describe("CopyValueButton", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("copies the indicator value and shows Copied", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", {
      clipboard: { writeText },
    });

    render(<CopyValueButton value="45.148.10.143" label="Copy indicator" />);
    const button = screen.getByRole("button", { name: "Copy indicator" });
    await userEvent.click(button);

    expect(writeText).toHaveBeenCalledWith("45.148.10.143");
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  });
});
