import type { Metadata, Viewport } from "next";
import brand from "@/data/brand.generated.json";
import { appUrl } from "@/lib/env";
import "./globals.css";

const headingFontUrl = brand.font.heading.google_fonts_url;
const bodyFontUrl = brand.font.body.google_fonts_url;

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: {
    default: "Taste — design & conversion intelligence for AI agents",
    template: "%s · Taste",
  },
  description:
    "Taste is the design and conversion intelligence API for coding agents. Six tools return structured JSON for type, colour, copy, imagery, layout and CRO audits — WCAG-checked and cacheable.",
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
      "Six tools for type, colour, copy, imagery, layout and CRO audits. MCP + REST, WCAG-checked.",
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
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* The exact URLs pick_fonts returned for this site's pairing. */}
        <link rel="stylesheet" href={headingFontUrl} />
        <link rel="stylesheet" href={bodyFontUrl} />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
