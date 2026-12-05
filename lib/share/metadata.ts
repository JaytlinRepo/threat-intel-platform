import type { Metadata } from "next";
import { BRAND_APP_URL, BRAND_NAME, BRAND_X_HANDLE } from "@/lib/brand-constants";
import { shareOgImageUrl } from "@/lib/share/share-urls";

export function publicPageShareMetadata(
  canonicalPath: string,
  fields: {
    title: string;
    description: string;
    publishedTime?: string;
  }
): Pick<Metadata, "alternates" | "openGraph" | "twitter"> {
  const ogImage = shareOgImageUrl(canonicalPath);
  return {
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "article",
      title: fields.title,
      description: fields.description,
      url: canonicalPath,
      siteName: BRAND_NAME,
      publishedTime: fields.publishedTime,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: `${BRAND_NAME} — ${fields.title}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: fields.title,
      description: fields.description,
      site: `@${BRAND_X_HANDLE}`,
      creator: `@${BRAND_X_HANDLE}`,
      images: [ogImage],
    },
  };
}

export function shareMetadataBase(): URL {
  return new URL(BRAND_APP_URL);
}
