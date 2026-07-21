"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  BarChart3,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  ListTree,
  Link2,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  FolderPlus,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { APP_META_LABEL } from "@/components/dashboard/dashboard-typography";
import {
  ANALYST_ENTITY_KIND_LABEL,
  childrenOf,
  type AnalystNode,
  type AnalystNodeKind,
  type AnalystWorkspace,
} from "@/lib/analyst-workspace";
import { cn } from "@/lib/utils";

function NodeIcon({ node, open }: { node: AnalystNode; open?: boolean }) {
  const className = "h-3.5 w-3.5 shrink-0 text-foreground/65";
  if (node.kind === "folder") {
    return open ? <FolderOpen className={className} /> : <Folder className={className} />;
  }
  if (node.kind === "note") return <FileText className={className} />;
  if (node.kind === "attributes") return <ListTree className={className} />;
  if (node.kind === "chart") return <BarChart3 className={className} />;
  return <Link2 className={className} />;
}

export function AnalystDirectoryTree({
  workspace,
  onSelect,
  onRename,
  onDelete,
  onCreateFolder,
  onCreateContent,
  onMove,
}: {
  workspace: AnalystWorkspace;
  onSelect: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onCreateFolder: (parentId: string | null) => void;
  onCreateContent: (
    parentId: string | null,
    kind: Exclude<AnalystNodeKind, "folder" | "entity">
  ) => void;
  onMove: (nodeId: string, parentId: string | null) => void;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    folder_inbox: true,
    folder_investigations: true,
  });
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  const folders = useMemo(
    () => workspace.nodes.filter((node) => node.kind === "folder"),
    [workspace.nodes]
  );

  function toggle(id: string) {
    setExpanded((current) => ({ ...current, [id]: !current[id] }));
  }

  function startRename(node: AnalystNode) {
    setRenamingId(node.id);
    setRenameDraft(node.name);
  }

  function commitRename() {
    if (!renamingId) return;
    onRename(renamingId, renameDraft);
    setRenamingId(null);
  }

  function renderNodes(parentId: string | null, depth: number): ReactNode {
    return childrenOf(workspace.nodes, parentId).map((node) => {
      const isFolder = node.kind === "folder";
      const isOpen = expanded[node.id] ?? depth < 1;
      const selected = workspace.selectedId === node.id;
      return (
        <div key={node.id}>
          <div
            className={cn(
              "group flex items-center gap-0.5 pr-1 text-[13px]",
              selected
                ? "bg-foreground/[0.08] text-foreground"
                : "text-foreground/70 hover:bg-foreground/[0.04]"
            )}
            style={{ paddingLeft: 6 + depth * 12 }}
          >
            <button
              type="button"
              className="flex h-7 w-5 shrink-0 items-center justify-center text-foreground/65"
              onClick={() => (isFolder ? toggle(node.id) : onSelect(node.id))}
              aria-label={isFolder ? (isOpen ? "Collapse" : "Expand") : "Select"}
            >
              {isFolder ? (
                isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )
              ) : (
                <span className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left"
              onClick={() => {
                onSelect(node.id);
                if (isFolder) setExpanded((c) => ({ ...c, [node.id]: true }));
              }}
              onDoubleClick={() => startRename(node)}
            >
              <NodeIcon node={node} open={isOpen} />
              {renamingId === node.id ? (
                <input
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={commitRename}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitRename();
                    }
                    if (e.key === "Escape") {
                      e.preventDefault();
                      setRenamingId(null);
                    }
                  }}
                  className="h-7 min-w-0 flex-1 rounded-md border border-foreground/10 bg-background px-1.5 text-[13px] text-foreground"
                />
              ) : (
                <span className="min-w-0 truncate">
                  {node.name}
                  {node.kind === "entity" && node.entity && (
                    <span className="ml-1 text-[11px] uppercase tracking-[0.12em] text-foreground/65">
                      {ANALYST_ENTITY_KIND_LABEL[node.entity.entityKind]}
                    </span>
                  )}
                </span>
              )}
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="rounded-md p-1 text-foreground/65 opacity-0 hover:bg-foreground/[0.06] hover:text-foreground group-hover:opacity-100 data-[state=open]:opacity-100"
                  aria-label="Node actions"
                >
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48">
                <DropdownMenuItem onClick={() => startRename(node)}>
                  <Pencil className="mr-2 h-3.5 w-3.5" />
                  Rename
                </DropdownMenuItem>
                {isFolder && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => onCreateFolder(node.id)}>
                      <Folder className="mr-2 h-3.5 w-3.5" />
                      New folder
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onCreateContent(node.id, "note")}>
                      <FileText className="mr-2 h-3.5 w-3.5" />
                      New note
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onCreateContent(node.id, "attributes")}>
                      <ListTree className="mr-2 h-3.5 w-3.5" />
                      New attributes
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onCreateContent(node.id, "chart")}>
                      <BarChart3 className="mr-2 h-3.5 w-3.5" />
                      New chart
                    </DropdownMenuItem>
                  </>
                )}
                {folders.length > 0 && node.kind !== "folder" && (
                  <>
                    <DropdownMenuSeparator />
                    {folders
                      .filter((folder) => folder.id !== node.parentId)
                      .map((folder) => (
                        <DropdownMenuItem
                          key={folder.id}
                          onClick={() => onMove(node.id, folder.id)}
                        >
                          Move to {folder.name}
                        </DropdownMenuItem>
                      ))}
                    {node.parentId !== null && (
                      <DropdownMenuItem onClick={() => onMove(node.id, null)}>
                        Move to root
                      </DropdownMenuItem>
                    )}
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-red-700 focus:text-red-700 dark:text-red-300"
                  onClick={() => onDelete(node.id)}
                >
                  <Trash2 className="mr-2 h-3.5 w-3.5" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          {isFolder && isOpen && renderNodes(node.id, depth + 1)}
        </div>
      );
    });
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-foreground/10 px-2.5">
        <div className={APP_META_LABEL}>Explorer</div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[12px] text-foreground/65 hover:bg-foreground/[0.06] hover:text-foreground"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem onClick={() => onCreateFolder(null)}>
              <FolderPlus className="mr-2 h-3.5 w-3.5" />
              Folder
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onCreateContent(null, "note")}>
              <FileText className="mr-2 h-3.5 w-3.5" />
              Note
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onCreateContent(null, "attributes")}>
              <ListTree className="mr-2 h-3.5 w-3.5" />
              Attributes
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onCreateContent(null, "chart")}>
              <BarChart3 className="mr-2 h-3.5 w-3.5" />
              Chart
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto py-1">{renderNodes(null, 0)}</div>
    </div>
  );
}
