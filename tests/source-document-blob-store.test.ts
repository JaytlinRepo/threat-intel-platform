import { describe, expect, it } from "vitest";
import {
  buildSourceDocumentStorageRef,
  isIndexedDbStorageRef,
} from "@/lib/source-document-blob-store";
import { makeSourceDocument } from "@/lib/source-document";

describe("source document blob refs", () => {
  it("builds an IndexedDB-ready storageRef under the tenant prefix", () => {
    const ref = buildSourceDocumentStorageRef("t_acme", "sdoc_abc");
    expect(ref).toBe("idb:tenant/t_acme/source-documents/sdoc_abc");
    expect(isIndexedDbStorageRef(ref)).toBe(true);
    expect(isIndexedDbStorageRef("https://blob.core.windows.net/…")).toBe(false);
  });

  it("attaches storageRef when tenantId is provided", () => {
    const doc = makeSourceDocument({
      filename: "bulletin.pdf",
      text: "203.0.113.1",
      uploadedBy: "u_1",
      tenantId: "t_acme",
      id: "sdoc_fixed",
      byteSize: 4096,
    });
    expect(doc.storageRef).toBe("idb:tenant/t_acme/source-documents/sdoc_fixed");
    expect(doc.byteSize).toBe(4096);
  });
});
