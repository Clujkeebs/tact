import type { Metadata, Viewport } from "next";
import { AcquisitionCapture } from "@/components/acquisition-capture";
import { AnalyticsConsent } from "@/components/analytics-consent";
import { GoogleAnalytics } from "@/components/google-analytics";
import { XPixel } from "@/components/x-pixel";
import brand from "@/data/brand.generated.json";
import { brandFontFaces } from "@/lib/brand-fonts";
import { appUrl } from "@/lib/env";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE } from "@/lib/seo";
import "./fonts.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: {
    default: SITE_TITLE,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "MCP server",
    "coding agent manager",
    "agent rules and memory",
    "agent skills",
    "MCP plugins and connectors",
    "Claude Code",
    "Codex",
    "page audit",
  ],
  authors: [{ name: "Tact" }],
  openGraph: {
    type: "website",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: appUrl(),
    siteName: "Tact",
  },
  twitter: {
    card: "summary_large_image",
    site: "@samuel_hustles",
    creator: "@samuel_hustles",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: brand.palette.roles.background,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="scroll-smooth">
      <head>
        {/* Self-hosted brand fonts: preload the faces used above the fold. */}
        {brandFontFaces(brand)
          .filter((face) => face.role === "heading" || (face.role === "body" && face.weight === 400))
          .map((face) => (
            <link
              key={face.path}
              rel="preload"
              href={face.path}
              as="font"
              type="font/woff2"
              crossOrigin="anonymous"
            />
          ))}
      </head>
      <body>
        <a
          href="#main-content"
          className="fixed left-4 top-4 z-[60] -translate-y-24 rounded-control bg-accent px-4 py-2.5 text-sm font-medium text-accent-ink transition focus:translate-y-0"
        >
          Skip to content
        </a>
        {children}
        <AcquisitionCapture />
        <AnalyticsConsent />
        <XPixel />
        <GoogleAnalytics />
      </body>
    </html>
  );
}
