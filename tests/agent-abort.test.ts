import { describe, expect, it, vi } from "vitest";
import { AgentAbortError, isAgentAbort, raceAbort } from "@/lib/agent/abort";

describe("raceAbort", () => {
  it("resolves with the value when the signal never aborts", async () => {
    const ac = new AbortController();
    const run = vi.fn(async () => "ok");
    await expect(raceAbort(run, ac.signal)).resolves.toBe("ok");
    expect(run).toHaveBeenCalledOnce();
  });

  it("does NOT invoke run when already aborted (skips the server action / LLM)", async () => {
    const ac = new AbortController();
    ac.abort();
    const run = vi.fn(async () => "should not run");
    await expect(raceAbort(run, ac.signal)).rejects.toBeInstanceOf(AgentAbortError);
    // The whole point: the expensive downstream call is never fired.
    expect(run).not.toHaveBeenCalled();
  });

  it("rejects the moment the signal aborts mid-flight (stops the client waiting)", async () => {
    const ac = new AbortController();
    // A run that never settles on its own — only the abort resolves the race.
    const run = vi.fn(() => new Promise<string>(() => {}));
    const raced = raceAbort(run, ac.signal);
    ac.abort();
    await expect(raced).rejects.toBeInstanceOf(AgentAbortError);
  });

  it("propagates a genuine run rejection unchanged", async () => {
    const ac = new AbortController();
    const boom = new Error("upstream failed");
    await expect(raceAbort(() => Promise.reject(boom), ac.signal)).rejects.toBe(boom);
  });
});

describe("isAgentAbort", () => {
  it("recognizes AgentAbortError and DOM AbortError, not other errors", () => {
    expect(isAgentAbort(new AgentAbortError())).toBe(true);
    const abortErr = new Error("aborted");
    abortErr.name = "AbortError";
    expect(isAgentAbort(abortErr)).toBe(true);
    expect(isAgentAbort(new Error("real failure"))).toBe(false);
    expect(isAgentAbort("nope")).toBe(false);
  });
});
