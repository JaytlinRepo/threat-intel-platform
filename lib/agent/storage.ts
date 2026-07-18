import type { AgentMessage, AgentPermissionMode, AgentThread } from "./types";
import { resolveAgentRailWidth } from "./rail-width";

import { BRAND_API_NAMESPACE } from "@/lib/brand";

/** Per-tenant session keys — agent threads never cross tenant boundaries. */
const KEY_PREFIX = `${BRAND_API_NAMESPACE}:agent-session:`;
const LEGACY_KEY_PREFIXES = ["threatgrid:agent-session:", "threatgrid:agent-session"] as const;

export function agentSessionStorageKey(tenantId: string): string {
  return `${KEY_PREFIX}${tenantId}`;
}

interface StoredAgentSession {
  open: boolean;
  expanded: boolean;
  panelWidth?: number;
  /** @deprecated removed — ignored on load */
  mode?: string;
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

/** Prefer first user message for the tab label; keep stored title only before the user sends. */
export function resolveThreadTitle(
  messages: AgentMessage[],
  storedTitle?: string
): string {
  const hasUserMessage = messages.some(
    (message) => message.role === "user" && message.content.trim().length > 0
  );
  if (hasUserMessage) return deriveThreadTitle(messages);
  return storedTitle?.trim() || "New chat";
}

function normalizeThreads(parsed: Partial<StoredAgentSession>): {
  threads: AgentThread[];
  activeThreadId: string;
} {
  if (Array.isArray(parsed.threads) && parsed.threads.length > 0) {
    const threads = parsed.threads.map((thread) => ({
      id: thread.id ?? newThreadId(),
      title: resolveThreadTitle(thread.messages ?? [], thread.title),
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
  permission: "confirm",
  selectedModel: "auto",
  threads: [DEFAULT_THREAD],
  activeThreadId: DEFAULT_THREAD.id,
};

function migrateLegacySession(tenantId: string): void {
  if (typeof window === "undefined") return;
  const key = agentSessionStorageKey(tenantId);
  if (sessionStorage.getItem(key)) return;
  for (const legacyKey of LEGACY_KEY_PREFIXES) {
    const legacy =
      legacyKey.endsWith(":")
        ? sessionStorage.getItem(`${legacyKey}${tenantId}`)
        : sessionStorage.getItem(legacyKey);
    if (!legacy) continue;
    sessionStorage.setItem(key, legacy);
    sessionStorage.removeItem(legacyKey.endsWith(":") ? `${legacyKey}${tenantId}` : legacyKey);
    return;
  }
}

function read(tenantId: string): StoredAgentSession {
  if (typeof window === "undefined") return DEFAULT;
  try {
    migrateLegacySession(tenantId);
    const raw = sessionStorage.getItem(agentSessionStorageKey(tenantId));
    if (!raw) return DEFAULT;
    const parsed = JSON.parse(raw) as Partial<StoredAgentSession>;
    const { threads, activeThreadId } = normalizeThreads(parsed);
    return {
      open: parsed.open ?? DEFAULT.open,
      expanded: parsed.expanded ?? DEFAULT.expanded,
      panelWidth: resolveAgentRailWidth(parsed),
      permission: parsed.permission ?? DEFAULT.permission,
      selectedModel: parsed.selectedModel ?? DEFAULT.selectedModel,
      threads,
      activeThreadId,
    };
  } catch {
    return DEFAULT;
  }
}

function write(tenantId: string, session: StoredAgentSession): void {
  if (typeof window === "undefined") return;
  try {
    // Drop image `previewUrl` (base64 thumbnails) from the persisted copy — they
    // live only on the in-memory transcript. A few 1568px previews would blow the
    // ~5MB sessionStorage quota; the live session still shows them, reloads fall
    // back to the filename chip.
    sessionStorage.setItem(
      agentSessionStorageKey(tenantId),
      JSON.stringify(session, (key, value) => (key === "previewUrl" ? undefined : value))
    );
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

export function loadAgentSession(tenantId: string): StoredAgentSession {
  return read(tenantId);
}

export function saveAgentSession(
  tenantId: string,
  patch: Partial<StoredAgentSession>
): StoredAgentSession {
  const next = { ...read(tenantId), ...patch };
  write(tenantId, next);
  return next;
}
