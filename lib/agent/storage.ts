import type { AgentChatMode, AgentMessage, AgentPermissionMode, AgentThread } from "./types";
import { resolveAgentRailWidth } from "./rail-width";

const KEY = "threatgrid:agent-session";

interface StoredAgentSession {
  open: boolean;
  expanded: boolean;
  panelWidth?: number;
  mode: AgentChatMode;
  permission: AgentPermissionMode;
  selectedModel: string;
  threads: AgentThread[];
  activeThreadId: string;
  /** @deprecated migrated to threads */
  messages?: AgentMessage[];
}

function newThreadId(): string {
  return `thread_${Math.random().toString(36).slice(2, 10)}`;
}

export function createAgentThread(): AgentThread {
  const now = new Date().toISOString();
  return {
    id: newThreadId(),
    title: "New chat",
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function deriveThreadTitle(messages: AgentMessage[]): string {
  const firstUser = messages.find((message) => message.role === "user");
  if (!firstUser) return "New chat";
  const text = firstUser.content.trim().replace(/\s+/g, " ");
  if (!text) return "New chat";
  return text.length > 30 ? `${text.slice(0, 30)}…` : text;
}

function normalizeThreads(parsed: Partial<StoredAgentSession>): {
  threads: AgentThread[];
  activeThreadId: string;
} {
  if (Array.isArray(parsed.threads) && parsed.threads.length > 0) {
    const threads = parsed.threads.map((thread) => ({
      id: thread.id ?? newThreadId(),
      title: thread.title || deriveThreadTitle(thread.messages ?? []),
      messages: Array.isArray(thread.messages) ? thread.messages : [],
      createdAt: thread.createdAt ?? new Date().toISOString(),
      updatedAt: thread.updatedAt ?? new Date().toISOString(),
    }));
    const activeThreadId =
      parsed.activeThreadId && threads.some((thread) => thread.id === parsed.activeThreadId)
        ? parsed.activeThreadId
        : threads[0].id;
    return { threads, activeThreadId };
  }

  const legacyMessages = Array.isArray(parsed.messages) ? parsed.messages : [];
  const thread = createAgentThread();
  thread.messages = legacyMessages;
  thread.title = deriveThreadTitle(legacyMessages);
  thread.updatedAt = new Date().toISOString();
  return { threads: [thread], activeThreadId: thread.id };
}

const DEFAULT_THREAD = createAgentThread();

const DEFAULT: StoredAgentSession = {
  open: false,
  expanded: false,
  mode: "ask",
  permission: "confirm",
  selectedModel: "auto",
  threads: [DEFAULT_THREAD],
  activeThreadId: DEFAULT_THREAD.id,
};

function read(): StoredAgentSession {
  if (typeof window === "undefined") return DEFAULT;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return DEFAULT;
    const parsed = JSON.parse(raw) as Partial<StoredAgentSession>;
    const { threads, activeThreadId } = normalizeThreads(parsed);
    return {
      open: parsed.open ?? DEFAULT.open,
      expanded: parsed.expanded ?? DEFAULT.expanded,
      panelWidth: resolveAgentRailWidth(parsed),
      mode: parsed.mode ?? DEFAULT.mode,
      permission: parsed.permission ?? DEFAULT.permission,
      selectedModel: parsed.selectedModel ?? DEFAULT.selectedModel,
      threads,
      activeThreadId,
    };
  } catch {
    return DEFAULT;
  }
}

function write(session: StoredAgentSession): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    // ignore quota
  }
}

export function normalizeAgentThreads(parsed: Partial<StoredAgentSession>): {
  threads: AgentThread[];
  activeThreadId: string;
} {
  return normalizeThreads(parsed);
}

export function loadAgentSession(): StoredAgentSession {
  return read();
}

export function saveAgentSession(patch: Partial<StoredAgentSession>): StoredAgentSession {
  const next = { ...read(), ...patch };
  write(next);
  return next;
}
