import type { CisaKevEntry, CveRecord, EpssScore } from "./types";

/** Representative CVE corpus for demo / offline fallback when live sync is unavailable. */
export const SEED_NVD_RECORDS: CveRecord[] = [
  {
    cveId: "CVE-2021-44228",
    description:
      "Apache Log4j2 JNDI features do not protect against attacker-controlled LDAP and other JNDI-related endpoints.",
    cvssV3Score: 10.0,
    cvssV3Severity: "CRITICAL",
    publishedAt: "2021-12-10T00:00:00.000Z",
    lastModifiedAt: "2024-01-01T00:00:00.000Z",
    cweIds: ["CWE-502"],
    vendorProject: "Apache",
    product: "Log4j",
  },
  {
    cveId: "CVE-2024-3400",
    description:
      "Palo Alto Networks PAN-OS command injection vulnerability in the GlobalProtect gateway feature.",
    cvssV3Score: 10.0,
    cvssV3Severity: "CRITICAL",
    publishedAt: "2024-04-12T00:00:00.000Z",
    cweIds: ["CWE-77"],
    vendorProject: "Palo Alto Networks",
    product: "PAN-OS",
  },
  {
    cveId: "CVE-2023-4966",
    description:
      "Citrix NetScaler ADC and Gateway sensitive information disclosure (Citrix Bleed).",
    cvssV3Score: 9.4,
    cvssV3Severity: "CRITICAL",
    publishedAt: "2023-10-10T00:00:00.000Z",
    cweIds: ["CWE-200"],
    vendorProject: "Citrix",
    product: "NetScaler ADC and Gateway",
  },
  {
    cveId: "CVE-2024-3094",
    description: "Malicious code in upstream xz/liblzma leading to SSH backdoor (XZ Utils).",
    cvssV3Score: 10.0,
    cvssV3Severity: "CRITICAL",
    publishedAt: "2024-03-29T00:00:00.000Z",
    vendorProject: "XZ",
    product: "XZ Utils",
  },
];

export const SEED_KEV_ENTRIES: CisaKevEntry[] = [
  {
    cveId: "CVE-2021-44228",
    vendorProject: "Apache",
    product: "Log4j",
    vulnerabilityName: "Apache Log4j2 Remote Code Execution Vulnerability",
    dateAdded: "2021-12-10",
    shortDescription:
      "Apache Log4j2 contains a remote code execution vulnerability where attacker-controlled JNDI lookups can execute arbitrary code.",
    requiredAction: "Apply mitigations per vendor instructions or discontinue use if mitigations are unavailable.",
    dueDate: "2021-12-24",
    knownRansomwareCampaignUse: "Known",
  },
  {
    cveId: "CVE-2024-3400",
    vendorProject: "Palo Alto Networks",
    product: "PAN-OS",
    vulnerabilityName: "Palo Alto Networks PAN-OS Command Injection Vulnerability",
    dateAdded: "2024-04-12",
    shortDescription:
      "Palo Alto Networks PAN-OS contains a command injection vulnerability in the GlobalProtect feature.",
    requiredAction: "Apply updates per vendor instructions.",
    dueDate: "2024-04-19",
    knownRansomwareCampaignUse: "Unknown",
  },
  {
    cveId: "CVE-2023-4966",
    vendorProject: "Citrix",
    product: "NetScaler ADC and Gateway",
    vulnerabilityName: "Citrix NetScaler ADC and Gateway Sensitive Information Disclosure",
    dateAdded: "2023-10-25",
    shortDescription:
      "Citrix NetScaler ADC and Gateway contains a sensitive information disclosure vulnerability (Citrix Bleed).",
    requiredAction: "Apply updates per vendor instructions.",
    dueDate: "2023-11-08",
    knownRansomwareCampaignUse: "Known",
  },
];

export const SEED_EPSS_SCORES: EpssScore[] = [
  { cveId: "CVE-2021-44228", epss: 0.944, percentile: 0.999, scoreDate: "2024-06-01" },
  { cveId: "CVE-2024-3400", epss: 0.892, percentile: 0.998, scoreDate: "2024-06-01" },
  { cveId: "CVE-2023-4966", epss: 0.876, percentile: 0.997, scoreDate: "2024-06-01" },
  { cveId: "CVE-2024-3094", epss: 0.412, percentile: 0.91, scoreDate: "2024-06-01" },
];
