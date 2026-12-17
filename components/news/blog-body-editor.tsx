"use client";

import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type MutableRefObject,
} from "react";
import type { BlogFormatCommand } from "@/lib/news/blog-format";
import {
  editableHtmlToMarkdown,
  markdownToEditableHtml,
} from "@/lib/news/blog-editable";
import { markdownContainsTable } from "@/lib/news/blog-markdown-table";
import { cn } from "@/lib/utils";

export const BlogBodyEditor = memo(function BlogBodyEditor({
  id,
  value,
  nonce,
  onChange,
  onCommandRef,
}: {
  id: string;
  value: string;
  nonce: number;
  onChange: (markdown: string) => void;
  onCommandRef: MutableRefObject<((command: BlogFormatCommand) => void) | null>;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const savedRange = useRef<Range | null>(null);
  valueRef.current = value;
  onChangeRef.current = onChange;

  function saveSelection() {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection || selection.rangeCount === 0) return;
    if (!editor.contains(selection.anchorNode)) return;
    savedRange.current = selection.getRangeAt(0).cloneRange();
  }

  function restoreSelection() {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    const range = savedRange.current;
    if (!range) return;
    const selection = window.getSelection();
    if (!selection) return;
    selection.removeAllRanges();
    try {
      selection.addRange(range);
    } catch {
      savedRange.current = null;
    }
  }

  onCommandRef.current = (command) => {
    restoreSelection();
    applyVisualCommand(command);
    saveSelection();
    syncFromEditor();
  };

  useEffect(() => {
    const handleSelectionChange = () => saveSelection();
    document.addEventListener("selectionchange", handleSelectionChange);
    return () => {
      document.removeEventListener("selectionchange", handleSelectionChange);
    };
  }, []);

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.innerHTML = markdownToEditableHtml(valueRef.current);
  }, [nonce]);

  function syncFromEditor() {
    const editor = editorRef.current;
    if (!editor) return;
    onChangeRef.current(editableHtmlToMarkdown(editor.innerHTML));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const withModifier = event.metaKey || event.ctrlKey;
    if (!withModifier || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === "b") {
      event.preventDefault();
      applyVisualCommand("bold");
      syncFromEditor();
      return;
    }
    if (key === "i") {
      event.preventDefault();
      applyVisualCommand("italic");
      syncFromEditor();
      return;
    }
    if (key === "k") {
      event.preventDefault();
      applyVisualCommand("link");
      syncFromEditor();
    }
  }

  return (
    <div
      id={id}
      ref={editorRef}
      role="textbox"
      aria-label="Body"
      aria-multiline="true"
      contentEditable
      suppressContentEditableWarning
      onInput={syncFromEditor}
      onKeyDown={handleKeyDown}
      onPaste={(event) => {
        event.preventDefault();
        const text = event.clipboardData.getData("text/plain");
        document.execCommand("insertText", false, text);
        const editor = editorRef.current;
        if (!editor) return;
        const markdown = editableHtmlToMarkdown(editor.innerHTML);
        onChangeRef.current(markdown);
        if (markdownContainsTable(markdown)) {
          editor.innerHTML = markdownToEditableHtml(markdown);
        }
      }}
      className={cn(
        "h-[22rem] max-h-[50vh] min-h-[12rem] overflow-y-auto overflow-x-auto rounded-b-md border border-input bg-transparent px-3 py-2 text-[15px] leading-relaxed text-foreground shadow-sm",
        "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
        "[&_strong]:font-semibold [&_b]:font-semibold [&_em]:italic [&_i]:italic",
        "[&_h1]:pt-2 [&_h1]:text-[22px] [&_h1]:font-medium [&_h2]:pt-2 [&_h2]:text-[22px] [&_h2]:font-medium [&_h3]:pt-2 [&_h3]:text-[18px] [&_h3]:font-medium",
        "[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-foreground/25 [&_blockquote]:pl-3",
        "[&_a]:underline [&_code]:rounded [&_code]:bg-foreground/10 [&_code]:px-1 [&_code]:font-mono [&_code]:text-[13px] [&_img]:mt-3 [&_img]:block [&_img]:w-full [&_img]:rounded-xl",
        "[&_figure:has(table)]:my-2 [&_figure:has(table)]:overflow-x-auto",
        "[&_table]:w-full [&_table]:border-collapse [&_table]:text-[13px]",
        "[&_th]:px-2 [&_th]:py-1.5 [&_th]:font-medium [&_th]:text-foreground/70",
        "[&_td]:px-2 [&_td]:py-1.5 [&_td]:text-foreground/80",
        "[&_thead_tr]:border-b [&_thead_tr]:border-foreground/15 [&_tbody_tr]:border-b [&_tbody_tr]:border-foreground/10"
      )}
    />
  );
}, areEditorPropsEqual);

function areEditorPropsEqual(
  previous: { nonce: number; onCommandRef: unknown },
  next: { nonce: number; onCommandRef: unknown }
) {
  return (
    previous.nonce === next.nonce && previous.onCommandRef === next.onCommandRef
  );
}

function applyVisualCommand(command: BlogFormatCommand) {
  document.execCommand("styleWithCSS", false, "false");
  document.execCommand("defaultParagraphSeparator", false, "p");
  if (command === "bold") {
    toggleInline("bold", isBoldElement);
    return;
  }
  if (command === "italic") {
    toggleInline("italic", isItalicElement);
    return;
  }
  if (command === "heading") {
    toggleBlock("h2");
    return;
  }
  if (command === "ul") {
    document.execCommand("insertUnorderedList");
    return;
  }
  if (command === "ol") {
    document.execCommand("insertOrderedList");
    return;
  }
  if (command === "quote") {
    toggleBlock("blockquote");
    return;
  }
  if (command === "code") {
    toggleCode();
    return;
  }
  toggleLink();
}

function toggleInline(
  command: "bold" | "italic",
  match: (element: Element) => boolean
) {
  const formatted = closestMatching(match);
  if (formatted) {
    selectElementContents(formatted);
    document.execCommand(command);
    return;
  }
  document.execCommand(command);
}

function toggleBlock(tag: "h2" | "blockquote") {
  const existing = closestTag(tag);
  if (!existing) {
    document.execCommand("formatBlock", false, tag);
    return;
  }
  document.execCommand("formatBlock", false, "p");
  if (!closestTag(tag)) return;
  const paragraph = document.createElement("p");
  while (existing.firstChild) {
    paragraph.appendChild(existing.firstChild);
  }
  existing.parentNode?.replaceChild(paragraph, existing);
}

function toggleCode() {
  const code = closestInlineCode();
  if (code) {
    unwrapElement(code);
    return;
  }
  wrapSelectionInCode();
}

function closestInlineCode(): Element | null {
  const code = closestTag("code");
  if (!code || code.closest("pre")) return null;
  return code;
}

function toggleLink() {
  if (closestTag("a")) {
    document.execCommand("unlink");
    return;
  }
  const href = window.prompt("Link address", "https://")?.trim();
  if (!href) return;
  document.execCommand("createLink", false, href);
}

function wrapSelectionInCode() {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0);
  if (range.collapsed) expandRangeToWord(range);
  if (range.collapsed) return;
  const code = document.createElement("code");
  try {
    range.surroundContents(code);
  } catch {
    code.textContent = range.toString();
    range.deleteContents();
    range.insertNode(code);
  }
  selectElementContents(code);
}

function expandRangeToWord(range: Range) {
  const node = range.startContainer;
  if (node.nodeType !== Node.TEXT_NODE) return;
  const text = node.textContent ?? "";
  let start = range.startOffset;
  let end = range.endOffset;
  while (start > 0 && /\S/.test(text[start - 1] ?? "")) start -= 1;
  while (end < text.length && /\S/.test(text[end] ?? "")) end += 1;
  if (start === end) return;
  range.setStart(node, start);
  range.setEnd(node, end);
}

function closestTag(tag: string): Element | null {
  return closestMatching((element) => element.tagName.toLowerCase() === tag);
}

function closestMatching(match: (element: Element) => boolean): Element | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const node = selection.anchorNode;
  if (!node) return null;
  let current: Element | null =
    node instanceof Element ? node : node.parentElement;
  const root = document.getElementById("blog-body");
  while (current && current !== root) {
    if (match(current)) return current;
    current = current.parentElement;
  }
  return null;
}

function selectElementContents(element: Element) {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(element);
  selection.removeAllRanges();
  selection.addRange(range);
}

function unwrapElement(element: Element) {
  const parent = element.parentNode;
  if (!parent) return;
  const first = element.firstChild;
  const last = element.lastChild;
  while (element.firstChild) {
    parent.insertBefore(element.firstChild, element);
  }
  parent.removeChild(element);
  if (!first || !last) return;
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.setStartBefore(first);
  range.setEndAfter(last);
  selection.removeAllRanges();
  selection.addRange(range);
}

function isBoldElement(element: Element): boolean {
  if (element.tagName === "B" || element.tagName === "STRONG") return true;
  if (!(element instanceof HTMLElement)) return false;
  const weight = element.style.fontWeight;
  if (weight === "bold") return true;
  const numeric = Number(weight);
  return Number.isFinite(numeric) && numeric >= 600;
}

function isItalicElement(element: Element): boolean {
  if (element.tagName === "I" || element.tagName === "EM") return true;
  if (!(element instanceof HTMLElement)) return false;
  return element.style.fontStyle === "italic";
}
