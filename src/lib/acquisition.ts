import { parseConsentCookie } from "./analytics";
import type { Acquisition } from "./types";

/**
 * First-touch campaign attribution.
 *
 * Paid traffic is only manageable if a signup can be traced back to the ad that
 * produced it. The browser keeps one small first-party cookie with the campaign
 * labels from the link that first brought the visitor here (or the referring
 * site's host when there are no labels). The account stores that snapshot once,
 * on creation, so a later visit cannot rewrite history.
 *
 * What this deliberately is not:
 *   - no identifier, so the row cannot follow anyone around the web;
 *   - no third-party or advertising cookie, and nothing is shared with a network;
 *   - no page views, clicks or behaviour, only the labels already in the URL.
 * It uses the same analytics consent as the four product events: if the visitor
 * declines, no attribution cookie is written at all. /privacy lists it as a
 * first-party measurement cookie.
 */

export const ACQUISITION_COOKIE = "tact_acq";
export const ACQUISITION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/**
 * Campaign measurement shares the analytics consent. A visitor who declined
 * must not receive the attribution cookie, even though it carries no identifier.
 */
export function acquisitionAllowed(cookieHeader: string | null | undefined): boolean {
  if (!cookieHeader) return false;
  return parseConsentCookie(cookieHeader) === "granted";
}

const MAX_LABEL = 64;
const MAX_HOST = 120;
const MAX_PATH = 120;
/** URL labels are lowercased: campaigns must match the exported UTM convention. */
const LABEL_PATTERN = /^[a-z0-9][a-z0-9 ._~:+-]*$/;
const HOST_PATTERN = /^[a-z0-9.-]{1,120}$/;
const PATH_PATTERN = /^\/[A-Za-z0-9._~\-/]*$/;

function cleanLabel(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const normalized = value.trim().toLowerCase().replace(/\s+/g, " ").slice(0, MAX_LABEL);
  if (!normalized || !LABEL_PATTERN.test(normalized)) return undefined;
  return normalized;
}

function cleanPath(value: string | null | undefined): string | undefined {
  if (!value || !value.startsWith("/")) return undefined;
  const pathOnly = value.split(/[?#]/)[0].slice(0, MAX_PATH);
  if (!pathOnly || !PATH_PATTERN.test(pathOnly)) return undefined;
  return pathOnly;
}

function cleanHost(value: string | null | undefined, selfHost?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    const host = url.hostname.toLowerCase().replace(/^www\./, "").slice(0, MAX_HOST);
    if (!HOST_PATTERN.test(host)) return undefined;
    if (selfHost && host === selfHost.toLowerCase().replace(/^www\./, "")) return undefined;
    return host;
  } catch {
    return undefined;
  }
}

/** Validate anything that arrived from a cookie, not just what we wrote. */
export function sanitizeAcquisition(value: unknown): Acquisition | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const source = cleanLabel(typeof raw.source === "string" ? raw.source : null);
  if (!source) return null;

  const result: Acquisition = { source };
  for (const key of ["medium", "campaign", "content", "term"] as const) {
    const label = cleanLabel(typeof raw[key] === "string" ? (raw[key] as string) : null);
    if (label) result[key] = label;
  }
  const referrer = cleanHost(typeof raw.referrer === "string" ? raw.referrer : null);
  if (referrer) result.referrer = referrer;

  const landing = cleanPath(typeof raw.landing_path === "string" ? raw.landing_path : null);
  if (landing) result.landing_path = landing;

  const capturedAt =
    typeof raw.captured_at === "string" && Number.isFinite(Date.parse(raw.captured_at))
      ? new Date(raw.captured_at).toISOString()
      : undefined;
  if (capturedAt) result.captured_at = capturedAt;

  return result;
}

/**
 * Derive the attribution snapshot from a landing URL and the referring URL.
 * Returns null when there is nothing to attribute, so a direct visitor does not
 * get a cookie they never needed.
 */
export function acquisitionFromUrl(href: string, referrer = "", now = new Date()): Acquisition | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }

  const params = url.searchParams;
  // A link from one page of this site to another is not an external source.
  const referrerSource = cleanHost(referrer, url.hostname);
  const source =
    cleanLabel(params.get("utm_source")) ?? cleanLabel(params.get("ref")) ?? referrerSource;
  if (!source) return null;

  const acquisition: Acquisition = {
    source,
    landing_path: cleanPath(url.pathname) ?? "/",
    captured_at: now.toISOString(),
  };
  const medium = cleanLabel(params.get("utm_medium"));
  const campaign = cleanLabel(params.get("utm_campaign"));
  const content = cleanLabel(params.get("utm_content"));
  const term = cleanLabel(params.get("utm_term"));
  if (medium) acquisition.medium = medium;
  if (campaign) acquisition.campaign = campaign;
  if (content) acquisition.content = content;
  if (term) acquisition.term = term;
  if (referrerSource) acquisition.referrer = referrerSource;
  return acquisition;
}

export function encodeAcquisitionCookie(acquisition: Acquisition): string {
  return encodeURIComponent(JSON.stringify(acquisition));
}

export function decodeAcquisitionCookie(value: string | null | undefined): Acquisition | null {
  if (!value) return null;
  try {
    return sanitizeAcquisition(JSON.parse(decodeURIComponent(value)));
  } catch {
    return null;
  }
}

/** Read `tact_acq` from a request `Cookie` header (or `document.cookie`). */
export function readAcquisitionCookie(cookieHeader: string | null | undefined): Acquisition | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== ACQUISITION_COOKIE) continue;
    return decodeAcquisitionCookie(part.slice(index + 1).trim());
  }
  return null;
}

/**
 * First-touch only: the browser must not overwrite an existing snapshot, or a
 * retargeting link could steal credit from the campaign that actually converted.
 */
export function acquisitionCookie(acquisition: Acquisition, secure = false): string {
  return `${ACQUISITION_COOKIE}=${encodeAcquisitionCookie(acquisition)}; Path=/; Max-Age=${ACQUISITION_MAX_AGE_SECONDS}; SameSite=Lax${secure ? "; Secure" : ""}`;
}
