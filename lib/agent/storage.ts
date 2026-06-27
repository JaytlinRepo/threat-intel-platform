import type { AgentChatMode, AgentMessage, AgentPermissionMode } from "./types";

const KEY = "threatgrid:agent-session";

interface StoredAgentSession {
  open: boolean;
  expanded: boolean;
  mode: AgentChatMode;
  permission: AgentPermissionMode;
  selectedModel: string;
  messages: AgentMessage[];
}

const DEFAULT: StoredAgentSession = {
  open: false,
  expanded: false,
  mode: "ask",
  permission: "confirm",
  selectedModel: "auto",
  messages: [],
};

function read(): StoredAgentSession {
  if (typeof window === "undefined") return DEFAULT;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return DEFAULT;
    const parsed = JSON.parse(raw) as Partial<StoredAgentSession>;
    return {
      open: parsed.open ?? DEFAULT.open,
      expanded: parsed.expanded ?? DEFAULT.expanded,
      mode: parsed.mode ?? DEFAULT.mode,
      permission: parsed.permission ?? DEFAULT.permission,
      selectedModel: parsed.selectedModel ?? DEFAULT.selectedModel,
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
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

export function loadAgentSession(): StoredAgentSession {
  return read();
}

export function saveAgentSession(patch: Partial<StoredAgentSession>): StoredAgentSession {
  const next = { ...read(), ...patch };
  write(next);
  return next;
}
