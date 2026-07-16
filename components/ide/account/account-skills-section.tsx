"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, BookMarked, Plus, Settings2, Search, X } from "lucide-react";
import {
  ideAddSkillAction,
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

const inputClass =
  "w-full rounded-md border border-foreground/10 bg-foreground/[0.02] px-3 py-2 text-[13px] text-foreground placeholder:text-foreground/35 focus:outline-none focus:border-foreground/25";

type DirectoryTab = "catalog" | "installed";

export function AccountSkillsSection() {
  const [state, setState] = useState<SkillsState | null>(null);
  const [catalog, setCatalog] = useState<SkillCatalogEntry[]>([]);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<DirectoryTab>("catalog");
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [body, setBody] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const installedByCatalogId = useMemo(() => {
    const map = new Map<string, Skill>();
    for (const skill of state?.skills ?? []) {
      if (skill.catalogId) map.set(skill.catalogId, skill);
      map.set(skill.name, skill);
    }
    return map;
  }, [state?.skills]);

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter((entry) =>
      `${entry.name} ${entry.description} ${entry.publisher}`.toLowerCase().includes(q)
    );
  }, [catalog, query]);

  const filteredInstalled = useMemo(() => {
    const skills = state?.skills ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return skills;
    return skills.filter((skill) =>
      `${skill.name} ${skill.description}`.toLowerCase().includes(q)
    );
  }, [state?.skills, query]);

  async function install(entry: SkillCatalogEntry) {
    setBusyId(entry.id);
    setError(null);
    try {
      const result = await ideInstallCatalogSkillAction(entry.id);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setState(result.state);
      setTab("installed");
    } finally {
      setBusyId(null);
    }
  }

  async function addCustom() {
    setBusyId("custom");
    setError(null);
    try {
      const result = await ideAddSkillAction({ name, description, body });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setState(result.state);
      setName("");
      setDescription("");
      setBody("");
      setFormOpen(false);
      setTab("installed");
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

  if (state === null) {
    return (
      <div className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4">
        <div className="flex items-center gap-2 text-[13px] text-foreground/50">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading skills…
        </div>
      </div>
    );
  }

  return (
    <div
      id="skills-directory"
      className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4 scroll-mt-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BookMarked className="h-4 w-4 text-foreground/70" />
            <h2 className="text-[15px] font-medium text-foreground">Skills</h2>
          </div>
          <p className="mt-2 text-[13px] text-foreground/65">
            Install playbooks from the catalog or author a custom skill (
            <span className="font-mono text-[12px]">name</span> + when-to-use description +
            instructions). Separate from connectors — matched skills guide research only.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen((open) => !open)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-foreground/12 px-3 py-1.5 text-[12px] text-foreground/85 transition-colors hover:bg-foreground/[0.06]"
        >
          {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {formOpen ? "Cancel" : "New skill"}
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-foreground/40" />
          <input
            className={`${inputClass} pl-8`}
            placeholder="Search skills…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="flex rounded-md border border-foreground/10 p-0.5 text-[12px]">
          <button
            type="button"
            onClick={() => setTab("catalog")}
            className={
              tab === "catalog"
                ? "rounded bg-foreground/[0.08] px-2.5 py-1 text-foreground"
                : "px-2.5 py-1 text-foreground/55 hover:text-foreground/80"
            }
          >
            Catalog
          </button>
          <button
            type="button"
            onClick={() => setTab("installed")}
            className={
              tab === "installed"
                ? "rounded bg-foreground/[0.08] px-2.5 py-1 text-foreground"
                : "px-2.5 py-1 text-foreground/55 hover:text-foreground/80"
            }
          >
            Installed ({state.skills.length})
          </button>
        </div>
      </div>

      {formOpen ? (
        <div className="mt-4 space-y-2 rounded-lg border border-white/[0.08] bg-foreground/[0.02] p-3">
          <p className="text-[11px] uppercase tracking-wide text-foreground/45">
            Custom skill (SKILL.md)
          </p>
          <input
            className={inputClass}
            placeholder="name (e.g. phishing-triage)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
          <textarea
            className={`${inputClass} min-h-[64px] resize-y`}
            placeholder="description — what it does and when to use it"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <textarea
            className={`${inputClass} min-h-[120px] resize-y font-mono text-[12px]`}
            placeholder={"# Title\n\n## Steps\n1. …"}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          {error ? <p className="text-[12px] text-red-700 dark:text-red-300/80">{error}</p> : null}
          <button
            type="button"
            disabled={busyId === "custom" || !name.trim() || !description.trim() || !body.trim()}
            onClick={() => void addCustom()}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[12px] font-medium text-primary-foreground disabled:opacity-40"
          >
            {busyId === "custom" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Save skill
          </button>
        </div>
      ) : null}

      {tab === "catalog" ? (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {filteredCatalog.map((entry) => {
            const installed = installedByCatalogId.get(entry.id) ?? installedByCatalogId.get(entry.name);
            return (
              <li
                key={entry.id}
                className="flex flex-col rounded-lg border border-white/[0.08] bg-foreground/[0.02] p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-[13px] font-medium text-foreground">
                      {formatSkillSlashName(entry.name)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-foreground/45">{entry.publisher}</div>
                  </div>
                  {installed ? (
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-foreground/12 text-foreground/70">
                      <Settings2 className="h-3.5 w-3.5" />
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Install ${entry.name}`}
                      disabled={busyId === entry.id}
                      onClick={() => void install(entry)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-foreground/12 text-foreground/80 transition-colors hover:bg-foreground/[0.06] disabled:opacity-50"
                    >
                      {busyId === entry.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>
                <p className="mt-2 line-clamp-3 text-[12px] leading-snug text-foreground/60">
                  {entry.description}
                </p>
              </li>
            );
          })}
          {filteredCatalog.length === 0 ? (
            <li className="text-[13px] text-foreground/50">No catalog skills match.</li>
          ) : null}
        </ul>
      ) : (
        <ul className="mt-4 space-y-2">
          {filteredInstalled.map((skill) => (
            <li
              key={skill.id}
              className="rounded-lg border border-white/[0.08] bg-foreground/[0.02] px-3 py-2"
            >
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[13px] font-medium text-foreground">
                      {formatSkillSlashName(skill.name)}
                    </span>
                    <span className="rounded bg-foreground/[0.06] dark:bg-black/40 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-foreground/45">
                      {skill.origin}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-foreground/55">{skill.description}</p>
                </div>
                <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-foreground/60">
                  <input
                    type="checkbox"
                    checked={skill.enabled}
                    onChange={(e) => void toggle(skill, e.target.checked)}
                    className="accent-foreground"
                  />
                  {skill.enabled ? "On" : "Off"}
                </label>
                <button
                  type="button"
                  onClick={() => void remove(skill)}
                  className="shrink-0 rounded-md border border-foreground/10 px-2 py-1 text-[11px] text-foreground/55 hover:border-red-400/25 hover:text-red-700 dark:hover:text-red-300"
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
          {filteredInstalled.length === 0 ? (
            <li className="text-[13px] text-foreground/50">
              Nothing installed yet — add from Catalog or create a custom skill.
            </li>
          ) : null}
        </ul>
      )}

      {error && tab === "catalog" ? (
        <p className="mt-3 text-[12px] text-red-700 dark:text-red-300/80">{error}</p>
      ) : null}
    </div>
  );
}
