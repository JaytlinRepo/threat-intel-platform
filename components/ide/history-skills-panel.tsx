"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookMarked, Loader2, Plus, Settings2, Search } from "lucide-react";
import {
  ideGetSkillsAction,
  ideInstallCatalogSkillAction,
  ideListSkillCatalogAction,
  ideRemoveSkillAction,
  ideToggleSkillAction,
} from "@/lib/ide/skill-actions";
import type { SkillCatalogEntry } from "@/lib/ide/skill-catalog";
import {
  formatSkillSlashName,
  type Skill,
  type SkillsState,
} from "@/lib/ide/skill-model";
import {
  SEARCH_FIELD_ICON_COMPACT_CLASS,
  SEARCH_FIELD_INPUT_COMPACT_CLASS,
  SEARCH_FIELD_SHELL_COMPACT_CLASS,
} from "@/components/design-system";
import { cn } from "@/lib/utils";

/** Full-rail Skills directory (replaces History when selected). */
export function HistorySkillsPanel() {
  const [state, setState] = useState<SkillsState | null>(null);
  const [catalog, setCatalog] = useState<SkillCatalogEntry[]>([]);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [skillsState, catalogEntries] = await Promise.all([
        ideGetSkillsAction(),
        ideListSkillCatalogAction(""),
      ]);
      setState(skillsState);
      setCatalog(catalogEntries);
    } catch {
      setState({ connected: false, skills: [] });
      setCatalog([]);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const installedIds = useMemo(() => {
    const set = new Set<string>();
    for (const skill of state?.skills ?? []) {
      if (skill.catalogId) set.add(skill.catalogId);
      set.add(skill.name);
    }
    return set;
  }, [state?.skills]);

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter((entry) =>
      `${entry.name} ${entry.description}`.toLowerCase().includes(q)
    );
  }, [catalog, query]);

  async function install(entry: SkillCatalogEntry) {
    setBusyId(entry.id);
    try {
      const result = await ideInstallCatalogSkillAction(entry.id);
      if (result.ok) setState(result.state);
    } finally {
      setBusyId(null);
    }
  }

  async function remove(skill: Skill) {
    setState((prev) =>
      prev ? { ...prev, skills: prev.skills.filter((row) => row.id !== skill.id) } : prev
    );
    await ideRemoveSkillAction(skill.id).then(setState).catch(() => undefined);
  }

  async function toggle(skill: Skill, enabled: boolean) {
    setState((prev) =>
      prev
        ? {
            ...prev,
            skills: prev.skills.map((row) =>
              row.id === skill.id ? { ...row, enabled } : row
            ),
          }
        : prev
    );
    await ideToggleSkillAction(skill.id, enabled).then(setState).catch(() => undefined);
  }

  if (!ready || state === null) {
    return (
      <div className="flex items-center gap-2 px-1 text-[12px] text-foreground/50">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className={cn(SEARCH_FIELD_SHELL_COMPACT_CLASS, "shrink-0")}>
        <Search className={SEARCH_FIELD_ICON_COMPACT_CLASS} aria-hidden />
        <input
          className={SEARCH_FIELD_INPUT_COMPACT_CLASS}
          placeholder="Search skills…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {(state.skills.length > 0) && (
        <div className="shrink-0 px-1">
          <div className="mb-1 text-[10px] uppercase tracking-[0.14em] text-foreground/45">
            Installed
          </div>
          <ul className="space-y-1">
            {state.skills.map((skill) => (
              <li
                key={skill.id}
                className="group rounded-md border border-white/[0.06] bg-foreground/[0.02] px-2 py-1.5"
              >
                <div className="flex items-start gap-1">
                  <BookMarked className="mt-0.5 h-3 w-3 shrink-0 text-foreground/45" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-[11px] font-medium text-foreground">
                      {formatSkillSlashName(skill.name)}
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[10px] text-foreground/45">
                      {skill.description}
                    </div>
                  </div>
                  <label className="flex shrink-0 items-center">
                    <input
                      type="checkbox"
                      checked={skill.enabled}
                      onChange={(e) => void toggle(skill, e.target.checked)}
                      className="accent-foreground"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void remove(skill)}
                    className="shrink-0 text-[10px] text-foreground/40 opacity-0 hover:text-red-700 dark:hover:text-red-300 group-hover:opacity-100"
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-0 shrink-0 px-1 text-[10px] uppercase tracking-[0.14em] text-foreground/45">
        Catalog
      </div>
      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto px-1">
        {filteredCatalog.map((entry) => {
          const installed = installedIds.has(entry.id) || installedIds.has(entry.name);
          return (
            <li
              key={entry.id}
              className="rounded-md border border-white/[0.06] bg-foreground/[0.02] px-2 py-1.5"
            >
              <div className="flex items-start gap-1">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-mono text-[11px] font-medium text-foreground">
                    {formatSkillSlashName(entry.name)}
                  </div>
                  <div className="mt-0.5 line-clamp-2 text-[10px] text-foreground/45">
                    {entry.description}
                  </div>
                </div>
                {installed ? (
                  <span className="shrink-0 text-foreground/45">
                    <Settings2 className="h-3 w-3" />
                  </span>
                ) : (
                  <button
                    type="button"
                    aria-label={`Install ${entry.name}`}
                    disabled={busyId === entry.id}
                    onClick={() => void install(entry)}
                    className="shrink-0 rounded p-0.5 text-foreground/70 hover:bg-foreground/[0.06]"
                  >
                    {busyId === entry.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Plus className="h-3 w-3" />
                    )}
                  </button>
                )}
              </div>
            </li>
          );
        })}
        {filteredCatalog.length === 0 ? (
          <li className="py-1.5 text-[12px] text-foreground/45">No matches.</li>
        ) : null}
      </ul>

      <Link
        href="/lookup/account/connections?section=skills"
        className="shrink-0 px-1 text-[11px] text-foreground/55 underline-offset-2 hover:text-foreground/80 hover:underline"
      >
        Full directory & custom skills
      </Link>
    </div>
  );
}
