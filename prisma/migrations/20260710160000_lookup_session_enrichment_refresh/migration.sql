-- Track manual enrichment refresh cooldown per lookup session.

ALTER TABLE "LookupSession" ADD COLUMN "lastManualEnrichmentAt" TIMESTAMP(3);
