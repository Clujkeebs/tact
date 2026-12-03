import type { Metadata, Viewport } from "next";
import { AnalyticsConsent } from "@/components/analytics-consent";
import brand from "@/data/brand.generated.json";
import { appUrl } from "@/lib/env";
import "./fonts.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: {
    default: "Taste — design & conversion intelligence for AI agents",
    template: "%s · Taste",
  },
  description:
    "Taste is the design and conversion intelligence API for coding agents. The tools return structured JSON for type, colour, copy, imagery, layout and CRO audits — WCAG-checked and cacheable.",
  keywords: [
    "MCP server",
    "design API",
    "conversion rate optimization",
    "font pairing API",
    "accessible colour palette",
    "AI agent tools",
  ],
  authors: [{ name: "Taste" }],
  openGraph: {
    type: "website",
    title: "Taste — design & conversion intelligence for AI agents",
    description:
      "Give your agent taste: fonts, colour, copy, imagery, layout and page audits as structured JSON over MCP or REST.",
    url: appUrl(),
    siteName: "Taste",
  },
  twitter: {
    card: "summary_large_image",
    title: "Taste — design & conversion intelligence for AI agents",
    description:
      "Tools for type, colour, copy, imagery, layout and CRO audits. MCP + REST, WCAG-checked.",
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
        {/* Self-hosted brand fonts: preload the two above-the-fold faces. */}
        <link
          rel="preload"
          href="/fonts/space-grotesk-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/inter-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        {children}
        <AnalyticsConsent />
      </body>
    </html>
  );
}
