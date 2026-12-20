const id = process.env.NEXT_PUBLIC_TACT_GA4_MEASUREMENT_ID ?? "";
export const GA4_ID = process.env.NEXT_PUBLIC_TACT_GA4_ENABLED === "true" && /^G-[A-Z0-9]{6,12}$/.test(id) ? id : "";

const PUBLIC_ROUTES = new Set(["/", "/docs", "/prompts", "/pricing", "/login"]);

/** Never transmit a query, fragment, dynamic slug, or authenticated route. */
export function publicPageLocation(path: string): string | null {
  return PUBLIC_ROUTES.has(path) ? `https://www.tactmcp.com${path}` : null;
}
