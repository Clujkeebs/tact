"use client";

/**
 * Last-resort boundary: the root layout itself failed, so this page owns the
 * whole document. Styles are inline because the normal stylesheet may not have
 * loaded; the colours and type match the brand.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const mono = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  const heading = '"Instrument Serif", Georgia, "Times New Roman", serif';
  const body = '"Inter", ui-sans-serif, system-ui, sans-serif';

  return (
    <html lang="en">
      <head>
        <title>Something broke · Tact</title>
        <meta name="robots" content="noindex" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>{`
          @font-face {
            font-family: "Instrument Serif";
            font-style: normal;
            font-weight: 400;
            font-display: swap;
            src: url("/fonts/instrument-serif-latin.woff2") format("woff2");
          }
          @font-face {
            font-family: "Inter";
            font-style: normal;
            font-weight: 400 600;
            font-display: swap;
            src: url("/fonts/inter-latin.woff2") format("woff2");
          }
          :root { color-scheme: dark; }
          * { box-sizing: border-box; }
          body {
            margin: 0; min-height: 100vh; background: #0C0A09; color: #FAFAF9;
            font-family: ${body}; -webkit-font-smoothing: antialiased;
          }
          .wrap { max-width: 1152px; margin: 0 auto; padding: 96px 24px; }
          .eyebrow { font-family: ${mono}; font-size: 11px; letter-spacing: .18em; text-transform: uppercase; color: #A8A29E; }
          .code { font-family: ${heading};  font-weight: 400; font-size: clamp(72px, 16vw, 144px); line-height: .85; letter-spacing: -.04em; color: #FAFAF9; margin: 12px 0 0; }
          h1 { font-family: ${heading}; font-size: 36px; line-height: 1.1; letter-spacing: -.03em; margin: 28px 0 0; }
          p { max-width: 560px; color: #A8A29E; line-height: 1.65; font-size: 16px; }
          .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 32px; }
          a, button { font: inherit; border-radius: 12px; padding: 12px 20px; cursor: pointer; text-decoration: none; }
          .primary { background: #FAFAF9; color: #0C0A09; border: 1px solid #FAFAF9; font-weight: 500; }
          .ghost { background: transparent; color: #FAFAF9; border: 1px solid #665D57; }
          .digest { font-family: ${mono}; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: #A8A29E; margin-top: 16px; }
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
