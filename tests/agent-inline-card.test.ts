import { describe, expect, it } from "vitest";
import {
  buildVxCardBlock,
  isVxCardBlock,
  parseVxCardBlock,
} from "@/lib/agent/inline-card";

describe("vx-card round trip", () => {
  it("build → parse preserves validated fields", () => {
    const block = buildVxCardBlock({
      title: "Lumma Stealer",
      subtitle: "30 of 30 IOCs · last 2 months",
      score: 675,
      severity: "high",
      tags: ["botnet_cc", "stealer"],
      href: "/lookup?malware=lumma",
    });
    expect(isVxCardBlock(block)).toBe(true);
    expect(parseVxCardBlock(block)).toEqual({
      title: "Lumma Stealer",
      subtitle: "30 of 30 IOCs · last 2 months",
      score: 675,
      severity: "high",
      tags: ["botnet_cc", "stealer"],
      href: "/lookup?malware=lumma",
    });
  });
});

describe("parseVxCardBlock validation", () => {
  it("requires a fenced vx-card block with a title", () => {
    expect(parseVxCardBlock("just text")).toBeNull();
    expect(parseVxCardBlock("```vx-card\n{}\n```")).toBeNull(); // no title
    expect(parseVxCardBlock("```vx-card\nnot json\n```")).toBeNull();
    expect(parseVxCardBlock("```json\n{\"title\":\"x\"}\n```")).toBeNull(); // wrong fence
  });

  it("clamps score, drops bad severity, keeps only string tags, gates href scheme", () => {
    const card = parseVxCardBlock(
      '```vx-card\n{"title":"X","score":5000,"severity":"nope","tags":["a",7,"b"],"href":"javascript:alert(1)"}\n```'
    );
    expect(card).toEqual({ title: "X", score: 1000, tags: ["a", "b"] });
    expect(card?.severity).toBeUndefined();
    expect(card?.href).toBeUndefined(); // non-http(s)/non-relative rejected
  });

  it("accepts https and relative hrefs", () => {
    expect(parseVxCardBlock('```vx-card\n{"title":"X","href":"https://e.com/a"}\n```')?.href).toBe(
      "https://e.com/a"
    );
    expect(parseVxCardBlock('```vx-card\n{"title":"X","href":"/lookup"}\n```')?.href).toBe("/lookup");
  });
});

describe("isVxCardBlock", () => {
  it("cheap-detects the fence, ignoring surrounding whitespace", () => {
    expect(isVxCardBlock('  ```vx-card\n{"title":"x"}\n``` ')).toBe(true);
    expect(isVxCardBlock("```\ncode\n```")).toBe(false);
  });
});
