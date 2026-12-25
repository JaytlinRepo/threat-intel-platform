import type { Metadata } from "next";
import { ReleasesBoard } from "@/components/docs/releases-board";
import { BRAND_NAME } from "@/lib/brand";
import { publicPageShareMetadata, shareMetadataBase } from "@/lib/share/metadata";
import { LOOKUP_PRODUCT_NAME } from "@/lib/lookup-product";

const RELEASES_DESCRIPTION = `What's new in ${BRAND_NAME} ${LOOKUP_PRODUCT_NAME} — shipped features and product changes.`;

export const metadata: Metadata = {
  metadataBase: shareMetadataBase(),
  title: `Releases · ${LOOKUP_PRODUCT_NAME} · ${BRAND_NAME}`,
  description: RELEASES_DESCRIPTION,
  ...publicPageShareMetadata("/docs/releases", {
    title: `Releases · ${LOOKUP_PRODUCT_NAME}`,
    description: RELEASES_DESCRIPTION,
  }),
};

export default function DocsReleasesPage() {
  return <ReleasesBoard />;
}
