import { describe, expect, it } from "vitest";
import {
  createAgentThread,
  deriveThreadTitle,
  normalizeAgentThreads,
  saveAgentSession,
} from "@/lib/agent/storage";
import type { AgentMessage } from "@/lib/agent/types";

describe("agent storage threads", () => {
  it("derives tab title from first user message", () => {
    const messages: AgentMessage[] = [
      {
        id: "m1",
        role: "user",
        content: "show me patterns this week",
        mode: "ask",
        at: new Date().toISOString(),
      },
    ];
    expect(deriveThreadTitle(messages)).toBe("show me patterns this week");
    expect(deriveThreadTitle([])).toBe("New chat");
  });

  it("migrates legacy single-thread messages", () => {
    const legacyMessage: AgentMessage = {
      id: "m_legacy",
      role: "user",
      content: "hello",
      mode: "ask",
      at: new Date().toISOString(),
    };

    const { threads, activeThreadId } = normalizeAgentThreads({ messages: [legacyMessage] });
    expect(threads).toHaveLength(1);
    expect(threads[0].messages).toHaveLength(1);
    expect(threads[0].title).toBe("hello");
    expect(activeThreadId).toBe(threads[0].id);
  });

  it("creates distinct thread ids", () => {
    const a = createAgentThread();
    const b = createAgentThread();
    expect(a.id).not.toBe(b.id);
  });

  it("persists multiple threads", () => {
    const first = createAgentThread();
    const second = createAgentThread();
    second.title = "Case review";
    const saved = saveAgentSession({
      threads: [first, second],
      activeThreadId: second.id,
    });
    expect(saved.threads).toHaveLength(2);
    expect(saved.activeThreadId).toBe(second.id);
  });
});
