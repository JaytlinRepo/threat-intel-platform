#!/usr/bin/env node
/**
 * Webpack aliases for Cloudflare Worker builds — keeps Prisma/pg out of the edge bundle.
 * Enabled when CLOUDFLARE_WORKER_BUILD=1 (see npm run cf:build / cf:deploy).
 */

import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

export function applyWorkerWebpackStubs(webpackConfig) {
  const { NormalModuleReplacementPlugin } = require("webpack");

  const replace = (pattern, replacement) => {
    webpackConfig.plugins.push(new NormalModuleReplacementPlugin(pattern, replacement));
  };

  replace(/@prisma\/client$/, path.join(root, "lib/db/prisma-client-stub.ts"));
  replace(/@prisma\/adapter-pg$/, path.join(root, "lib/db/prisma-client-stub.ts"));
  replace(/^pg$/, path.join(root, "lib/db/pg-stub.ts"));
  replace(
    /lib\/db\/client\.ts$/,
    path.join(root, "lib/db/client.worker-stub.ts")
  );
  replace(
    /lib\/db\/tenant-context\.ts$/,
    path.join(root, "lib/db/tenant-context.worker-stub.ts")
  );
  replace(
    /lib\/db\/transaction-context\.ts$/,
    path.join(root, "lib/db/transaction-context.worker-stub.ts")
  );

  return webpackConfig;
}
