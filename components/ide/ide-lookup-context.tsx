"use client";

import { createContext, useContext } from "react";
import type { ideCompareAction } from "@/lib/ide/actions";
import type { CveDossier } from "@/lib/ide/cve-dossier";
import type { MalwareDossier } from "@/lib/ide/malware-dossier";
import type { ThreatActorDossier } from "@/lib/ide/threat-actor-dossier";
import type { IdeBulkLookupRow } from "@/lib/ide/bulk-lookup";
import type { IdeHistoryEntry } from "@/lib/ide/history-entry";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";

export type CompareResult = Awaited<ReturnType<typeof ideCompareAction>>;
export type BulkResult = IdeBulkLookupRow;

export type BulkHistoryEntry = {
  id: string;
  createdAt: string;
  title: string;
  customTitle?: string;
  results: BulkResult[];
  succeeded: number;
  failed: number;
};

export type WorkspaceTab =
  | {
      id: string;
      kind: "lookup";
      sessionId: string;
      title: string;
      session: LookupSessionWithVerdict;
    }
  | { id: string; kind: "compare"; title: string; result: CompareResult }
  | { id: string; kind: "bulk"; title: string; customTitle?: string; results: BulkResult[] }
  | {
      id: string;
      kind: "cve";
      sessionId: string;
      title: string;
      dossier: CveDossier;
    }
  | {
      id: string;
      kind: "malware";
      sessionId: string | null;
      title: string;
      dossier: MalwareDossier;
    }
  | {
      id: string;
      kind: "actor";
      sessionId: string | null;
      title: string;
      dossier: ThreatActorDossier;
    };

export type BulkCollectionMutationResult =
  | { ok: true }
  | { ok: false; message: string };

/** Shared lookup state so the top-nav search and the workspace body stay in sync. */
export interface IdeLookupContextValue {
  runLookup: (raw: string) => Promise<void>;
  /** Bulk list (paste or upload). Results are not saved. */
  runBulkList: (values: string[]) => Promise<void>;
  reportError: (message: string) => void;
  runCompare: (left: string, right: string) => Promise<void>;
  busy: boolean;
  /** What kind of work is in flight — drives loading chrome. */
  busyKind: "lookup" | "bulk" | null;
  /** Value of the single lookup in flight — drives progress chrome. */
  pendingLookupValue: string | null;
  error: string | null;
  /** History sidebar load failure — separate from lookup errors. */
  historyError: string | null;
  clearError: () => void;
  bulkAllowed: boolean;
  compareAllowed: boolean;
  /** Shared Usage / lookups pool exhausted for the UTC day. */
  usageExhausted: boolean;
  /** Manual refresh allowance exhausted (or Free = 0). */
  refreshExhausted: boolean;
  /** Report allowance exhausted. */
  reportExhausted: boolean;
  /** Reload usage meters after a billable action. */
  refreshUsage: () => Promise<void>;
  initialCompareOpen: boolean;
  history: IdeHistoryEntry[];
  /** Saved bulk indicator collections (persisted per user). */
  collections: BulkHistoryEntry[];
  tabs: WorkspaceTab[];
  activeId: string | null;
  /** True while a deep-linked/refreshed session is loading, before its tab exists. */
  hydrating: boolean;
  activateTab: (id: string) => void;
  closeTab: (id: string) => void;
  openHistoryEntry: (entry: IdeHistoryEntry) => Promise<void>;
  /** Open a CVE dossier tab from search, history, or an indicator pivot. */
  openCveDossier: (cveId: string) => Promise<void>;
  /** Open a malware-family dossier tab from search or an indicator pivot. */
  openMalwareDossier: (query: string) => Promise<void>;
  /** Open a threat-actor dossier tab from search or an indicator pivot. */
  openThreatActorDossier: (query: string) => Promise<void>;
  refreshSessionEnrichment: (sessionId: string) => Promise<void>;
  openBulkHistory: (entryId: string) => void;
  removeFromHistory: (entry: IdeHistoryEntry) => Promise<void>;
  removeCollection: (entryId: string) => void;
  addToBulkCollection: (tabId: string, raw: string) => Promise<BulkCollectionMutationResult>;
  renameBulkCollection: (tabId: string, title: string) => void;
  showHome: () => void;
}

const IdeLookupContext = createContext<IdeLookupContextValue | null>(null);

export const IdeLookupContextProvider = IdeLookupContext.Provider;

export function useIdeLookup(): IdeLookupContextValue | null {
  return useContext(IdeLookupContext);
}
