/**
 * Start local FreshRSS (Docker) and provision credentials for Lookup web search.
 *
 *   npm run freshrss:setup
 *
 * Writes FRESHRSS_* into .env.local (creates/updates keys). Does not touch
 * company production env. Leave FRESHRSS_SHARE_WITH_LOOKUP=0 on multi-tenant
 * prod unless you intentionally share operator feeds with all Lookup tenants.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";

const ROOT = resolve(import.meta.dirname, "..");
const BASE_URL = "http://localhost:8081";
const USER = "intellescope";
const ENV_FILE = resolve(ROOT, ".env.local");

function run(command, args, opts = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    ...opts,
  });
  if (result.status !== 0) {
    const err = (result.stderr || result.stdout || "").trim();
    throw new Error(`${command} ${args.join(" ")} failed: ${err || `exit ${result.status}`}`);
  }
  return (result.stdout || "").trim();
}

function dockerExec(args) {
  return run("docker", ["exec", "tip-freshrss", ...args]);
}

function sleepSeconds(seconds) {
  spawnSync("sleep", [String(seconds)], { stdio: "ignore" });
}

function waitForHttp(url, attempts = 40) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = execFileSync("curl", ["-sS", "-o", "/dev/null", "-w", "%{http_code}", url], {
        encoding: "utf8",
      }).trim();
      if (res === "200" || res === "302" || res === "301") return;
    } catch {
      // retry
    }
    sleepSeconds(1);
  }
  throw new Error(`FreshRSS did not become ready at ${url}`);
}

function upsertEnv(path, updates) {
  let raw = existsSync(path) ? readFileSync(path, "utf8") : "";
  if (raw && !raw.endsWith("\n")) raw += "\n";
  for (const [key, value] of Object.entries(updates)) {
    const line = `${key}=${value}`;
    const re = new RegExp(`^${key}=.*$`, "m");
    if (re.test(raw)) raw = raw.replace(re, line);
    else raw += `\n# FreshRSS (local Docker — npm run freshrss:setup)\n${line}\n`;
  }
  writeFileSync(path, raw, "utf8");
}

async function verifyClientLogin(user, apiPassword) {
  const res = await fetch(`${BASE_URL}/api/greader.php/accounts/ClientLogin`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ Email: user, Passwd: apiPassword }).toString(),
  });
  const text = await res.text();
  if (!res.ok || !text.includes("Auth=")) {
    throw new Error(`ClientLogin failed (${res.status}): ${text.slice(0, 200)}`);
  }
}

function main() {
  console.log("Starting FreshRSS container…");
  run("docker", ["compose", "up", "-d", "freshrss"]);

  console.log(`Waiting for ${BASE_URL}…`);
  waitForHttp(BASE_URL);

  const loginPassword = `LocalRss_${randomBytes(6).toString("base64url")}!`;
  const apiPassword = `ApiRss_${randomBytes(9).toString("base64url")}`;

  // Install (sqlite) if needed — ignore "already installed".
  try {
    dockerExec([
      "cli/prepare.php",
    ]);
  } catch {
    // prepare is idempotent enough; continue
  }

  try {
    dockerExec([
      "cli/do-install.php",
      "--default-user",
      USER,
      "--auth-type",
      "form",
      "--environment",
      "development",
      "--base-url",
      BASE_URL,
      "--language",
      "en",
      "--title",
      "Intellescope FreshRSS",
      "--api-enabled",
      "true",
      "--db-type",
      "sqlite",
    ]);
    console.log("Installed FreshRSS (sqlite).");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/already installed/i.test(message)) throw error;
    console.log("FreshRSS already installed — updating user credentials.");
  }

  // Create user if missing; otherwise update passwords.
  try {
    dockerExec([
      "cli/create-user.php",
      "--user",
      USER,
      "--password",
      loginPassword,
      "--api-password",
      apiPassword,
      "--language",
      "en",
    ]);
    console.log(`Created user ${USER}.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/already exists/i.test(message)) throw error;
    dockerExec([
      "cli/update-user.php",
      "--user",
      USER,
      "--password",
      loginPassword,
      "--api-password",
      apiPassword,
    ]);
    console.log(`Updated passwords for ${USER}.`);
  }

  try {
    dockerExec(["cli/access-permissions.sh"]);
  } catch {
    // non-fatal on some images
  }

  upsertEnv(ENV_FILE, {
    FRESHRSS_BASE_URL: BASE_URL,
    FRESHRSS_USER: USER,
    FRESHRSS_API_PASSWORD: apiPassword,
    FRESHRSS_SHARE_WITH_LOOKUP: "1",
  });

  console.log("Verifying Google Reader ClientLogin…");
  // top-level await via then below
  return { loginPassword, apiPassword };
}

const creds = main();
await verifyClientLogin(USER, creds.apiPassword);

console.log(`
FreshRSS is ready.

  UI:       ${BASE_URL}
  Username: ${USER}
  Password: ${creds.loginPassword}

API credentials written to .env.local:
  FRESHRSS_BASE_URL=${BASE_URL}
  FRESHRSS_USER=${USER}
  FRESHRSS_SHARE_WITH_LOOKUP=1

Next:
  1. Open ${BASE_URL} and add threat-intel feeds (or import OPML).
  2. Restart local Next (npm run dev:fast) so it picks up .env.local.
  3. In Lookup agent, ask an article-style question to exercise FreshRSS citations.

Do NOT set FRESHRSS_SHARE_WITH_LOOKUP=1 on multi-tenant production unless you
intend every Lookup tenant to see matches from this aggregator.
`);
