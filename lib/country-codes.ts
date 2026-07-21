/** Resolve ISO 3166-1 alpha-2 codes to English country names. */

const regionDisplayNames = new Intl.DisplayNames(["en"], { type: "region" });

export function countryNameFromCode(code: string | undefined): string | undefined {
  if (!code) return undefined;
  const cc = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return undefined;

  try {
    const name = regionDisplayNames.of(cc);
    if (!name || name === cc) return undefined;
    return name;
  } catch {
    return undefined;
  }
}

/** e.g. "Russia · RU" — full name plus abbreviation when a code is known. */
export function formatCountryLabel(
  code: string | undefined,
  name?: string | undefined
): string | undefined {
  const codeUpper = code?.trim().toUpperCase();
  const resolvedName = name?.trim() || (codeUpper ? countryNameFromCode(codeUpper) : undefined);

  if (resolvedName && codeUpper) return `${resolvedName} · ${codeUpper}`;
  if (resolvedName) return resolvedName;
  if (codeUpper) {
    const lookedUp = countryNameFromCode(codeUpper);
    return lookedUp ? `${lookedUp} · ${codeUpper}` : codeUpper;
  }
  return undefined;
}
