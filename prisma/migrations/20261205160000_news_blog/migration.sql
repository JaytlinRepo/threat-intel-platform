-- Public News Blog (Intellescope marketing). Platform-global: do NOT add
-- tenant row-level security. /news has no tenant context.

ALTER TABLE "User" ADD COLUMN "canPublishBlog" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "BlogPost" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "dek" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL,
    "coverAssetId" TEXT,
    "authorUserId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BlogPost_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BlogPost_slug_key" ON "BlogPost"("slug");
CREATE INDEX "BlogPost_publishedAt_idx" ON "BlogPost"("publishedAt");
CREATE INDEX "BlogPost_authorUserId_idx" ON "BlogPost"("authorUserId");

CREATE TABLE "BlogAsset" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "alt" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BlogAsset_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BlogAsset_postId_idx" ON "BlogAsset"("postId");

ALTER TABLE "BlogAsset" ADD CONSTRAINT "BlogAsset_postId_fkey" FOREIGN KEY ("postId") REFERENCES "BlogPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;
