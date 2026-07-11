/**
 * Analyze user-uploaded artifacts (files/images) for the Lookup agent.
 * Deterministic IOC extraction always runs; when a vision-capable model is
 * configured it upgrades to a full read (OCR of screenshots, phishing triage).
 */

import { runHybridTask } from "./run-hybrid-task";
import type { ChatContentPart } from "@/lib/server/azure-openai";
import {
  AGENT_ATTACHMENT_ANALYZE_SYSTEM_PROMPT,
  buildAttachmentAnalyzeUserPrompt,
} from "./prompts/agent-attachment-analyze";
import { sanitizeAgentReplyProse } from "@/lib/agent/agent-reply-sanitize";
import {
  extractIocsFromText,
  sortExtractedIocs,
  type ExtractedIoc,
} from "@/lib/agent/attachments";

/** Cap text fed into the prompt so a huge log can't blow the token budget. */
const MAX_ARTIFACT_PROMPT_CHARS = 12_000;

export interface AnalyzeAttachmentInput {
  name: string;
  kind: "image" | "text";
  mimeType: string;
  text?: string;
  dataUrl?: string;
}

export interface AnalyzeAttachmentsResult {
  prose: string;
  source: "azure" | "deterministic";
  iocs: ExtractedIoc[];
}

const IOC_TYPE_LABEL: Record<string, string> = {
  ip: "IPs",
  domain: "Domains",
  url: "URLs",
  hash_sha256: "SHA-256 hashes",
  hash_md5: "MD5 hashes",
  email: "Emails",
};

function groupIocs(iocs: ExtractedIoc[]): string {
  const groups = new Map<string, string[]>();
  for (const ioc of sortExtractedIocs(iocs)) {
    const label = IOC_TYPE_LABEL[ioc.type] ?? ioc.type;
    const list = groups.get(label) ?? [];
    list.push(ioc.value);
    groups.set(label, list);
  }
  return Array.from(groups.entries())
    .map(([label, values]) => `**${label} (${values.length})**\n${values.map((v) => `• ${v}`).join("\n")}`)
    .join("\n\n");
}

/** No-model summary — still useful for text/IOC files. */
function buildDeterministic(
  attachments: AnalyzeAttachmentInput[],
  iocs: ExtractedIoc[]
): string {
  const hasImage = attachments.some((a) => a.kind === "image");
  const names = attachments.map((a) => a.name).join(", ");

  if (iocs.length > 0) {
    return [
      `I pulled ${iocs.length} indicator${iocs.length === 1 ? "" : "s"} out of ${names}:`,
      "",
      groupIocs(iocs),
      "",
      "Want me to look these up or build a collection from them?",
    ].join("\n");
  }

  if (hasImage) {
    return [
      `I received ${names}, but image reading isn't available right now, so I can't OCR it.`,
      "If you can paste the text (the sender, links, or any IOCs), I'll analyze and look them up.",
    ].join("\n");
  }

  return `I didn't find any indicators in ${names}. If it's a report, paste the section with the IOCs and I'll extract them.`;
}

function truncate(text: string): string {
  return text.length > MAX_ARTIFACT_PROMPT_CHARS
    ? `${text.slice(0, MAX_ARTIFACT_PROMPT_CHARS)}\n…[truncated]`
    : text;
}

export async function analyzeAgentAttachments(input: {
  question: string;
  attachments: AnalyzeAttachmentInput[];
  signal?: AbortSignal;
}): Promise<AnalyzeAttachmentsResult> {
  const textArtifacts = input.attachments
    .filter((a) => a.kind === "text" && a.text)
    .map((a) => ({ name: a.name, text: truncate(a.text!) }));
  const images = input.attachments.filter((a) => a.kind === "image" && a.dataUrl);

  const combinedText = textArtifacts.map((a) => a.text).join("\n");
  const iocs = extractIocsFromText(combinedText);
  const extractedIocsJson = JSON.stringify(sortExtractedIocs(iocs).map((i) => `${i.type}:${i.value}`));

  const result = await runHybridTask<string>({
    task: "agent.analyze_attachment",
    buildDeterministic: () => buildDeterministic(input.attachments, iocs),
    buildAzureRequest: () => {
      const userContent: ChatContentPart[] = [
        {
          type: "text",
          text: buildAttachmentAnalyzeUserPrompt({
            question: input.question,
            textArtifacts,
            imageNames: images.map((i) => i.name),
            extractedIocsJson,
          }),
        },
        ...images.map(
          (img): ChatContentPart => ({ type: "image", dataUrl: img.dataUrl! })
        ),
      ];
      return {
        messages: [
          { role: "system", content: AGENT_ATTACHMENT_ANALYZE_SYSTEM_PROMPT },
          { role: "user", content: userContent },
        ],
      };
    },
    parseAzure: (content) => {
      const trimmed = content.trim();
      return trimmed.length > 0 ? trimmed : null;
    },
    signal: input.signal,
  });

  return {
    prose: sanitizeAgentReplyProse(result.value),
    source: result.source,
    iocs: sortExtractedIocs(iocs),
  };
}
