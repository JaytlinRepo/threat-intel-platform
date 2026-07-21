/** Scripts are excluded from tsconfig include; allow tests to import them. */
declare module "*.mjs";
declare module "../scripts/production-guards.mjs";
declare module "../scripts/resolve-local-dev-env.mjs";
