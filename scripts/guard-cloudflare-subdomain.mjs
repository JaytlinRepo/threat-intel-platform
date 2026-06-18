#!/usr/bin/env node
// Fail deploys if the Cloudflare account workers.dev subdomain drifts from app-demo.
// The subdomain is account-wide (dashboard → Workers & Pages → Account details).
// Changing it breaks every *.app-demo.workers.dev URL — do not edit it.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const REQUIRED_SUBDOMAIN = "app-demo";
const ACCOUNT_ID = "030904be76d295f38912e56f9dbd8d6c";

function readOAuthToken() {
  const configPath = join(homedir(), "Library/Preferences/.wrangler/config/default.toml");
  const raw = readFileSync(configPath, "utf8");
  const match = raw.match(/oauth_token\s*=\s*"([^"]+)"/);
  if (!match) {
    console.error("guard-cloudflare-subdomain: no wrangler oauth token — run wrangler login");
    process.exit(1);
  }
  return match[1];
}

const token = readOAuthToken();
const res = await fetch(
  `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/workers/subdomain`,
  { headers: { Authorization: `Bearer ${token}` } }
);

if (!res.ok) {
  console.error(`guard-cloudflare-subdomain: API check failed (${res.status})`);
  process.exit(1);
}

const body = await res.json();
const subdomain = body?.result?.subdomain;

if (subdomain !== REQUIRED_SUBDOMAIN) {
  console.error(`
Cloudflare workers.dev subdomain must stay "${REQUIRED_SUBDOMAIN}" (currently "${subdomain ?? "unknown"}").

Canonical URLs:
  ThreatGrid:   https://threatgrid.app-demo.workers.dev
  AthleteWell:  https://athletewell.app-demo.workers.dev

Revert the subdomain in Cloudflare dashboard (Workers & Pages → Account details → Subdomain)
before deploying. Do not rename the account subdomain again.
`);
  process.exit(1);
}

console.log(`Cloudflare subdomain OK: ${REQUIRED_SUBDOMAIN}.workers.dev`);
