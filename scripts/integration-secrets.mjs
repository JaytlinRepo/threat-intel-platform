#!/usr/bin/env node
/**
 * Integration secrets — one bundle file, one CLI for agents and deploys.
 *
 * Workflow (agent or human):
 *   1. cp env/integrations.env.example .env.integrations.local
 *   2. Fill keys in .env.integrations.local (paste once, gitignored)
 *   3. npm run integrations:merge -- --to .env.production.local
 *   4. npm run integrations:push-github -- --environment production
 *   5. npm run integrations:status -- --json
 *
 * Commands:
 *   status   What's set in bundle / local / production / GitHub
 *   merge    Copy manifest keys from bundle → target env file
 *   push-github  gh secret set for each key in bundle
 *   list-env-vars  One env var per line (for azure-app-deploy.sh)
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execSync, spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const MANIFEST = JSON.parse(
  readFileSync(resolve(__dirname, "integration-env-manifest.json"), "utf8")
);

const BUNDLE = resolve(ROOT, MANIFEST.bundleFile);
const ENV_VARS = MANIFEST.secrets.map((s) => s.envVar);

function parseEnvFile(text) {
  const values = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function readEnv(path) {
  if (!existsSync(path)) return {};
  return parseEnvFile(readFileSync(path, "utf8"));
}

function pickManifestKeys(values) {
  const out = {};
  for (const key of ENV_VARS) {
    const v = values[key]?.trim();
    if (v) out[key] = v;
  }
  return out;
}

function mergeIntoEnvFile(targetPath, sourceValues, { dryRun = false } = {}) {
  const abs = resolve(ROOT, targetPath);
  const lines = existsSync(abs) ? readFileSync(abs, "utf8").split("\n") : [];
  const updated = new Set();
  const next = lines.map((line) => {
    const m = line.match(/^([A-Z][A-Z0-9_]*)=/);
    if (m && ENV_VARS.includes(m[1]) && sourceValues[m[1]]) {
      updated.add(m[1]);
      return `${m[1]}=${sourceValues[m[1]]}`;
    }
    return line;
  });
  for (const key of ENV_VARS) {
    if (!updated.has(key) && sourceValues[key]) {
      if (next.length > 0 && next[next.length - 1] !== "") next.push("");
      if (!next.some((l) => l.startsWith("# Integration keys"))) {
        next.push("# Integration keys (from .env.integrations.local)");
      }
      next.push(`${key}=${sourceValues[key]}`);
    }
  }
  const body = next.join("\n").replace(/\n*$/, "\n");
  if (dryRun) {
    console.log(`[dry-run] would write ${Object.keys(sourceValues).length} keys to ${targetPath}`);
    for (const [k] of Object.entries(sourceValues)) console.log(`  ${k}=***`);
    return;
  }
  writeFileSync(abs, body);
  console.log(`Merged ${Object.keys(sourceValues).length} integration key(s) → ${targetPath}`);
}

function githubSecretNames(environment) {
  try {
    const out = execSync(`gh secret list --env ${environment} --json name`, {
      encoding: "utf8",
      cwd: ROOT,
    });
    return new Set(JSON.parse(out).map((row) => row.name));
  } catch {
    return null;
  }
}

function loadDeployContext() {
  const prod = readFileSync(resolve(ROOT, ".github/workflows/deploy-production.yml"), "utf8");
  const azure = readFileSync(resolve(ROOT, "scripts/azure-app-deploy.sh"), "utf8");
  return {
    prodWorkflow: prod,
    azureUsesManifest: azure.includes("list-deploy-pairs"),
  };
}

function deployFileIncludes(envVar, ctx) {
  return {
    githubWorkflow: ctx.prodWorkflow.includes(envVar),
    azureDeploy: ctx.azureUsesManifest,
  };
}

function statusCommand(options) {
  const bundle = readEnv(BUNDLE);
  const local = readEnv(resolve(ROOT, ".env.local"));
  const production = readEnv(resolve(ROOT, ".env.production.local"));
  const ghNames =
    options.githubEnvironment ? githubSecretNames(options.githubEnvironment) : null;
  const deployCtx = loadDeployContext();

  const rows = MANIFEST.secrets.map((def) => {
    const bundleSet = Boolean(bundle[def.envVar]?.trim());
    const localSet = Boolean(local[def.envVar]?.trim());
    const productionSet = Boolean(production[def.envVar]?.trim());
    const githubSet = ghNames ? ghNames.has(def.envVar) : null;
    const deploy = deployFileIncludes(def.envVar, deployCtx);
    return {
      envVar: def.envVar,
      kinds: def.kinds,
      azureSecret: def.azureSecret,
      signupUrl: def.signupUrl ?? null,
      bundle: bundleSet,
      local: localSet,
      production: productionSet,
      github: githubSet,
      deploy: deploy.githubWorkflow && deploy.azureDeploy,
    };
  });

  if (options.json) {
    console.log(JSON.stringify({ bundleFile: MANIFEST.bundleFile, secrets: rows }, null, 2));
    return;
  }

  console.log(`Integration secrets status (bundle: ${MANIFEST.bundleFile})\n`);
  for (const row of rows) {
    const flags = [
      row.bundle ? "bundle" : "bundle:—",
      row.local ? "local" : "local:—",
      row.production ? "prod" : "prod:—",
      row.github === null ? "" : row.github ? "github" : "github:—",
      row.deploy ? "deploy" : "deploy:—",
    ]
      .filter(Boolean)
      .join(" · ");
    console.log(`${row.envVar}`);
    console.log(`  ${flags}`);
    console.log(`  vendors: ${row.kinds.join(", ")}`);
    if (!row.bundle && row.signupUrl) console.log(`  signup: ${row.signupUrl}`);
    console.log("");
  }

  const missingBundle = rows.filter((r) => !r.bundle);
  if (missingBundle.length) {
    console.log(
      `Tip: copy ${MANIFEST.bundleExample} → ${MANIFEST.bundleFile} and fill ${missingBundle.length} missing key(s).`
    );
  }
}

function mergeCommand(options) {
  const bundle = pickManifestKeys(readEnv(BUNDLE));
  if (Object.keys(bundle).length === 0) {
    console.error(`No integration keys in ${MANIFEST.bundleFile}`);
    console.error(`Copy ${MANIFEST.bundleExample} → ${MANIFEST.bundleFile} and add keys.`);
    process.exit(1);
  }
  const targets = options.to.length ? options.to : [".env.local"];
  for (const target of targets) {
    mergeIntoEnvFile(target, bundle, { dryRun: options.dryRun });
  }
}

function pushGithubCommand(options) {
  const bundle = pickManifestKeys(readEnv(BUNDLE));
  if (Object.keys(bundle).length === 0) {
    console.error(`No integration keys in ${MANIFEST.bundleFile}`);
    process.exit(1);
  }
  for (const [name, value] of Object.entries(bundle)) {
    if (options.dryRun) {
      console.log(`[dry-run] gh secret set ${name} --env ${options.environment}`);
      continue;
    }
    const result = spawnSync(
      "gh",
      ["secret", "set", name, "--env", options.environment, "--body", value],
      { cwd: ROOT, stdio: "inherit" }
    );
    if (result.status !== 0) {
      console.error(`Failed to set GitHub secret ${name}`);
      process.exit(result.status ?? 1);
    }
    console.log(`GitHub secret set: ${name} (${options.environment})`);
  }
}

function parseArgs(argv) {
  const cmd = argv[0] ?? "status";
  const options = {
    json: false,
    dryRun: false,
    to: [],
    githubEnvironment: null,
    environment: "production",
  };
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--json") options.json = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--to" && argv[i + 1]) options.to.push(argv[++i]);
    else if (arg === "--github" && argv[i + 1]) options.githubEnvironment = argv[++i];
    else if (arg === "--environment" && argv[i + 1]) options.environment = argv[++i];
    else if (arg === "--from" && argv[i + 1]) {
      /* reserved — bundle path fixed in manifest */
      i++;
    }
  }
  if (cmd === "status" && !options.githubEnvironment) {
    options.githubEnvironment = "production";
  }
  return { cmd, options };
}

const { cmd, options } = parseArgs(process.argv.slice(2));

switch (cmd) {
  case "status":
    statusCommand(options);
    break;
  case "merge":
    mergeCommand(options);
    break;
  case "push-github":
    pushGithubCommand(options);
    break;
  case "list-env-vars":
    for (const v of ENV_VARS) console.log(v);
    break;
  case "list-deploy-pairs":
    for (const s of MANIFEST.secrets) console.log(`${s.envVar}\t${s.azureSecret}`);
    break;
  case "open-signup": {
    const kind = process.argv[3];
    const row = kind
      ? MANIFEST.secrets.find((s) => s.kinds.includes(kind) && s.signupUrl)
      : null;
    if (!row?.signupUrl) {
      console.error("Usage: integration-secrets.mjs open-signup <kind>");
      console.error("Kinds:", [...new Set(MANIFEST.secrets.flatMap((s) => s.kinds))].join(", "));
      process.exit(1);
    }
    const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open";
    spawnSync(cmd, [row.signupUrl], { stdio: "ignore" });
    console.log(`Opened ${row.signupUrl}`);
    break;
  }
  default:
    console.error(`Unknown command: ${cmd}`);
    console.error("Usage: integration-secrets.mjs <status|merge|push-github|list-env-vars> [options]");
    process.exit(1);
}
