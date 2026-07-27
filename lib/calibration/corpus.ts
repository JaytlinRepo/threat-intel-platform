// Full hybrid calibration corpus — synthetic core + seed anchors + live snapshot.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildResearchAnchorCases } from "./research-anchors";
import { buildSeedAnchorCases } from "./seed-anchors";
import { buildSyntheticCalibrationCorpus } from "./synthetic-corpus";
import type { CalibrationCase } from "./types";

const LIVE_SNAPSHOT_PATH = resolve(
  process.cwd(),
  "lib/calibration/live-corpus.snapshot.json"
);

export function loadLiveSnapshotCases(): CalibrationCase[] {
  try {
    const raw = readFileSync(LIVE_SNAPSHOT_PATH, "utf8");
    const parsed = JSON.parse(raw) as { cases: CalibrationCase[] };
    // The committed snapshot predates labelProvenance; its labels were written by
    // buildLiveCalibrationCases (rubric on fixture evidence). Stamp explicitly so
    // every case in the gate carries an honest provenance rather than defaulting.
    return (parsed.cases ?? []).map((c) => ({
      ...c,
      labelProvenance: c.labelProvenance ?? "rubric",
    }));
  } catch {
    return [];
  }
}

/** ~500-case hybrid corpus for calibration and regression tests. */
export function buildCalibrationCorpus(): CalibrationCase[] {
  const synthetic = buildSyntheticCalibrationCorpus();
  const seed = buildSeedAnchorCases();
  const live = loadLiveSnapshotCases();
  const byId = new Map<string, CalibrationCase>();

  for (const calibrationCase of [...synthetic, ...seed, ...live, ...buildResearchAnchorCases()]) {
    byId.set(calibrationCase.id, calibrationCase);
  }

  return Array.from(byId.values());
}

export function corpusSummary(): {
  synthetic: number;
  seed: number;
  live: number;
  research: number;
  total: number;
} {
  const synthetic = buildSyntheticCalibrationCorpus().length;
  const seed = buildSeedAnchorCases().length;
  const live = loadLiveSnapshotCases().length;
  const research = buildResearchAnchorCases().length;
  return {
    synthetic,
    seed,
    live,
    research,
    total: synthetic + seed + live + research,
  };
}
