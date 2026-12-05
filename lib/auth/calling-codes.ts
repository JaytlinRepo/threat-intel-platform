/** ITU calling codes for Lookup phone capture. Label by country name, not dial digits. */

export interface CallingCode {
  iso: string;
  name: string;
  dial: string;
  nationalLength: number;
  exact?: boolean;
}

export const DEFAULT_CALLING_ISO = "US";

const CALLING_CODES_BY_NAME: CallingCode[] = [
  { iso: "AR", name: "Argentina", dial: "54", nationalLength: 11 },
  { iso: "AU", name: "Australia", dial: "61", nationalLength: 9 },
  { iso: "AT", name: "Austria", dial: "43", nationalLength: 13 },
  { iso: "BD", name: "Bangladesh", dial: "880", nationalLength: 10 },
  { iso: "BE", name: "Belgium", dial: "32", nationalLength: 9 },
  { iso: "BR", name: "Brazil", dial: "55", nationalLength: 11 },
  { iso: "CA", name: "Canada", dial: "1", nationalLength: 10, exact: true },
  { iso: "CL", name: "Chile", dial: "56", nationalLength: 9 },
  { iso: "CN", name: "China", dial: "86", nationalLength: 11 },
  { iso: "CO", name: "Colombia", dial: "57", nationalLength: 10 },
  { iso: "CZ", name: "Czechia", dial: "420", nationalLength: 9 },
  { iso: "DK", name: "Denmark", dial: "45", nationalLength: 8 },
  { iso: "EG", name: "Egypt", dial: "20", nationalLength: 10 },
  { iso: "FI", name: "Finland", dial: "358", nationalLength: 10 },
  { iso: "FR", name: "France", dial: "33", nationalLength: 9 },
  { iso: "DE", name: "Germany", dial: "49", nationalLength: 11 },
  { iso: "GH", name: "Ghana", dial: "233", nationalLength: 9 },
  { iso: "GR", name: "Greece", dial: "30", nationalLength: 10 },
  { iso: "HK", name: "Hong Kong", dial: "852", nationalLength: 8 },
  { iso: "HU", name: "Hungary", dial: "36", nationalLength: 9 },
  { iso: "IN", name: "India", dial: "91", nationalLength: 10 },
  { iso: "ID", name: "Indonesia", dial: "62", nationalLength: 12 },
  { iso: "IE", name: "Ireland", dial: "353", nationalLength: 9 },
  { iso: "IL", name: "Israel", dial: "972", nationalLength: 9 },
  { iso: "IT", name: "Italy", dial: "39", nationalLength: 10 },
  { iso: "JP", name: "Japan", dial: "81", nationalLength: 10 },
  { iso: "KE", name: "Kenya", dial: "254", nationalLength: 9 },
  { iso: "MY", name: "Malaysia", dial: "60", nationalLength: 10 },
  { iso: "MX", name: "Mexico", dial: "52", nationalLength: 10 },
  { iso: "NL", name: "Netherlands", dial: "31", nationalLength: 9 },
  { iso: "NZ", name: "New Zealand", dial: "64", nationalLength: 9 },
  { iso: "NG", name: "Nigeria", dial: "234", nationalLength: 10 },
  { iso: "NO", name: "Norway", dial: "47", nationalLength: 8 },
  { iso: "PK", name: "Pakistan", dial: "92", nationalLength: 10 },
  { iso: "PE", name: "Peru", dial: "51", nationalLength: 9 },
  { iso: "PH", name: "Philippines", dial: "63", nationalLength: 10 },
  { iso: "PL", name: "Poland", dial: "48", nationalLength: 9 },
  { iso: "PT", name: "Portugal", dial: "351", nationalLength: 9 },
  { iso: "PR", name: "Puerto Rico", dial: "1", nationalLength: 10, exact: true },
  { iso: "RO", name: "Romania", dial: "40", nationalLength: 9 },
  { iso: "SA", name: "Saudi Arabia", dial: "966", nationalLength: 9 },
  { iso: "SG", name: "Singapore", dial: "65", nationalLength: 8 },
  { iso: "ZA", name: "South Africa", dial: "27", nationalLength: 9 },
  { iso: "KR", name: "South Korea", dial: "82", nationalLength: 10 },
  { iso: "ES", name: "Spain", dial: "34", nationalLength: 9 },
  { iso: "SE", name: "Sweden", dial: "46", nationalLength: 9 },
  { iso: "CH", name: "Switzerland", dial: "41", nationalLength: 9 },
  { iso: "TW", name: "Taiwan", dial: "886", nationalLength: 9 },
  { iso: "TH", name: "Thailand", dial: "66", nationalLength: 9 },
  { iso: "TR", name: "Turkey", dial: "90", nationalLength: 10 },
  { iso: "UA", name: "Ukraine", dial: "380", nationalLength: 9 },
  { iso: "AE", name: "United Arab Emirates", dial: "971", nationalLength: 9 },
  { iso: "GB", name: "United Kingdom", dial: "44", nationalLength: 10 },
  { iso: "US", name: "United States", dial: "1", nationalLength: 10, exact: true },
  { iso: "VN", name: "Vietnam", dial: "84", nationalLength: 9 },
];

const PINNED_ISO = new Set(["US", "CA"]);

export const CALLING_CODES: CallingCode[] = [
  ...CALLING_CODES_BY_NAME.filter((row) => PINNED_ISO.has(row.iso)).sort((a, b) =>
    a.iso === "US" ? -1 : b.iso === "US" ? 1 : a.name.localeCompare(b.name)
  ),
  ...CALLING_CODES_BY_NAME.filter((row) => !PINNED_ISO.has(row.iso)),
];

const CALLING_CODE_BY_ISO = new Map(CALLING_CODES.map((row) => [row.iso, row]));

export function callingCodeByIso(iso: string): CallingCode {
  const match = CALLING_CODE_BY_ISO.get(iso);
  if (match) return match;
  return (
    CALLING_CODE_BY_ISO.get(DEFAULT_CALLING_ISO) ?? {
      iso: "US",
      name: "United States",
      dial: "1",
      nationalLength: 10,
      exact: true,
    }
  );
}

export function callingCodeOptionLabel(row: CallingCode): string {
  return `${row.name} (+${row.dial})`;
}
