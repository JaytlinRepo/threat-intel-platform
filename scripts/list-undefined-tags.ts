import { createDemoTenantData } from "../lib/tenant-bootstrap";
import { normalizeIndicatorTag } from "../lib/indicator-curation";
import { OPEN_SOURCE_TAG_LIBRARY } from "../lib/tag-library";

const library = new Set(OPEN_SOURCE_TAG_LIBRARY.map((e) => e.tag));
const counts = new Map<string, number>();

function add(raw: string) {
  const tag = normalizeIndicatorTag(raw);
  if (!tag) return;
  counts.set(tag, (counts.get(tag) ?? 0) + 1);
}

const data = createDemoTenantData();
for (const ind of data.indicators) {
  for (const raw of ind.tags ?? []) add(raw);
}

// Fixture / connector tags commonly shown in enrichment UI
const extras = [
  "riot",
  "malware_download",
  "malware-download",
  "actor:APT29",
  "rf:very-critical",
  "rf:critical",
  "tlp:amber",
  "tor",
  "shodan",
  "shodan-vuln",
  "threatfox",
  "malwarebazaar",
  "trojan",
  "background-noise",
  "scanner",
  "research-scanner",
  "advisory",
  "cisa",
  "government",
  "news",
  "blog",
  "investigative",
  "vendor",
  "microsoft",
  "patch",
  "apt",
  "tag",
  "google",
  "malware",
  "intel",
];
for (const t of extras) add(t);

const missing = [...counts.entries()]
  .filter(([tag]) => !library.has(tag))
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

console.log(
  JSON.stringify(
    {
      unique: counts.size,
      inLibrary: [...counts.keys()].filter((t) => library.has(t)).length,
      missingCount: missing.length,
      missing: missing.map(([tag, n]) => ({ tag, n })),
    },
    null,
    2
  )
);
