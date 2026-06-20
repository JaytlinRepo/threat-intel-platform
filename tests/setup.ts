// Test setup — runs before every test file. Pin timezone so date-sensitive
// tests produce the same result regardless of where the runner is.

process.env.TZ = "UTC";

// Unit tests must not hit live Postgres or the vendor cache when DATABASE_URL
// is present in the developer shell or .env.local.
process.env.VENDOR_ENRICHMENT_CACHE = "0";
delete process.env.DATABASE_URL;

import { useStore } from "@/lib/store";
import { createDemoTenantData } from "@/lib/tenant-bootstrap";

// Tests assume the rich demo dataset; the app defaults to an empty tenant.
useStore.setState(createDemoTenantData());
