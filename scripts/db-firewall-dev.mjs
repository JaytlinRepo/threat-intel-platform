#!/usr/bin/env node
/** Add the current public IP to the Azure company-dev Postgres firewall. */
import { spawn } from "node:child_process";
import { resolveLocalDevEnv, databaseHost } from "./resolve-local-dev-env.mjs";

async function publicIp() {
  const response = await fetch("https://api.ipify.org");
  if (!response.ok) throw new Error("Could not resolve public IP");
  return (await response.text()).trim();
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", shell: false });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with code ${code}`));
    });
  });
}

function serverNameFromDatabaseUrl(url) {
  const host = databaseHost(url);
  if (!host?.endsWith(".postgres.database.azure.com")) {
    throw new Error(`Not an Azure Postgres URL host: ${host ?? "unknown"}`);
  }
  return host.replace(".postgres.database.azure.com", "");
}

async function main() {
  const { databaseUrl } = await resolveLocalDevEnv();
  const serverName = serverNameFromDatabaseUrl(databaseUrl);
  const ip = await publicIp();
  const ruleName = `local-dev-${ip.replace(/\./g, "-")}-${new Date().toISOString().slice(0, 10)}`;
  console.log(`Allowlisting ${ip} on ${serverName} (${ruleName})…`);
  await run("az", [
    "postgres",
    "flexible-server",
    "firewall-rule",
    "create",
    "--resource-group",
    "Intellescope",
    "--server-name",
    serverName,
    "--name",
    ruleName,
    "--start-ip-address",
    ip,
    "--end-ip-address",
    ip,
  ]);
  console.log("Done. Retry sign-in.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
