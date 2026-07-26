// Guard: every Source mutation must go through updateSourceWithHistory so a
// SourceHistory snapshot is written. A raw source.update/upsert would silently
// bypass history and make point-in-time verdict replay resolve stale values.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const LIB = join(process.cwd(), "lib");
// The one place allowed to write Source directly — it appends history in the
// same transaction (updateSourceWithHistory).
const ALLOWED = new Set(["lib/persistence/repositories/source-history.ts"]);
const FORBIDDEN = /\.source\.(update|updateMany|upsert)\s*\(/;

function walkTs(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walkTs(full));
    else if (full.endsWith(".ts") && !/ 2\.ts$/.test(full)) out.push(full);
  }
  return out;
}

describe("Source writes preserve history", () => {
  it("no raw source.update/updateMany/upsert outside updateSourceWithHistory", () => {
    const offenders = walkTs(LIB)
      .map((file) => file.slice(process.cwd().length + 1))
      .filter((rel) => !ALLOWED.has(rel))
      .filter((rel) => FORBIDDEN.test(readFileSync(join(process.cwd(), rel), "utf8")));

    expect(offenders).toEqual([]);
  });
});
