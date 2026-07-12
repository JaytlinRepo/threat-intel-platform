import type { Campaign, Disposition, Source, ThreatGroup } from "@/lib/types";

export interface ApiSourceSummary {
  id: string;
  name: string;
  category: string;
  reliability: number;
  independentDimension: string;
  description: string;
}

export interface ApiThreatGroupSummary {
  id: string;
  canonicalName: string;
  aliases: string[];
  motivation: string;
  origin: string;
  active: boolean;
  attackTechniques: string[];
}

export interface ApiCampaignSummary {
  id: string;
  name: string;
  threatGroupId?: string;
  startedAt: string;
  endedAt?: string;
  summary: string;
}

export interface ApiDispositionSummary {
  id: string;
  indicatorId: string;
  controlId: string;
  controlKind: string;
  deployedAt: string;
  outcome: string;
  bypassCause?: string;
  analystConfirmed: boolean;
  encounterCount: number;
  blockCount: number;
  lastEncounterAt?: string;
}

export function toApiSourceSummary(source: Source): ApiSourceSummary {
  return {
    id: source.id,
    name: source.name,
    category: source.category,
    reliability: source.reliability,
    independentDimension: source.independentDimension,
    description: source.description,
  };
}

export function toApiThreatGroupSummary(group: ThreatGroup): ApiThreatGroupSummary {
  return {
    id: group.id,
    canonicalName: group.canonicalName,
    aliases: group.aliases,
    motivation: group.motivation,
    origin: group.origin,
    active: group.active,
    attackTechniques: group.attackTechniques ?? [],
  };
}

export function toApiCampaignSummary(campaign: Campaign): ApiCampaignSummary {
  return {
    id: campaign.id,
    name: campaign.name,
    threatGroupId: campaign.threatGroupId,
    startedAt: campaign.startedAt,
    endedAt: campaign.endedAt,
    summary: campaign.summary,
  };
}

export function toApiDispositionSummary(disposition: Disposition): ApiDispositionSummary {
  return {
    id: disposition.id,
    indicatorId: disposition.indicatorId,
    controlId: disposition.controlId,
    controlKind: disposition.controlKind,
    deployedAt: disposition.deployedAt,
    outcome: disposition.outcome,
    bypassCause: disposition.bypassCause,
    analystConfirmed: disposition.analystConfirmed,
    encounterCount: disposition.encounterCount,
    blockCount: disposition.blockCount,
    lastEncounterAt: disposition.lastEncounterAt,
  };
}
