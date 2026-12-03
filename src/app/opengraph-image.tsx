import { ImageResponse } from "next/og";

export const alt = "Taste — design and conversion intelligence for AI agents";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Shared social card. No remote fonts: it must render at build time, offline. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0A0B0C",
          color: "#F3F4EF",
          padding: "64px 72px",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            backgroundImage:
              "linear-gradient(to right, rgba(87,97,107,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(87,97,107,0.16) 1px, transparent 1px)",
            backgroundSize: "64px 64px",
          }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 16, position: "relative" }}>
          <div style={{ display: "flex", width: 34, height: 34, gap: 5 }}>
            <div style={{ width: 14, height: 14, background: "#D8F45C", borderRadius: 3 }} />
            <div style={{ width: 14, height: 14, background: "rgba(216,244,92,0.4)", borderRadius: 3 }} />
            <div style={{ width: 14, height: 14, background: "rgba(216,244,92,0.4)", borderRadius: 3 }} />
            <div style={{ width: 14, height: 14, background: "#D8F45C", borderRadius: 3 }} />
          </div>
          <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: "-0.02em" }}>taste</div>
          <div
            style={{
              marginLeft: 12,
              fontSize: 15,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "#A6ABA2",
            }}
          >
            MCP + REST
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", position: "relative" }}>
          <div style={{ fontSize: 24, color: "#D8F45C", letterSpacing: "0.02em" }}>
            Design &amp; conversion intelligence
          </div>
          <div
            style={{
              marginTop: 18,
              fontSize: 76,
              lineHeight: 1.02,
              letterSpacing: "-0.035em",
              fontWeight: 600,
              maxWidth: 900,
            }}
          >
            Your agent can build a page. Give it taste.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid rgba(87,97,107,0.45)",
            paddingTop: 24,
            fontSize: 20,
            color: "#A6ABA2",
            position: "relative",
          }}
        >
          <div style={{ display: "flex", gap: 28 }}>
            <span>Fonts</span>
            <span>Colour</span>
            <span>Copy</span>
            <span>Layout</span>
            <span>Audit</span>
          </div>
          <div style={{ display: "flex", color: "#F3F4EF" }}>Every tool, one key</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
