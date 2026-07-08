import { describe, expect, it, vi } from "vitest";
import {
  agentSessionStorageKey,
  createAgentThread,
  deriveThreadTitle,
  resolveThreadTitle,
  loadAgentSession,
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
        mode: "agent",
        at: new Date().toISOString(),
      },
    ];
    expect(deriveThreadTitle(messages)).toBe("show me patterns this week");
    expect(deriveThreadTitle([])).toBe("New chat");
  });

  it("re-derives tab title on load when stored title is still New chat", () => {
    const messages: AgentMessage[] = [
      {
        id: "m1",
        role: "user",
        content: "lookup evil.example",
        mode: "agent",
        at: new Date().toISOString(),
      },
    ];
    const { threads } = normalizeAgentThreads({
      threads: [
        {
          id: "thread_1",
          title: "New chat",
          messages,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    });
    expect(threads[0]?.title).toBe("lookup evil.example");
  });

  it("keeps a custom stored title until the first user message", () => {
    expect(resolveThreadTitle([], "Case review")).toBe("Case review");
    expect(
      resolveThreadTitle(
        [
          {
            id: "m1",
            role: "user",
            content: "open the phishing case",
            mode: "agent",
            at: new Date().toISOString(),
          },
        ],
        "Case review"
      )
    ).toBe("open the phishing case");
  });

  it("migrates legacy single-thread messages", () => {
    const legacyMessage: AgentMessage = {
      id: "m_legacy",
      role: "user",
      content: "hello",
      mode: "agent",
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
    const saved = saveAgentSession("tenant_a", {
      threads: [first, second],
      activeThreadId: second.id,
    });
    expect(saved.threads).toHaveLength(2);
    expect(saved.activeThreadId).toBe(second.id);
  });

  it("isolates agent sessions per tenant", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {});
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    });

    const thread = createAgentThread();
    thread.title = "Tenant A investigation";
    saveAgentSession("tenant_a", { threads: [thread], activeThreadId: thread.id });

    expect(agentSessionStorageKey("tenant_a")).toBe("intellescope:agent-session:tenant_a");
    expect(loadAgentSession("tenant_a").threads[0].title).toBe("Tenant A investigation");
    expect(loadAgentSession("tenant_b").threads[0].title).toBe("New chat");

    vi.unstubAllGlobals();
  });
});
