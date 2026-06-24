import type { ContextLink } from "./indicator-open-context";

const ASSOCIATION_LINK_KINDS = new Set<ContextLink["kind"]>([
  "threat_group",
  "campaign",
  "cluster",
]);

/** Platform links that belong on the Associations tab, not the intel brief. */
export function isAssociationPlatformLink(link: ContextLink): boolean {
  return ASSOCIATION_LINK_KINDS.has(link.kind);
}

export function associationPlatformLinks(links: ContextLink[]): ContextLink[] {
  return links.filter(isAssociationPlatformLink);
}

export function nonAssociationPlatformLinks(links: ContextLink[]): ContextLink[] {
  return links.filter((link) => !isAssociationPlatformLink(link));
}
