// Intelligence requirement authoring helpers.

import type { IntelligenceRequirement } from "./types";

let irCounter = 0;

export function newIntelligenceRequirementId(): string {
  irCounter += 1;
  return `ir_custom_${irCounter.toString(36)}`;
}

export interface IntelligenceRequirementInput {
  pir: string;
  description: string;
  priority: IntelligenceRequirement["priority"];
  owner: string;
  active?: boolean;
  matchRule?: IntelligenceRequirement["matchRule"];
}

export function buildIntelligenceRequirement(
  input: IntelligenceRequirementInput
): IntelligenceRequirement {
  return {
    id: newIntelligenceRequirementId(),
    pir: input.pir.trim(),
    description: input.description.trim(),
    priority: input.priority,
    owner: input.owner,
    active: input.active ?? true,
    matchRule: input.matchRule,
  };
}

export function validateIntelligenceRequirementInput(
  input: IntelligenceRequirementInput
): string | null {
  if (!input.pir.trim()) return "Title is required.";
  if (!input.description.trim()) return "Description is required.";
  if (!input.owner) return "Owner is required.";
  return null;
}
