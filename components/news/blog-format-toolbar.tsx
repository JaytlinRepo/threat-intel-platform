"use client";

import { Button } from "@/components/ui/button";
import type { BlogFormatCommand } from "@/lib/news/blog-format";

const COMMANDS: { command: BlogFormatCommand; label: string }[] = [
  { command: "bold", label: "Bold" },
  { command: "italic", label: "Italic" },
  { command: "heading", label: "Heading" },
  { command: "ul", label: "List" },
  { command: "ol", label: "Numbered" },
  { command: "quote", label: "Quote" },
  { command: "link", label: "Link" },
  { command: "code", label: "Code" },
];

export function BlogFormatToolbar({
  onCommand,
}: {
  onCommand: (command: BlogFormatCommand) => void;
}) {
  return (
    <div
      className="flex flex-wrap gap-1.5 rounded-t-md border border-b-0 border-input bg-foreground/[0.03] px-2 py-2"
      role="toolbar"
      aria-label="Text formatting"
    >
      {COMMANDS.map((item) => (
        <Button
          key={item.command}
          type="button"
          variant="outline"
          size="sm"
          className="h-8 text-[13px]"
          onMouseDown={(event) => {
            event.preventDefault();
            onCommand(item.command);
          }}
        >
          {item.label}
        </Button>
      ))}
    </div>
  );
}
