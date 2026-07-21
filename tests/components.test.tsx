/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ScoreChip } from "@/components/design-system/score-chip";
import { TeachingCard } from "@/components/teaching/teaching-card";
import { TriageRow } from "@/components/triage/triage-row";
import { TriageSharedProvider } from "@/components/triage/triage-shared-context";
import { TEACHING_KEYS, resetTeaching } from "@/lib/teaching-state";
import { seedIndicators } from "@/lib/seed";
import { withProviders } from "./test-utils";

describe("ScoreChip", () => {
  it("renders score and severity bucket", () => {
    render(<ScoreChip score={650} completeness={0.75} severity="high" />);
    expect(screen.getByText("650")).toBeInTheDocument();
    expect(screen.getByText("High")).toBeInTheDocument();
  });

  it("derives severity from score when omitted", () => {
    render(<ScoreChip score={900} completeness={0.6} variant="inline" />);
    expect(screen.getByText("Critical")).toBeInTheDocument();
  });
});

describe("TeachingCard", () => {
  it("shows until dismissed", async () => {
    resetTeaching(TEACHING_KEYS.search);
    render(
      <TeachingCard teachingKey={TEACHING_KEYS.search} title="Test guide">
        <p>Step one</p>
      </TeachingCard>
    );
    expect(screen.getByText("Test guide")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("Dismiss guide"));
    expect(screen.queryByText("Test guide")).not.toBeInTheDocument();
  });
});

describe("TriageRow", () => {
  it("renders indicator value and relevance", () => {
    const indicator = seedIndicators.find((i) => i.value === "185.220.101.42")!;
    render(
      withProviders(
        <TriageSharedProvider>
          <TriageRow indicator={indicator} />
        </TriageSharedProvider>
      )
    );
    expect(screen.getByText("185.220.101.42")).toBeInTheDocument();
    expect(screen.getByText("Rel")).toBeInTheDocument();
  });
});
