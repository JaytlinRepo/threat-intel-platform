// Workbench preview — sample indicators, cases, watchlists, dispositions, and
// search presets so /workbench is explorable on a fresh tenant without loading
// the full demo dataset.

import { INTELLIGENCE_PREVIEW, isIntelligenceSurfaceEmpty } from "./intelligence-preview";
import {
  seedCases,
  seedDispositions,
  seedEvents,
  seedSavedSearches,
  seedWatchlists,
} from "./seed";
import type {
  Campaign,
  Case,
  ClusterDefinition,
  Disposition,
  Evidence,
  Indicator,
  IntelligenceRequirement,
  PlatformEvent,
  SavedSearch,
  ThreatGroup,
  Watchlist,
} from "./types";

export interface WorkbenchPreviewPatch {
  threatGroups?: ThreatGroup[];
  campaigns?: Campaign[];
  indicators?: Indicator[];
  evidence?: Evidence[];
  intelligenceRequirements?: IntelligenceRequirement[];
  clusterDefinitions?: ClusterDefinition[];
  cases?: Case[];
  watchlists?: Watchlist[];
  dispositions?: Disposition[];
  events?: PlatformEvent[];
  savedSearches?: SavedSearch[];
}

export type WorkbenchSnapshot = {
  threatGroups: unknown[];
  indicators: unknown[];
  cases: unknown[];
  watchlists: unknown[];
  dispositions: unknown[];
  events: unknown[];
  savedSearches: unknown[];
};

/** Build a partial patch — only fills slices that are still empty. */
export function workbenchPreviewPatch(snapshot: WorkbenchSnapshot): WorkbenchPreviewPatch | null {
  const patch: WorkbenchPreviewPatch = {};

  if (isIntelligenceSurfaceEmpty(snapshot)) {
    Object.assign(patch, INTELLIGENCE_PREVIEW);
  }
  if (snapshot.cases.length === 0) patch.cases = seedCases;
  if (snapshot.watchlists.length === 0) patch.watchlists = seedWatchlists;
  if (snapshot.dispositions.length === 0) patch.dispositions = seedDispositions;
  if (snapshot.events.length === 0) patch.events = seedEvents;
  if (snapshot.savedSearches.length === 0) patch.savedSearches = seedSavedSearches;

  return Object.keys(patch).length > 0 ? patch : null;
}

export function seedsIntelligenceFromWorkbench(patch: WorkbenchPreviewPatch): boolean {
  return patch.indicators !== undefined || patch.threatGroups !== undefined;
}
