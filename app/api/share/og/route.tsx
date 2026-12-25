import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BRAND_DOMAIN, BRAND_NAME, BRAND_WORDMARK } from "@/lib/brand-constants";
import { resolveSharePage, shareOgCardCopy } from "@/lib/share/resolve-page";
import { SHARE_OG_SIZE } from "@/lib/share/share-urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function loadGlobeMark(): Promise<string | null> {
  try {
    const bytes = await readFile(join(process.cwd(), "public/brand/globe-mark.png"));
    return `data:image/png;base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const path = new URL(request.url).searchParams.get("path") ?? "";
  const page = await resolveSharePage(path);
  if (!page) {
    return new Response("Not found", { status: 404 });
  }

  const logoSrc = await loadGlobeMark();
  const card = shareOgCardCopy(page);
  const title =
    card.title.length > 110 ? `${card.title.slice(0, 107).trimEnd()}…` : card.title;
  const dek =
    card.dek.length > 180 ? `${card.dek.slice(0, 177).trimEnd()}…` : card.dek;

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
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {logoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoSrc} width={56} height={56} alt="" />
          ) : null}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div
              style={{
                fontSize: 22,
                fontWeight: 700,
                letterSpacing: 6,
                textTransform: "uppercase",
              }}
            >
              {BRAND_WORDMARK}
            </div>
            <div
              style={{
                fontSize: 18,
                letterSpacing: 3,
                textTransform: "uppercase",
                opacity: 0.55,
              }}
            >
              {card.eyebrow}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 980 }}>
          <div style={{ fontSize: 52, fontWeight: 600, lineHeight: 1.12 }}>{title}</div>
          {dek ? (
            <div style={{ fontSize: 26, lineHeight: 1.35, opacity: 0.78 }}>{dek}</div>
          ) : null}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 20,
            opacity: 0.62,
          }}
        >
          <div style={{ display: "flex" }}>{`Shared from ${BRAND_NAME}`}</div>
          <div style={{ display: "flex" }}>{BRAND_DOMAIN}</div>
        </div>
      </div>
    ),
    {
      ...SHARE_OG_SIZE,
      headers: {
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      },
    }
  );
}
