"use client";

import { useEffect } from "react";
import { AnalystDirectoryTree } from "@/components/analyst/analyst-directory-tree";
import { AnalystEditorTabs } from "@/components/analyst/analyst-editor-tabs";
import { AnalystNodeEditor } from "@/components/analyst/analyst-node-editor";
import {
  APP_META_LABEL,
  DASHBOARD_LEAD,
} from "@/components/dashboard/dashboard-typography";
import { useAnalystDirectoryStore, detachAnalystDirectoryCrossTabSync } from "@/lib/analyst-directory-store";
import { findAnalystNode } from "@/lib/analyst-workspace";
import { useStore } from "@/lib/store";
import { relativeTime } from "@/lib/utils";

export function AnalystWorkspacePanel() {
  const tenantId = useStore((s) => s.currentTenantId);
  const userId = useStore((s) => s.currentUserId);
  const workspace = useAnalystDirectoryStore((s) => s.workspace);
  const hydrated = useAnalystDirectoryStore((s) => s.hydrated);
  const persistError = useAnalystDirectoryStore((s) => s.persistError);
  const clearPersistError = useAnalystDirectoryStore((s) => s.clearPersistError);
  const hydrate = useAnalystDirectoryStore((s) => s.hydrate);
  const setSelected = useAnalystDirectoryStore((s) => s.setSelected);
  const closeTab = useAnalystDirectoryStore((s) => s.closeTab);
  const closeOtherTabs = useAnalystDirectoryStore((s) => s.closeOtherTabs);
  const rename = useAnalystDirectoryStore((s) => s.rename);
  const updateNode = useAnalystDirectoryStore((s) => s.updateNode);
  const remove = useAnalystDirectoryStore((s) => s.remove);
  const move = useAnalystDirectoryStore((s) => s.move);
  const createFolder = useAnalystDirectoryStore((s) => s.createFolder);
  const createContent = useAnalystDirectoryStore((s) => s.createContent);

  useEffect(() => {
    hydrate(tenantId, userId);
    return () => {
      detachAnalystDirectoryCrossTabSync();
    };
  }, [tenantId, userId, hydrate]);

  const selected = findAnalystNode(workspace, workspace.selectedId);
  const hasTabs = (workspace.openTabIds?.length ?? 0) > 0;

  return (
    <div className="flex h-full min-h-0 overflow-hidden bg-background">
      <aside className="flex w-[220px] shrink-0 flex-col border-r border-foreground/10 bg-background md:w-[260px]">
        <AnalystDirectoryTree
          workspace={workspace}
          onSelect={setSelected}
          onRename={rename}
          onDelete={remove}
          onMove={move}
          onCreateFolder={(parentId) => createFolder(parentId)}
          onCreateContent={(parentId, kind) => createContent(parentId, kind)}
        />
      </aside>

      <section className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background">
        <AnalystEditorTabs
          workspace={workspace}
          onSelect={setSelected}
          onClose={closeTab}
          onCloseOthers={closeOtherTabs}
        />

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {persistError ? (
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2">
              <p className="text-[13px] text-foreground/80">{persistError}</p>
              <button
                type="button"
                className="shrink-0 text-[12px] text-foreground/65 underline-offset-2 hover:underline"
                onClick={clearPersistError}
              >
                Dismiss
              </button>
            </div>
          ) : null}
          {!hydrated ? (
            <p className="px-4 py-6 text-[13px] text-foreground/65">Loading directory…</p>
          ) : !hasTabs || !selected ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
              <p className={DASHBOARD_LEAD}>
                {hasTabs ? "Select a tab" : "Open a file from the explorer"}
              </p>
              <p className="max-w-sm text-[13px] text-foreground/65">
                Click an item in the explorer to open a tab. Double-click a tab to close the
                others.
              </p>
            </div>
          ) : (
            <div className="flex h-full min-h-0 flex-col">
              <div className="flex shrink-0 items-center gap-2 border-b border-foreground/10 px-4 py-2">
                <span className={APP_META_LABEL}>{selected.kind}</span>
                <span className="text-foreground/55">·</span>
                <span className="text-[12px] text-foreground/65">
                  updated {relativeTime(workspace.updatedAt)}
                </span>
              </div>
              <div
                className={
                  selected.kind === "note"
                    ? "flex min-h-0 flex-1 flex-col overflow-hidden px-4 py-3 md:px-5 md:py-4"
                    : "min-h-0 flex-1 overflow-y-auto px-4 py-3 md:px-5 md:py-4"
                }
              >
                <div
                  className={
                    selected.kind === "note" ? "flex min-h-0 flex-1 flex-col" : undefined
                  }
                >
                  <AnalystNodeEditor
                    workspace={workspace}
                    node={selected}
                    onRename={(name) => rename(selected.id, name)}
                    onChange={(patch) => updateNode(selected.id, patch)}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
