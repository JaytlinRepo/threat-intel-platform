import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

// Vitest config. The path-alias plugin resolves `@/lib/...` the same way the
// Next.js app does. Test environment is `node` because every current test
// covers pure business logic — no DOM needed. When React-component tests get
// added (e.g. ScoreChip render checks), individual files can opt in to jsdom
// with /** @vitest-environment jsdom */ at the top.

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: "node",
    globals: false,
    include: ["lib/**/*.test.ts", "lib/**/*.test.tsx", "tests/**/*.test.ts", "tests/**/*.test.tsx"],
    exclude: ["node_modules", ".next"],
    // Deterministic output — these tests should not be affected by the host's
    // locale or timezone.
    setupFiles: ["./tests/setup.ts"],
  },
});
