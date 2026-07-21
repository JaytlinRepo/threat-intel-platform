import { describe, expect, it } from "vitest";
import { buildAgentPageContext } from "@/lib/agent/context";
import {
  buildAgentIreWorkspaceContext,
  formatIreWorkspaceSummary,
  isIreListQuestion,
} from "@/lib/agent/ire-research-context";
import { parseIreWorkflowIntent } from "@/lib/agent/ire-workflow-intent";
import { planAgentTools } from "@/lib/agent/orchestrate";
import { buildAgentReply } from "@/lib/agent/respond";
import { defaultAnalystWorkspace, createContentNode } from "@/lib/analyst-workspace";

function ireContext(pathname = "/ire") {
  return buildAgentPageContext({
    pathname,
    searchParams: new URLSearchParams(),
    overlayStack: [],
  });
}

describe("IRE agent knowledge", () => {
  it("formats a directory summary for list questions", () => {
    let workspace = defaultAnalystWorkspace();
    const created = createContentNode(workspace, "folder_inbox", "note", "Hypothesis");
    workspace = created.workspace;
    const snapshot = buildAgentIreWorkspaceContext(workspace);
    const summary = formatIreWorkspaceSummary(snapshot);
    expect(summary).toContain("Individual Research Environment");
    expect(summary).toContain("Hypothesis");
    expect(isIreListQuestion("what's in my IRE?")).toBe(true);
  });

  it("answers list questions from the workspace snapshot", () => {
    const workspace = defaultAnalystWorkspace();
    const snapshot = buildAgentIreWorkspaceContext(workspace);
    const reply = buildAgentReply({
      question: "what's in my IRE?",
      context: ireContext("/dashboards"),
      indicators: [],
      ireWorkspace: snapshot,
    });
    expect(reply.content).toContain("Individual Research Environment");
    expect(reply.proposedActions ?? []).toHaveLength(0);
  });
});

describe("parseIreWorkflowIntent", () => {
  it("proposes creating a named note", () => {
    const actions = parseIreWorkflowIntent(
      'create a note in IRE called "Hypothesis"',
      ireContext("/workbench/indicators"),
      buildAgentIreWorkspaceContext(defaultAnalystWorkspace())
    );
    expect(actions).toHaveLength(1);
    expect(actions[0]?.kind).toBe("ire_create");
    expect(actions[0]?.payload.kind).toBe("note");
    expect(actions[0]?.payload.name).toBe("Hypothesis");
  });

  it("proposes delete by name", () => {
    let workspace = defaultAnalystWorkspace();
    const created = createContentNode(workspace, "folder_inbox", "note", "Scratch");
    workspace = created.workspace;
    const actions = parseIreWorkflowIntent(
      "delete note Scratch from IRE",
      ireContext("/ire"),
      buildAgentIreWorkspaceContext(workspace)
    );
    expect(actions[0]?.kind).toBe("ire_delete");
    expect(actions[0]?.payload.nodeId).toBe(created.node.id);
  });

  it("does not delete via substring name match", () => {
    let workspace = defaultAnalystWorkspace();
    const created = createContentNode(
      workspace,
      "folder_inbox",
      "note",
      "Investigation Notes"
    );
    workspace = created.workspace;
    const actions = parseIreWorkflowIntent(
      "delete note Notes from IRE",
      ireContext("/ire"),
      buildAgentIreWorkspaceContext(workspace)
    );
    expect(actions.filter((action) => action.kind === "ire_delete")).toHaveLength(0);
  });

  it("proposes adding the focused overlay entity", () => {
    const base = ireContext("/workbench/indicators");
    const ctx = {
      ...base,
      overlayStack: [{ kind: "indicator" as const, id: "ind_1" }],
      focus: { kind: "indicator" as const, id: "ind_1" },
      focusMaterial: {
        kind: "indicator" as const,
        id: "ind_1",
        headline: "**203.0.113.50**",
        detail: "ip",
        referAs: "this IP (203.0.113.50)",
      },
    };
    const actions = parseIreWorkflowIntent(
      "add this indicator to IRE",
      ctx,
      buildAgentIreWorkspaceContext(defaultAnalystWorkspace())
    );
    expect(actions[0]?.kind).toBe("ire_add_entity");
    expect(actions[0]?.payload.entityId).toBe("ind_1");
    expect(actions[0]?.payload.entityKind).toBe("indicator");
  });

  it("is selected by the tool orchestrator ahead of bare navigation", () => {
    const plan = planAgentTools({
      question: 'create a note in IRE called "Ops"',
      context: ireContext("/dashboards"),
      indicators: [],
      ireWorkspace: buildAgentIreWorkspaceContext(defaultAnalystWorkspace()),
    });
    expect(plan.primaryToolId).toBe("ire_workspace");
    expect(plan.actions[0]?.kind).toBe("ire_create");
  });
});
