import { ImageResponse } from "next/og";
import { findLookupShareByTokenForMeta } from "@/lib/ide/lookup-share-repository";
import { BRAND_NAME } from "@/lib/brand";

export const runtime = "nodejs";
export const alt = `${BRAND_NAME} shared verdict`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const share = await findLookupShareByTokenForMeta(token);

  if (!share) {
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            padding: 72,
            background: "#0B1018",
            color: "#E8EAED",
            fontFamily: "ui-sans-serif, system-ui, sans-serif",
          }}
        >
          <div style={{ fontSize: 28, opacity: 0.55 }}>{BRAND_NAME}</div>
          <div style={{ fontSize: 48, marginTop: 16, fontWeight: 600 }}>
            Shared report unavailable
          </div>
        </div>
      ),
      { ...size }
    );
  }

  const { report, indicatorValue, indicatorType } = share;
  const score = report.verdict?.score;
  const severity = report.verdict?.severityLabel;
  const confidence = report.verdict?.confidence;
  const headline = report.headline?.slice(0, 160) ?? "";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 64,
          background: "linear-gradient(160deg, #0B1018 0%, #121A24 55%, #0E1520 100%)",
          color: "#E8EAED",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          position: "relative",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 24, letterSpacing: 4, textTransform: "uppercase", opacity: 0.55 }}>
            {BRAND_NAME} · Lookup
          </div>
          <div
            style={{
              fontSize: 44,
              fontWeight: 600,
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              lineHeight: 1.2,
            }}
          >
            {indicatorValue}
          </div>
          <div style={{ fontSize: 22, opacity: 0.65, textTransform: "uppercase", letterSpacing: 2 }}>
            {indicatorType}
            {severity ? ` · ${severity}` : ""}
          </div>
        </div>

        <div
          style={{
            position: "absolute",
            right: -20,
            bottom: -10,
            fontSize: 96,
            fontWeight: 700,
            letterSpacing: 14,
            color: "rgba(232,234,237,0.06)",
            transform: "rotate(-18deg)",
          }}
        >
          {BRAND_NAME.toUpperCase()}
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 40 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, maxWidth: 720 }}>
            <div style={{ fontSize: 26, lineHeight: 1.35, opacity: 0.88 }}>{headline}</div>
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              padding: "20px 28px",
              borderRadius: 20,
              border: "1px solid rgba(232,234,237,0.14)",
              background: "rgba(232,234,237,0.04)",
              minWidth: 200,
            }}
          >
            <div style={{ fontSize: 18, opacity: 0.55, letterSpacing: 2, textTransform: "uppercase" }}>
              Score
            </div>
            <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1, marginTop: 4 }}>
              {score != null ? String(score) : "—"}
            </div>
            {confidence != null && (
              <div style={{ fontSize: 20, opacity: 0.65, marginTop: 8 }}>
                Confidence {confidence}%
              </div>
            )}
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
