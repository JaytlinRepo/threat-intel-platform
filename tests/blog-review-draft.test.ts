import { describe, expect, it } from "vitest";
import { parseBlogReviewDraft } from "@/lib/news/blog-review-draft";

describe("parseBlogReviewDraft", () => {
  it("accepts a complete pending review payload", () => {
    expect(
      parseBlogReviewDraft(
        JSON.stringify({
          postId: "p1",
          title: "The miss matters",
          body: "A paragraph.",
        })
      )
    ).toEqual({
      postId: "p1",
      title: "The miss matters",
      body: "A paragraph.",
    });
  });

  it("rejects empty title or body so review cannot publish a blank post", () => {
    expect(
      parseBlogReviewDraft(JSON.stringify({ postId: "p1", title: "  ", body: "Hi" }))
    ).toBeNull();
    expect(
      parseBlogReviewDraft(JSON.stringify({ postId: "p1", title: "Hi", body: "" }))
    ).toBeNull();
    expect(parseBlogReviewDraft("not-json")).toBeNull();
    expect(parseBlogReviewDraft(null)).toBeNull();
  });
});
