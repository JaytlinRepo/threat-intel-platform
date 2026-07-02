import { BRAND_NAME } from "@/lib/brand";

export const TAXII_API_ROOT = "/api/taxii2/2.1";
export const TAXII_COLLECTION_ID = "indicators";
export const TAXII_COLLECTION_TITLE = `${BRAND_NAME} Indicators`;
export const TAXII_COLLECTION_DESCRIPTION =
  "Published threat indicators with platform verdict scores and TLP markings.";

export function taxiiDiscoveryDocument(origin: string) {
  return {
    title: `${BRAND_NAME} TAXII Server`,
    description: "Read-only TAXII 2.1 endpoint for tenant-scoped indicators.",
    default: `${origin}${TAXII_API_ROOT}/`,
    api_roots: [`${origin}${TAXII_API_ROOT}/`],
  };
}

export function taxiiApiRootDocument(origin: string) {
  return {
    title: `${BRAND_NAME} TAXII API Root`,
    versions: ["taxii-2.1"],
    max_content_length: 10_485_760,
    custom_properties: {},
    collections_url: `${origin}${TAXII_API_ROOT}/collections/`,
  };
}

export function taxiiCollectionsDocument(origin: string) {
  return {
    collections: [
      {
        id: TAXII_COLLECTION_ID,
        title: TAXII_COLLECTION_TITLE,
        description: TAXII_COLLECTION_DESCRIPTION,
        can_read: true,
        can_write: false,
        media_types: ["application/stix+json;version=2.1"],
      },
    ],
  };
}
