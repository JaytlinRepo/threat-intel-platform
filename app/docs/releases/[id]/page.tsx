import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReleasesBoard } from "@/components/docs/releases-board";
import { BRAND_NAME } from "@/lib/brand";
import {
  docsReleasePath,
  getDocsRelease,
  listDocsReleases,
} from "@/lib/docs/releases";
import { LOOKUP_PRODUCT_NAME } from "@/lib/lookup-product";
import { publicPageShareMetadata, shareMetadataBase } from "@/lib/share/metadata";

type ReleaseParams = { id: string };

export function generateStaticParams(): ReleaseParams[] {
  return listDocsReleases().map((release) => ({ id: release.id }));
}

export function generateMetadata({
  params,
}: {
  params: ReleaseParams;
}): Metadata {
  const release = getDocsRelease(params.id);
  if (!release) {
    return { title: `Releases · ${LOOKUP_PRODUCT_NAME} · ${BRAND_NAME}` };
  }
  const canonical = docsReleasePath(release);
  return {
    metadataBase: shareMetadataBase(),
    title: `${release.title} · Releases · ${BRAND_NAME}`,
    description: release.summary,
    ...publicPageShareMetadata(canonical, {
      title: release.title,
      description: release.summary,
      publishedTime: release.date,
    }),
  };
}

export default function DocsReleasePage({ params }: { params: ReleaseParams }) {
  const release = getDocsRelease(params.id);
  if (!release) notFound();
  return <ReleasesBoard selectedId={release.id} />;
}
