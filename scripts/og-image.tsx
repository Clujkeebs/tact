/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import brand from "../src/data/brand.generated.json";
import { ogHeadingFontPath } from "../src/lib/brand-fonts";

const size = { width: 1200, height: 630 };

/**
 * Renders the shared social card to `public/opengraph-image.png` (npm run og).
 *
 * It is generated ahead of time rather than served by a route: the card never
 * changes per request, and `next/og` would add its renderer, WASM and fallback
 * font to the server bundle, which Freebuff Sites (Cloudflare Workers) rejects.
 *
 * Shared social card. It loads the brand serif from `public/fonts` and uses it
 * throughout: Satori has no system fonts, so the card ships exactly one face and
 * never silently falls back.
 */
function opengraphImage() {
  const { roles } = brand.palette;
  const heading = readFileSync(join(process.cwd(), "public", ogHeadingFontPath(brand)));
  const family = brand.font.heading.family;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: roles.background,
          color: roles.text,
          padding: "64px 72px",
          fontFamily: family,
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            backgroundImage: `linear-gradient(to right, ${roles.border}22 1px, transparent 1px), linear-gradient(to bottom, ${roles.border}22 1px, transparent 1px)`,
            backgroundSize: "72px 72px",
          }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 16, position: "relative" }}>
          <div style={{ display: "flex", flexWrap: "wrap", width: 34, height: 34, gap: 5 }}>
            <div style={{ width: 14, height: 14, background: roles.accent, borderRadius: 3 }} />
            <div style={{ width: 14, height: 14, background: `${roles.accent}55`, borderRadius: 3 }} />
            <div style={{ width: 14, height: 14, background: `${roles.accent}55`, borderRadius: 3 }} />
            <div style={{ width: 14, height: 14, background: roles.accent, borderRadius: 3 }} />
          </div>
          <div style={{ fontSize: 40, letterSpacing: "-0.02em" }}>tact</div>
          <div
            style={{
              marginLeft: 12,
              fontSize: 14,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: roles.textMuted,
            }}
          >
            MCP + REST
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", position: "relative" }}>
          <div
            style={{
              fontSize: 18,
              color: roles.textMuted,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
            }}
          >
            Design judgement for AI agents
          </div>
          <div
            style={{
              marginTop: 18,
              fontSize: 78,
              lineHeight: 1.02,
              letterSpacing: "-0.03em",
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
            borderTop: `1px solid ${roles.border}66`,
            paddingTop: 24,
            fontSize: 16,
            color: roles.textMuted,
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
          <div style={{ display: "flex", color: roles.text }}>
            {brand.font.heading.family} / {brand.font.body.family} · {brand.palette.name}
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [{ name: family, data: heading, style: "normal", weight: 400 }],
    },
  );
}

void opengraphImage()
  .arrayBuffer()
  .then((bytes) => {
    const png = Buffer.from(bytes);
    writeFileSync(join(process.cwd(), "public/opengraph-image.png"), png);
    console.log(`wrote public/opengraph-image.png (${png.byteLength} bytes)`);
  });
