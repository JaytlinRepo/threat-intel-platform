// Test setup — runs before every test file. Pin timezone so date-sensitive
// tests (recency multipliers, relative time formatting, observed-within
// windows) produce the same result regardless of where the runner is.

process.env.TZ = "UTC";
