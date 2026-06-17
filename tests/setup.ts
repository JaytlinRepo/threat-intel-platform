// Test setup — runs before every test file. Pin timezone so date-sensitive
// tests produce the same result regardless of where the runner is.

process.env.TZ = "UTC";

import { useStore } from "@/lib/store";
import { createDemoTenantData } from "@/lib/tenant-bootstrap";

// Tests assume the rich demo dataset; the app defaults to an empty tenant.
useStore.setState(createDemoTenantData());
