// design-system — flat primitives, no surface knowledge.
// See docs/ui-vocabulary.md for the primitive definition and migration rules.

export { CompletenessGauge } from "./completeness-gauge";
export type { CompletenessGaugeSize } from "./completeness-gauge";

export { ScoreChip } from "./score-chip";
export type { ScoreChipVariant, ScoreSeverity } from "./score-chip";

export { SourcePill } from "./source-pill";
export type { SourcePillVariant, SourceCategoryKind } from "./source-pill";

export { RelationshipLine } from "./relationship-line";
export type {
  RelationshipKind,
  RelationshipEntityKind,
  RelationshipLineVariant,
} from "./relationship-line";

export { ParticleGlobe } from "./particle-globe";

export { Sparkline } from "./sparkline";

export {
  BrandAmbientWash,
  BRAND_AMBIENT_WASH_STYLE,
  BRAND_PANEL_CLASS,
  BRAND_PANEL_SOFT_CLASS,
  brandPanelClass,
  brandPanelSoftClass,
} from "./brand-surface";
