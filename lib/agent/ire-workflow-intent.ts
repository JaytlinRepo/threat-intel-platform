/**
 * IRE (Individual Research Environment) workflow intents — create / edit / delete /
 * pin entities / open nodes. Mutations execute client-side via the directory store.
 */

import type { AgentPageContext, AgentProposedAction } from "@/lib/agent/types";
import {
  findIreNodeByName,
  type AgentIreWorkspaceContext,
} from "@/lib/agent/ire-research-context";
import { INBOX_FOLDER_ID } from "@/lib/analyst-workspace";
import type { AnalystEntityKind } from "@/lib/analyst-workspace";
import type { EntityKind } from "@/lib/entity-overlay-paths";

function newId(): string {
  return `act_ire_${Math.random().toString(36).slice(2, 10)}`;
}

function mentionsIre(question: string): boolean {
  return /\b(ire|individual research environment|scratchpad)\b/i.test(question);
}

function wantsIreScope(question: string, ctx: AgentPageContext): boolean {
  return mentionsIre(question) || ctx.surface === "ire";
}

function extractQuotedName(question: string): string | null {
  const match = question.match(/["“]([^"”]+)["”]/) ?? question.match(/['‘]([^'’]+)['’]/);
  return match?.[1]?.trim() || null;
}

function extractCalledName(question: string): string | null {
  const quoted = extractQuotedName(question);
  if (quoted) return quoted;
  const called = question.match(
    /\b(?:called|named|titled|title)\s+["']?([^"'?\n,.]+)["']?/i
  );
  return called?.[1]?.trim() || null;
}

function extractRenamePair(question: string): { from: string; to: string } | null {
  const match = question.match(
    /\brename\s+["']?([^"']+?)["']?\s+(?:to|as)\s+["']?([^"']+?)["']?\s*$/i
  );
  if (!match) return null;
  return { from: match[1]!.trim(), to: match[2]!.trim() };
}

function extractDeleteName(question: string): string | null {
  const match = question.match(
    /\b(?:delete|remove)\s+(?:the\s+)?(?:note|folder|file|item|chart|attributes)?\s*["']?([^"'\n?]+?)["']?(?:\s+from\s+(?:my\s+)?ire)?\s*$/i
  );
  if (!match) return null;
  const cleaned = match[1]!.replace(/\s+from\s+(my\s+)?ire$/i, "").trim();
  if (!cleaned) return null;
  // Bare type words ("delete note") are not a target name.
  if (/^(notes?|folders?|files?|items?|charts?|attributes?)$/i.test(cleaned)) return null;
  return cleaned;
}

function extractNoteBody(question: string): string | null {
  const withBody = question.match(
    /\b(?:body|content|text)\s*[:=]\s*["']?([\s\S]+?)["']?\s*$/i
  );
  if (withBody?.[1]) return withBody[1].trim();
  const say = question.match(/\b(?:saying|that says|with text)\s+["']([\s\S]+?)["']/i);
  if (say?.[1]) return say[1].trim();
  return null;
}

function overlayEntityKind(kind: EntityKind): AnalystEntityKind {
  return kind;
}

function wantsCreateNote(question: string): boolean {
  return (
    /\b(create|add|new|make)\b/i.test(question) &&
    /\bnotes?\b/i.test(question) &&
    !/\b(attributes?|chart|folder)\b/i.test(question)
  );
}

function wantsCreateFolder(question: string): boolean {
  return /\b(create|add|new|make)\b/i.test(question) && /\bfolders?\b/i.test(question);
}

function wantsCreateAttributes(question: string): boolean {
  return (
    /\b(create|add|new|make)\b/i.test(question) && /\battributes?\b/i.test(question)
  );
}

function wantsCreateChart(question: string): boolean {
  return /\b(create|add|new|make)\b/i.test(question) && /\bcharts?\b/i.test(question);
}

function wantsDelete(question: string): boolean {
  return /\b(delete|remove)\b/i.test(question) && !/\b(add|create)\b/i.test(question);
}

function wantsRename(question: string): boolean {
  return /\brename\b/i.test(question);
}

function wantsUpdateNote(question: string): boolean {
  return (
    /\b(update|edit|write|append|set)\b/i.test(question) &&
    (/\bnotes?\b/i.test(question) || /\bbody\b/i.test(question))
  );
}

function wantsAddEntity(question: string): boolean {
  return (
    /\b(add|pin|save)\b/i.test(question) &&
    (/\b(to|into)\s+(my\s+)?ire\b/i.test(question) ||
      /\b(ire|inbox)\b/i.test(question)) &&
    /\b(this|indicator|ioc|entity|case|actor|group|cluster|cve|vulnerability)\b/i.test(
      question
    )
  );
}

function wantsOpenNode(question: string): boolean {
  return (
    /\b(open|select|show|go to)\b/i.test(question) &&
    /\b(note|folder|chart|attributes|file|item)\b/i.test(question)
  );
}

/**
 * Propose IRE directory mutations / opens. Returns [] when the question is not IRE-scoped.
 */
export function parseIreWorkflowIntent(
  question: string,
  ctx: AgentPageContext,
  ire: AgentIreWorkspaceContext | null | undefined
): AgentProposedAction[] {
  if (!wantsIreScope(question, ctx)) return [];

  const actions: AgentProposedAction[] = [];
  const parentId = INBOX_FOLDER_ID;

  if (wantsAddEntity(question)) {
    const focus = ctx.focus ?? ctx.overlayStack[0];
    if (focus) {
      const entityKind = overlayEntityKind(focus.kind);
      const label =
        ctx.focusMaterial?.headline?.replace(/\*\*/g, "") ?? focus.id;
      actions.push({
        id: newId(),
        kind: "ire_add_entity",
        label: `Add to IRE Inbox`,
        detail: label,
        payload: {
          entityKind,
          entityId: focus.id,
          label,
          parentId,
        },
      });
      return actions;
    }
    if (ctx.routeCaseId) {
      actions.push({
        id: newId(),
        kind: "ire_add_entity",
        label: "Add case to IRE Inbox",
        payload: {
          entityKind: "case",
          entityId: ctx.routeCaseId,
          label: ctx.caseMaterial?.headline?.replace(/\*\*/g, "") ?? ctx.routeCaseId,
          parentId,
        },
      });
      return actions;
    }
    if (ctx.routeIndicatorId) {
      actions.push({
        id: newId(),
        kind: "ire_add_entity",
        label: "Add indicator to IRE Inbox",
        payload: {
          entityKind: "indicator",
          entityId: ctx.routeIndicatorId,
          label: ctx.focusMaterial?.headline?.replace(/\*\*/g, "") ?? ctx.routeIndicatorId,
          parentId,
        },
      });
      return actions;
    }
  }

  if (wantsRename(question) && ire) {
    const pair = extractRenamePair(question);
    if (pair) {
      const node = findIreNodeByName(ire, pair.from);
      if (node) {
        actions.push({
          id: newId(),
          kind: "ire_rename",
          label: `Rename “${node.name}” to “${pair.to}”`,
          payload: { nodeId: node.id, name: pair.to },
        });
        return actions;
      }
    }
  }

  if (wantsDelete(question) && ire) {
    const name = extractDeleteName(question) ?? extractQuotedName(question);
    if (name) {
      const node = findIreNodeByName(ire, name);
      if (node && node.kind !== "folder") {
        actions.push({
          id: newId(),
          kind: "ire_delete",
          label: `Delete “${node.name}” from IRE`,
          detail: node.kind,
          payload: { nodeId: node.id },
        });
        return actions;
      }
      // Allow deleting non-system folders by name (not Inbox / Investigations defaults by id check in executor)
      if (node?.kind === "folder") {
        actions.push({
          id: newId(),
          kind: "ire_delete",
          label: `Delete folder “${node.name}” from IRE`,
          payload: { nodeId: node.id },
        });
        return actions;
      }
    }
  }

  if (wantsUpdateNote(question) && ire) {
    const name = extractCalledName(question) ?? extractQuotedName(question);
    const body = extractNoteBody(question);
    const node =
      (name ? findIreNodeByName(ire, name) : undefined) ??
      (ire.selected?.kind === "note" ? ire.selected : undefined);
    if (node && node.kind === "note" && body) {
      actions.push({
        id: newId(),
        kind: "ire_update_note",
        label: `Update note “${node.name}”`,
        payload: { nodeId: node.id, body },
      });
      return actions;
    }
  }

  if (wantsCreateFolder(question)) {
    const name = extractCalledName(question) ?? "New folder";
    actions.push({
      id: newId(),
      kind: "ire_create",
      label: `Create folder “${name}” in IRE`,
      payload: { kind: "folder", name, parentId },
    });
    return actions;
  }

  if (wantsCreateAttributes(question)) {
    const name = extractCalledName(question) ?? "Attributes";
    actions.push({
      id: newId(),
      kind: "ire_create",
      label: `Create attributes “${name}” in IRE`,
      payload: { kind: "attributes", name, parentId },
    });
    return actions;
  }

  if (wantsCreateChart(question)) {
    const name = extractCalledName(question) ?? "Chart";
    actions.push({
      id: newId(),
      kind: "ire_create",
      label: `Create chart “${name}” in IRE`,
      payload: { kind: "chart", name, parentId, chartKind: "type_mix", chartScope: "pinned" },
    });
    return actions;
  }

  if (wantsCreateNote(question)) {
    const name = extractCalledName(question) ?? "Untitled note";
    const body = extractNoteBody(question) ?? "";
    actions.push({
      id: newId(),
      kind: "ire_create",
      label: `Create note “${name}” in IRE`,
      detail: body ? "with body text" : undefined,
      payload: { kind: "note", name, body, parentId },
    });
    return actions;
  }

  if (wantsOpenNode(question) && ire) {
    const name = extractCalledName(question) ?? extractQuotedName(question);
    if (name) {
      const node = findIreNodeByName(ire, name);
      if (node) {
        actions.push({
          id: newId(),
          kind: "ire_select",
          label: `Open “${node.name}” in IRE`,
          payload: { nodeId: node.id, navigate: "1" },
        });
        return actions;
      }
    }
  }

  // Bare "go to IRE" / "open IRE" without create — leave to navigation.
  return actions;
}
