// Channel-agnostic delivery formatting for intelligence alerts. Turns an
// IntelligenceAlert into a message ready to push to the tools a SOC lives in
// (Slack, generic webhook, email, SIEM annotation). Pure — the transport
// (webhook POST / Graph / Event Hub) is a thin wrapper over these payloads.

import type { AlertSeverity, IntelligenceAlert } from "./intelligence-alert";

const SEVERITY_ICON: Record<AlertSeverity, string> = {
  critical: "🔴",
  high: "🟠",
  medium: "🔵",
};

const KIND_LABEL: Record<IntelligenceAlert["kind"], string> = {
  escalate: "Escalate",
  net_new: "Net-new",
  watch: "Watch",
};

export interface AlertDeliveryContext {
  tenantName?: string;
  /** Base URL for a deep link to the indicator, e.g. "https://app/…/indicators". */
  indicatorLinkBase?: string;
}

/** Normalized payload other channel formatters build from. */
export interface AlertDeliveryPayload {
  severity: AlertSeverity;
  kind: IntelligenceAlert["kind"];
  title: string;
  reasons: string[];
  recommendedAction: string;
  relevance: number;
  link?: string;
}

export function alertLink(alert: IntelligenceAlert, ctx?: AlertDeliveryContext): string | undefined {
  if (!ctx?.indicatorLinkBase) return undefined;
  return `${ctx.indicatorLinkBase.replace(/\/$/, "")}/${alert.indicatorId}`;
}

export function buildAlertPayload(
  alert: IntelligenceAlert,
  ctx?: AlertDeliveryContext
): AlertDeliveryPayload {
  const scope = ctx?.tenantName ? ` · ${ctx.tenantName}` : "";
  return {
    severity: alert.severity,
    kind: alert.kind,
    title: `${SEVERITY_ICON[alert.severity]} ${alert.severity.toUpperCase()} · ${KIND_LABEL[alert.kind]}${scope} — ${alert.headline}`,
    reasons: alert.reasons,
    recommendedAction: alert.recommendedAction,
    relevance: alert.relevance,
    link: alertLink(alert, ctx),
  };
}

/** Plain text — email / SMS / generic webhook / SIEM annotation. */
export function formatAlertPlainText(alert: IntelligenceAlert, ctx?: AlertDeliveryContext): string {
  const p = buildAlertPayload(alert, ctx);
  const lines = [
    p.title,
    "",
    ...p.reasons.map((r) => `• ${r}`),
    "",
    `Recommended: ${p.recommendedAction} (you decide the action)`,
  ];
  if (p.link) lines.push("", p.link);
  return lines.join("\n");
}

/** Slack Block Kit message. */
export function formatAlertSlackBlocks(
  alert: IntelligenceAlert,
  ctx?: AlertDeliveryContext
): { text: string; blocks: Array<Record<string, unknown>> } {
  const p = buildAlertPayload(alert, ctx);
  const blocks: Array<Record<string, unknown>> = [
    { type: "header", text: { type: "plain_text", text: p.title.slice(0, 150), emoji: true } },
    {
      type: "section",
      text: { type: "mrkdwn", text: p.reasons.map((r) => `• ${r}`).join("\n") },
    },
    {
      type: "context",
      elements: [
        { type: "mrkdwn", text: `*Recommended:* ${p.recommendedAction} — _you decide the action_` },
      ],
    },
  ];
  if (p.link) {
    blocks.push({
      type: "actions",
      elements: [
        {
          type: "button",
          text: { type: "plain_text", text: "Open in Intellescope" },
          url: p.link,
        },
      ],
    });
  }
  return { text: p.title, blocks };
}

/** Generic JSON webhook body — for a SIEM/SOAR/ticketing inbound. */
export function formatAlertWebhookBody(
  alert: IntelligenceAlert,
  ctx?: AlertDeliveryContext
): Record<string, unknown> {
  const p = buildAlertPayload(alert, ctx);
  return {
    source: "intellescope",
    severity: p.severity,
    kind: p.kind,
    indicatorId: alert.indicatorId,
    indicator: alert.indicatorValue,
    indicatorType: alert.indicatorType,
    headline: alert.headline,
    relevance: alert.relevance,
    reasons: alert.reasons,
    recommendedAction: alert.recommendedAction,
    link: p.link,
  };
}
