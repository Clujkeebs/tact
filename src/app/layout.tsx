import type { Metadata, Viewport } from "next";
import { AcquisitionCapture } from "@/components/acquisition-capture";
import { AnalyticsConsent } from "@/components/analytics-consent";
import { GoogleAnalytics } from "@/components/google-analytics";
import { XPixel } from "@/components/x-pixel";
import brand from "@/data/brand.generated.json";
import { ANALYTICS_CONSENT_COOKIE } from "@/lib/analytics";
import { brandFontFaces } from "@/lib/brand-fonts";
import { appUrl } from "@/lib/env";
import { GA4_ID } from "@/lib/ga4-config";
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

/**
 * Runs before the first paint and marks a visitor who has not answered the
 * analytics question, so the row the consent bar will fill is already held open
 * and the page does not jump when the bar arrives. It asks what hasNoChoice()
 * in analytics-consent.tsx asks: change one, change the other. Reading the
 * cookie on the server instead would stop every page from being prerendered.
 */
const CONSENT_ROW_SCRIPT = `(function(){try{var c=document.cookie,p=c.split(";"),v=null,i,k,x;for(i=0;i<p.length;i++){k=p[i].indexOf("=");if(k<0||p[i].slice(0,k).trim()!==${JSON.stringify(ANALYTICS_CONSENT_COOKIE)})continue;x=p[i].slice(k+1).trim();try{x=decodeURIComponent(x)}catch(e){}if(x==="granted"||x==="denied"){v=x;break}}var g=${JSON.stringify(GA4_ID)};if(v===null||(g&&navigator.globalPrivacyControl!==true&&v==="granted"&&c.split(/;\\s*/).indexOf("tact_ga4_consent="+g)<0))document.documentElement.setAttribute("data-consent","ask")}catch(e){}})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The script above adds an attribute to <html> before React takes over.
    <html lang="en" className="scroll-smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: CONSENT_ROW_SCRIPT }} />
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
        {/* Takes a row of its own while it has focus: it cannot cover the header. */}
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        {/* Above the page and in its flow, so it covers no control. */}
        <AnalyticsConsent />
        {children}
        <AcquisitionCapture />
        <XPixel />
        <GoogleAnalytics />
      </body>
    </html>
  );
}
