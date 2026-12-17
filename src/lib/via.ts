/**
 * Where a visitor came from, held in page memory only.
 *
 * Without analytics consent nothing is stored on the device, so the source in
 * the landing URL (utm_source or ref, or the referring site) is kept in this
 * module for the visit. Client-side navigation keeps it; a reload drops it. The
 * login form sends it once, and the server only adds it to the aggregate
 * signups-by-channel count, never to the account.
 */
let via: string | null = null;

export function setVia(value: string | null | undefined): void {
  if (via === null && value) via = value.slice(0, 120);
}

export function getVia(): string | null {
  return via;
}

/** "x / social / launch-week" style label from the parts that exist. */
export function viaLabel(parts: { source?: string; medium?: string; campaign?: string } | null): string | null {
  if (!parts?.source) return null;
  return [parts.source, parts.medium, parts.campaign].filter(Boolean).join(" / ");
}
