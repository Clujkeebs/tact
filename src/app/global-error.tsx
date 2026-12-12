"use client";

import brand from "@/data/brand.generated.json";
import { brandFontFaces } from "@/lib/brand-fonts";

/**
 * Last-resort boundary: the root layout itself failed, so this page owns the
 * whole document. Styles are inline because the normal stylesheet may not have
 * loaded; the colours and faces come from the generated brand, so they follow
 * `npm run brand` like the rest of the site.
 */
const roles = brand.palette.roles;
const faces = brandFontFaces(brand)
  .filter((face) => face.role !== "mono" && face.style === "normal" && face.weight === 400)
  .map(
    (face) =>
      `@font-face { font-family: "${face.family}"; font-style: normal; font-weight: 400; font-display: swap; src: url("${face.path}") format("woff2"); }`,
  )
  .join("\n");

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const mono = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  const heading = `"${brand.font.heading.family}", Georgia, "Times New Roman", serif`;
  const body = `"${brand.font.body.family}", ui-sans-serif, system-ui, sans-serif`;

  return (
    <html lang="en">
      <head>
        <title>Something broke · Tact</title>
        <meta name="robots" content="noindex" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>{`
          ${faces}
          :root { color-scheme: dark; }
          * { box-sizing: border-box; }
          body {
            margin: 0; min-height: 100vh; background: ${roles.background}; color: ${roles.text};
            font-family: ${body}; -webkit-font-smoothing: antialiased;
          }
          .wrap { max-width: 1152px; margin: 0 auto; padding: 96px 24px; }
          .eyebrow { font-family: ${mono}; font-size: 11px; letter-spacing: .18em; text-transform: uppercase; color: ${roles.textMuted}; }
          .code { font-family: ${heading};  font-weight: 400; font-size: clamp(72px, 16vw, 144px); line-height: .85; letter-spacing: -.04em; color: ${roles.text}; margin: 12px 0 0; }
          h1 { font-family: ${heading}; font-size: 36px; line-height: 1.1; letter-spacing: -.03em; margin: 28px 0 0; }
          p { max-width: 560px; color: ${roles.textMuted}; line-height: 1.65; font-size: 16px; }
          .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 32px; }
          a, button { font: inherit; border-radius: 12px; padding: 12px 20px; cursor: pointer; text-decoration: none; }
          .primary { background: ${roles.accent}; color: ${roles.accentText}; border: 1px solid ${roles.accent}; font-weight: 500; }
          .ghost { background: transparent; color: ${roles.text}; border: 1px solid ${roles.border}; }
          .digest { font-family: ${mono}; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: ${roles.textMuted}; margin-top: 16px; }
          .links { margin-top: 48px; padding-top: 24px; border-top: 1px solid rgba(87,97,107,.4); font-family: ${mono}; font-size: 11px; letter-spacing: .1em; text-transform: uppercase; display: flex; gap: 24px; }
        `}</style>
      </head>
      <body>
        <main className="wrap">
          <p className="eyebrow">Something broke</p>
          <p className="code">500</p>
          <h1>That one is on us.</h1>
          <p>
            The site failed before it could render. Nothing you did caused it, and your account and API keys are
            safe. Try again, or come back in a minute.
          </p>
          {error.digest ? <p className="digest">Digest {error.digest}</p> : null}
          <div className="actions">
            <button type="button" className="primary" onClick={() => reset()}>
              Try again
            </button>
            <a className="ghost" href="/">
              Back home
            </a>
          </div>
          <div className="links">
            <a href="/docs" style={{ color: "inherit" }}>
              Docs
            </a>
            <a href="/blog" style={{ color: "inherit" }}>
              Blog
            </a>
            <a href="/api/health" style={{ color: "inherit" }}>
              Status
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
