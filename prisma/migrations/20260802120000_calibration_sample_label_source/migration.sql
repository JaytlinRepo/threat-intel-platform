-- ModelCalibrationSample: add `labelSource` provenance so analyst-recorded
-- dispositions can enter the calibration corpus WITHOUT blending into the
-- oracle-reveal stream.
--
-- "oracle"  = a held-out authority feed revealed truth at T+N (delayed, objective).
-- "analyst" = a human recorded a disposition on a Lookup (immediate, judgment-based).
--
-- Two epistemic classes that must stay separable — the calibration reader opts in
-- per source (default: oracle-only), so adding analyst rows never silently changes
-- existing global calibration. Existing rows are all oracle reveals, so the NOT NULL
-- DEFAULT 'oracle' backfills them correctly. See docs/decisions.md.

ALTER TABLE "ModelCalibrationSample" ADD COLUMN "labelSource" TEXT NOT NULL DEFAULT 'oracle';

CREATE INDEX "ModelCalibrationSample_labelSource_idx" ON "ModelCalibrationSample"("labelSource");
