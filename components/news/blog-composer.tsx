"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SwitchToggle } from "@/components/ui/switch-toggle";
import { Textarea } from "@/components/ui/textarea";
import {
  saveBlogDraftAction,
  uploadBlogImageAction,
} from "@/lib/news/blog-actions";
import { formatBlogArticleMarkdown } from "@/lib/news/format-blog-article";
import { renderBlogMarkdown } from "@/lib/news/render-blog-markdown";
import { writeBlogReviewDraft } from "@/lib/news/blog-review-draft";

const TEXT_IMPORT_TYPES = new Set([
  "text/markdown",
  "text/plain",
  "text/x-markdown",
]);
const AUTO_FORMAT_KEY = "intellescope.news.blog.autoFormat";

export function BlogComposer({
  postId,
  initialSlug,
  initialTitle = "",
  initialBody = "",
}: {
  postId?: string;
  initialSlug?: string;
  initialTitle?: string;
  initialBody?: string;
}) {
  const router = useRouter();
  const markdownInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const [autoFormat, setAutoFormat] = useState(false);
  const [savedPostId, setSavedPostId] = useState(postId);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const didRestoreAutoFormat = useRef(false);

  useEffect(() => {
    if (didRestoreAutoFormat.current) return;
    didRestoreAutoFormat.current = true;
    if (window.localStorage.getItem(AUTO_FORMAT_KEY) !== "1") return;
    setAutoFormat(true);
    setBody((current) =>
      formatBlogArticleMarkdown(current, { title: initialTitle })
    );
  }, [initialTitle]);

  const previewHtml = useMemo(() => {
    if (!autoFormat || !body.trim()) return "";
    return renderBlogMarkdown(formatBlogArticleMarkdown(body, { title }));
  }, [autoFormat, body, title]);

  function applyFormat(source: string) {
    return formatBlogArticleMarkdown(source, { title });
  }

  function handleAutoFormatChange(checked: boolean) {
    setAutoFormat(checked);
    window.localStorage.setItem(AUTO_FORMAT_KEY, checked ? "1" : "0");
    if (checked) setBody((current) => applyFormat(current));
  }

  function importMarkdown(file: File) {
    const name = file.name.toLowerCase();
    const isText =
      TEXT_IMPORT_TYPES.has(file.type) ||
      name.endsWith(".md") ||
      name.endsWith(".txt");
    if (!isText) {
      setError("Import a .md or .txt file.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      setBody((current) => {
        const merged = current.trim() ? `${current}\n\n${text}` : text;
        return autoFormat ? applyFormat(merged) : merged;
      });
      setError(null);
    };
    reader.readAsText(file);
  }

  async function uploadImage(file: File) {
    setIsUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set("file", file);
      formData.set("title", title);
      formData.set("alt", file.name.replace(/\.[^.]+$/, ""));
      if (savedPostId) formData.set("postId", savedPostId);
      const result = await uploadBlogImageAction(formData);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setSavedPostId(result.postId);
      const snippet = `![${result.alt}](${result.url})`;
      setBody((current) => {
        const merged = current.trim() ? `${current}\n\n${snippet}\n` : `${snippet}\n`;
        return autoFormat ? applyFormat(merged) : merged;
      });
    } finally {
      setIsUploading(false);
    }
  }

  async function handleReview() {
    setIsSaving(true);
    setError(null);
    const reviewBody = autoFormat ? applyFormat(body) : body;
    try {
      const result = await saveBlogDraftAction({
        postId: savedPostId,
        title,
        body: reviewBody,
      });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setSavedPostId(result.postId);
      writeBlogReviewDraft(result.slug, {
        postId: result.postId,
        title,
        body: reviewBody,
      });
      router.push(`/news/blog/${result.slug}/review`);
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        void handleReview();
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="blog-title">Title</Label>
        <Input
          id="blog-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
          autoComplete="off"
        />
      </div>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="blog-body">Body</Label>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => markdownInputRef.current?.click()}
            >
              Import .md / .txt
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isUploading}
              onClick={() => imageInputRef.current?.click()}
            >
              {isUploading ? "Uploading…" : "Add image"}
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-2.5 py-1">
          <SwitchToggle
            checked={autoFormat}
            onCheckedChange={handleAutoFormatChange}
            label="Auto format"
            className={
              autoFormat
                ? "border-foreground/70 bg-foreground"
                : undefined
            }
          />
          <div>
            <p className="text-[13px] text-foreground">Auto format</p>
            <p className="text-[12px] text-foreground/65">
              Matches other News articles. Formats your images — does not add any.
            </p>
          </div>
        </div>
        <Textarea
          id="blog-body"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onBlur={() => {
            if (autoFormat) setBody((current) => applyFormat(current));
          }}
          required
          className="h-[22rem] max-h-[50vh] min-h-[12rem] resize-y overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-words font-mono text-[14px] leading-relaxed"
        />
        {previewHtml ? (
          <div className="rounded-2xl border border-foreground/[0.08] px-5 py-6">
            <p className="text-[12px] uppercase tracking-[0.14em] text-foreground/55">
              Preview
            </p>
            {title.trim() ? (
              <h2 className="mt-4 text-[32px] font-medium leading-[1.1] tracking-[-0.025em] text-foreground md:text-[40px]">
                {title.trim()}
              </h2>
            ) : null}
            <div
              className="mt-8 space-y-5"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          </div>
        ) : null}
        <p className="text-[12px] text-foreground/65">
          Markdown: headings, lists, links, and images. No character limit.
        </p>
      </div>
      <input
        ref={markdownInputRef}
        type="file"
        accept=".md,.txt,text/markdown,text/plain"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) importMarkdown(file);
          event.target.value = "";
        }}
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void uploadImage(file);
          event.target.value = "";
        }}
      />
      {error ? (
        <p className="text-[14px] text-red-400" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Saving…" : "Review"}
        </Button>
      </div>
    </form>
  );
}
