-- Class A public IOC corpora (decisions.md §37) — tenant-agnostic membership
-- indexes for corpus-first enrichment with live fallback.

CREATE TABLE "PlatformCorpusSnapshot" (
    "corpusId" TEXT NOT NULL,
    "snapshottedAt" TIMESTAMP(3) NOT NULL,
    "memberCount" INTEGER NOT NULL DEFAULT 0,
    "sourceUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ready',
    "error" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformCorpusSnapshot_pkey" PRIMARY KEY ("corpusId")
);

CREATE TABLE "PlatformCorpusMember" (
    "id" TEXT NOT NULL,
    "corpusId" TEXT NOT NULL,
    "valueKind" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "firstSeen" TIMESTAMP(3),
    "metadata" JSONB,
    "snapshottedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformCorpusMember_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PlatformCorpusMember_corpusId_valueKind_value_key"
  ON "PlatformCorpusMember"("corpusId", "valueKind", "value");

CREATE INDEX "PlatformCorpusMember_corpusId_value_idx"
  ON "PlatformCorpusMember"("corpusId", "value");

CREATE INDEX "PlatformCorpusMember_valueKind_value_idx"
  ON "PlatformCorpusMember"("valueKind", "value");
