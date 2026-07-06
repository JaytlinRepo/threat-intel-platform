/** Skip Azure LLM brief synthesis locally — instant deterministic briefs (~45s saved). */
export function isIdeBriefDeterministicOnly(): boolean {
  return process.env.IDE_BRIEF_DETERMINISTIC_ONLY === "1";
}
