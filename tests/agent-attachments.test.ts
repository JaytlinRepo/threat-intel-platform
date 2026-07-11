import { describe, expect, it } from "vitest";
import {
  classifyAttachmentKind,
  extractIocsFromText,
  sortExtractedIocs,
  validateAttachmentFile,
  MAX_IMAGE_BYTES,
} from "@/lib/agent/attachments";
import { chatMessageText, type ChatContentPart } from "@/lib/server/azure-openai";

describe("extractIocsFromText", () => {
  it("extracts and normalizes typed IOCs, including defanged forms", () => {
    const text = `
      Sender: attacker@evil-domain.com
      Callback: hxxps://bad[.]example[.]com/beacon
      C2: 185[.]220[.]101[.]42
      Payload sha256: ${"a".repeat(64)}
      Also see 8.8.8.8 and good.example.org
    `;
    const iocs = extractIocsFromText(text);
    const byType = (t: string) => iocs.filter((i) => i.type === t).map((i) => i.value);

    expect(byType("email")).toContain("attacker@evil-domain.com");
    expect(byType("ip")).toEqual(expect.arrayContaining(["185.220.101.42", "8.8.8.8"]));
    expect(byType("url").some((u) => u.includes("bad.example.com"))).toBe(true);
    expect(byType("hash_sha256")).toContain("a".repeat(64));
    expect(byType("domain")).toEqual(expect.arrayContaining(["evil-domain.com", "good.example.org"]));
  });

  it("dedupes repeated indicators", () => {
    const iocs = extractIocsFromText("1.2.3.4 1.2.3.4 1.2.3.4");
    expect(iocs.filter((i) => i.type === "ip")).toHaveLength(1);
  });

  it("does not treat filenames as domains", () => {
    const iocs = extractIocsFromText("report.pdf invoice.xlsx malware.exe payload.dll");
    expect(iocs.filter((i) => i.type === "domain")).toHaveLength(0);
  });

  it("caps results at the limit", () => {
    const many = Array.from({ length: 300 }, (_, i) => `10.0.${Math.floor(i / 255)}.${i % 255}`).join(" ");
    expect(extractIocsFromText(many, 50)).toHaveLength(50);
  });

  it("sorts IPs and domains ahead of hashes and emails", () => {
    const sorted = sortExtractedIocs([
      { type: "email", value: "a@b.com" },
      { type: "ip", value: "1.1.1.1" },
      { type: "hash_md5", value: "b".repeat(32) },
      { type: "domain", value: "b.com" },
    ]);
    expect(sorted.map((i) => i.type)).toEqual(["ip", "domain", "hash_md5", "email"]);
  });
});

describe("classifyAttachmentKind", () => {
  it("recognizes images and text, and falls back to extension", () => {
    expect(classifyAttachmentKind("image/png", "x.png")).toBe("image");
    expect(classifyAttachmentKind("text/csv", "iocs.csv")).toBe("text");
    expect(classifyAttachmentKind("application/octet-stream", "firewall.log")).toBe("text");
    expect(classifyAttachmentKind("application/pdf", "report.pdf")).toBeNull();
  });
});

describe("validateAttachmentFile", () => {
  it("rejects oversize images and unsupported types", () => {
    expect(validateAttachmentFile({ name: "a.png", type: "image/png", size: MAX_IMAGE_BYTES + 1 }).ok).toBe(false);
    expect(validateAttachmentFile({ name: "a.exe", type: "application/x-msdownload", size: 10 }).ok).toBe(false);
    expect(validateAttachmentFile({ name: "a.png", type: "image/png", size: 1024 }).ok).toBe(true);
  });
});

describe("chatMessageText (multimodal flatten)", () => {
  it("flattens text parts and marks images for token fallback", () => {
    const parts: ChatContentPart[] = [
      { type: "text", text: "analyze this" },
      { type: "image", dataUrl: "data:image/jpeg;base64,AAAA" },
    ];
    expect(chatMessageText(parts)).toBe("analyze this\n[image]");
    expect(chatMessageText("plain string")).toBe("plain string");
  });
});
