/** @type {import('next').NextConfig} */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyWorkerWebpackStubs } from "./scripts/worker-webpack-stubs.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const isWorkerBuild = process.env.CLOUDFLARE_WORKER_BUILD === "1";

const nextConfig = {
  reactStrictMode: true,
  ...(process.env.DOCKER_BUILD === "1" ? { output: "standalone" } : {}),
  env: {
    CLOUDFLARE_WORKER_BUILD: isWorkerBuild ? "1" : "",
  },
  experimental: {
    serverComponentsExternalPackages: isWorkerBuild
      ? []
      : ["@prisma/client", "@prisma/adapter-pg", "pg", ".prisma/client"],
    serverActions: {
      allowedOrigins: [
        "intellescope.io",
        "www.intellescope.io",
        "dev.intellescope.io",
        "localhost:3001",
      ],
      bodySizeLimit: "4mb",
    },
  },
  webpack(config) {
    if (isWorkerBuild) {
      applyWorkerWebpackStubs(config);
    }
    return config;
  },
};

export default nextConfig;

import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
initOpenNextCloudflareForDev();
