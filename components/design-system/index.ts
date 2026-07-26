// design-system — flat primitives, no surface knowledge.
// Selection / chrome roles: docs/decisions.md §38 (universal UI vocabulary).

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
  BrandWashCard,
  BRAND_AMBIENT_WASH_STYLE,
  BRAND_CARD_WASH_STYLE,
  BRAND_CARD_WASH_BG_CLASS,
  BRAND_WASH_CARD_CLASS,
  BRAND_PANEL_CLASS,
  BRAND_PANEL_SOFT_CLASS,
  brandPanelClass,
  brandPanelSoftClass,
} from "./brand-surface";

export {
  LIQUID_GLASS_ITEM_CLASS,
  LIQUID_GLASS_ITEM_COMPACT_CLASS,
  LIQUID_GLASS_PILL_BG,
  LIQUID_GLASS_PILL_LABEL,
  LIQUID_GLASS_TRACK_CLASS,
  LiquidGlassTrack,
  liquidGlassItemLabelClass,
  useLiquidGlassPill,
} from "./liquid-glass-track";

export { GlassTabs } from "./glass-tabs";
export type { GlassTabItem } from "./glass-tabs";

export {
  SOFT_TAB_DETAIL_STRIP_CLASS,
  SOFT_TAB_ITEM_ACTIVE_CLASS,
  SOFT_TAB_ITEM_CLASS,
  SOFT_TAB_ITEM_DETAIL_ACTIVE_CLASS,
  SOFT_TAB_ITEM_DETAIL_CLASS,
  SOFT_TAB_ITEM_DETAIL_IDLE_CLASS,
  SOFT_TAB_ITEM_IDLE_CLASS,
  SOFT_TAB_STICKY_STRIP_CLASS,
  SOFT_TAB_STRIP_CLASS,
  softTabItemClass,
  softTabItemDetailClass,
} from "./soft-tabs";

export { KindMeta, KIND_META_CLASS } from "./kind-meta";

export {
  SEVERITY_TEXT_CLASS,
  SeverityScoreMeta,
  severityShortLabel,
  severityTextClass,
} from "./severity-text";

export {
  SESSION_TAB_ITEM_ACTIVE_CLASS,
  SESSION_TAB_ITEM_CLASS,
  SESSION_TAB_ITEM_IDLE_CLASS,
  SESSION_TAB_STRIP_CLASS,
  sessionTabItemClass,
} from "./session-tab-strip";

export {
  SEARCH_FIELD_CLASS,
  SEARCH_FIELD_CLEAR_CLASS,
  SEARCH_FIELD_COMPACT_CLASS,
  SEARCH_FIELD_ICON_CLASS,
  SEARCH_FIELD_ICON_COMPACT_CLASS,
  SEARCH_FIELD_INPUT_CLASS,
  SEARCH_FIELD_INPUT_COMPACT_CLASS,
  SEARCH_FIELD_KBD_CLASS,
  SEARCH_FIELD_PILL_SHELL_CLASS,
  SEARCH_FIELD_SHELL_CLASS,
  SEARCH_FIELD_SHELL_COMPACT_CLASS,
  searchFieldClass,
  searchFieldShellClass,
} from "./search-field";

export {
  LIST_EMPTY_CLASS,
  LIST_ROW_ACTIVE_CLASS,
  LIST_ROW_CLASS,
  LIST_ROW_IDLE_CLASS,
  LIST_ROW_REMOVE_CLASS,
  LIST_STACK_CLASS,
  listRowClass,
} from "./list-row";

export {
  SURFACE_CANVAS_CLASS,
  SURFACE_CARD_CLASS,
  SURFACE_CARD_MUTED_CLASS,
  SURFACE_DIVIDER_CLASS,
  SURFACE_MODAL_CLASS,
  SURFACE_RAIL_CLASS,
  SURFACE_STICKY_CHROME_CLASS,
  SURFACE_WELL_CLASS,
  surfaceCardClass,
  surfaceCardMutedClass,
} from "./surface";
