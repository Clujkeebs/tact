import { isIP, type LookupFunction } from "node:net";
import type { Agent } from "undici";
import { isWorkersRuntime } from "./runtime";
import { logSuppressed } from "./suppressed";

/**
 * SSRF-safe HTML fetcher for `audit_page`.
 *
 * The audit tool accepts arbitrary URLs from agents, which makes it a classic
 * SSRF vector (http://169.254.169.254/metadata, http://localhost:5432, …).
 * We resolve DNS first, reject private/loopback/link-local ranges, follow
 * redirects manually while re-checking every hop, cap the body size and time,
 * and refuse non-HTML responses.
 *
 * On Cloudflare Workers (Freebuff Sites) there is no DNS API or socket-level
 * agent, and outbound `fetch` cannot reach private networks or the host. There
 * the literal hostname/IP checks still apply on every hop and the platform
 * enforces the rest; Node keeps the resolve-and-pin defence.
 */

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeUrlError";
  }
}

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  userAgent?: string;
  /** Also accept stylesheets (`text/css`), for reading a reference site's design. */
  allowCss?: boolean;
}

export interface SafeFetchResult {
  status: number;
  finalUrl: string;
  contentType: string;
  html: string;
  bytes: number;
  ttfbMs: number;
}

function isPrivateIpv4(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true;
  if (a >= 224) return true; // multicast + reserved
  return false;
}

function ipv4FromHexPair(high: string, low: string): string | null {
  const hi = Number.parseInt(high, 16);
  const lo = Number.parseInt(low, 16);
  if (!Number.isInteger(hi) || !Number.isInteger(lo) || hi < 0 || hi > 0xffff || lo < 0 || lo > 0xffff) {
    return null;
  }
  return `${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`;
}

/**
 * Pull the IPv4 address embedded in an IPv6 tail such as `127.0.0.1` or
 * `7f00:1`. Unknown shapes are treated as private: refusing an unusual literal
 * is safer than letting it reach the network.
 */
function embeddedIpv4IsPrivate(tail: string): boolean {
  if (isIP(tail) === 4) return isPrivateIpv4(tail);
  const parts = tail.split(":");
  if (parts.length !== 2) return true;
  const v4 = ipv4FromHexPair(parts[0], parts[1]);
  return v4 ? isPrivateIpv4(v4) : true;
}

function isPrivateIpv6(address: string): boolean {
  const normalized = address.toLowerCase();
  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("fe80")) return true; // link-local
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // unique local

  // IPv4-mapped (::ffff:7f00:1) and IPv4-compatible (::127.0.0.1).
  if (normalized.startsWith("::ffff:0:")) return true; // IPv4-translated
  if (normalized.startsWith("::ffff:")) return embeddedIpv4IsPrivate(normalized.slice(7));
  if (normalized.startsWith("::")) return embeddedIpv4IsPrivate(normalized.slice(2));

  // NAT64 well-known prefix and the local-use prefix both embed IPv4.
  if (normalized.startsWith("64:ff9b::")) {
    return embeddedIpv4IsPrivate(normalized.slice("64:ff9b::".length));
  }
  if (normalized.startsWith("64:ff9b:1:")) return true;

  // 6to4 embeds IPv4 in the first 32 bits after 2002:.
  if (normalized.startsWith("2002:")) {
    const parts = normalized.split(":");
    return parts.length < 3 || embeddedIpv4IsPrivate(`${parts[1]}:${parts[2]}`);
  }

  // Teredo addresses are rare, obsolete and encode the client IPv4 in a form
  // that is easy to get wrong. Refuse them rather than risk a bypass.
  if (normalized.startsWith("2001:0:") || normalized.startsWith("2001:0000:")) return true;

  return false;
}

function cleanHostname(hostname: string): string {
  return hostname.toLowerCase().replace(/\.$/, "").replace(/^\[|\]$/g, "");
}

function assertSafeHostname(hostname: string): void {
  const host = cleanHostname(hostname);
  if (!host) throw new UnsafeUrlError("URL has no hostname.");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new UnsafeUrlError("Local and internal hostnames are not auditable.");
  }
  const version = isIP(host);
  if (version === 4 && isPrivateIpv4(host)) {
    throw new UnsafeUrlError("Private IP addresses are not auditable.");
  }
  if (version === 6 && isPrivateIpv6(host)) {
    throw new UnsafeUrlError("Private IP addresses are not auditable.");
  }
}

/**
 * Resolve once and return an address that is safe to connect to. Every address
 * the name resolves to must be public; we then pin the first one so the fetch
 * cannot be re-resolved to a private address between check and connection
 * (DNS rebinding).
 */
async function assertPublicResolution(hostname: string): Promise<{ address: string; family: number }> {
  const host = cleanHostname(hostname);
  const literal = isIP(host);
  if (literal) return { address: host, family: literal };

  let addresses: { address: string; family: number }[];
  try {
    const { lookup } = await import("node:dns/promises");
    addresses = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new UnsafeUrlError(`Could not resolve ${host}.`);
  }
  if (addresses.length === 0) throw new UnsafeUrlError(`Could not resolve ${host}.`);
  for (const { address } of addresses) {
    const version = isIP(address);
    if (version === 4 && isPrivateIpv4(address)) {
      throw new UnsafeUrlError("That hostname resolves to a private address.");
    }
    if (version === 6 && isPrivateIpv6(address)) {
      throw new UnsafeUrlError("That hostname resolves to a private address.");
    }
  }
  return { address: addresses[0].address, family: addresses[0].family };
}

/** A one-shot undici agent whose DNS lookup always returns the pinned address. */
async function createPinnedAgent(address: string, family: number): Promise<Agent> {
  const pinnedLookup: LookupFunction = (_hostname, options, callback) => {
    if (options.all) callback(null, [{ address, family }]);
    else callback(null, address, family);
  };
  const { Agent } = await import("undici");
  return new Agent({ connect: { lookup: pinnedLookup } });
}

function normalizeUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeUrlError("That is not a valid absolute URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UnsafeUrlError("Only http(s) URLs can be audited.");
  }
  if (url.username || url.password) {
    throw new UnsafeUrlError("URLs with embedded credentials are not allowed.");
  }
  assertSafeHostname(url.hostname);
  return url;
}

async function readCapped(response: Response, maxBytes: number): Promise<{ text: string; bytes: number }> {
  if (!response.body) return { text: "", bytes: 0 };
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch((error) => logSuppressed("response body cancel", error));
      throw new UnsafeUrlError(`Page is larger than ${Math.round(maxBytes / 1024)}KB; audit a lighter page or pass HTML directly.`);
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { text: new TextDecoder("utf-8", { fatal: false }).decode(merged), bytes: total };
}

export async function safeFetchHtml(rawUrl: string, options: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const timeoutMs = options.timeoutMs ?? 8000;
  const maxBytes = options.maxBytes ?? 600_000;
  const maxRedirects = options.maxRedirects ?? 3;
  const userAgent = options.userAgent ?? "TactAuditBot/1.0 (+https://www.tactmcp.com/docs)";

  let current = normalizeUrl(rawUrl);
  const started = Date.now();
  let ttfbMs = 0;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    let agent: Agent | undefined;
    if (!isWorkersRuntime) {
      const pinned = await assertPublicResolution(current.hostname);
      agent = await createPinnedAgent(pinned.address, pinned.family);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    // `dispatcher` is undici's extension to RequestInit; a typed intersection
    // keeps the SSRF boundary honest without a double cast.
    const init: RequestInit & { dispatcher?: Agent } = {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "user-agent": userAgent,
        accept: options.allowCss ? "text/css,*/*;q=0.1" : "text/html,application/xhtml+xml",
        "accept-language": "en-US,en;q=0.8",
      },
      // Connect to the address we already validated, not a fresh lookup.
      ...(agent ? { dispatcher: agent } : {}),
    };

    try {
      let response: Response;
      try {
        response = await fetch(current, init);
        if (ttfbMs === 0) ttfbMs = Date.now() - started;
      } catch (error) {
        if ((error as Error).name === "AbortError") {
          throw new UnsafeUrlError(`Timed out after ${timeoutMs}ms fetching ${current.hostname}.`);
        }
        throw new UnsafeUrlError(`Could not fetch ${current.hostname}: ${(error as Error).message}`);
      }

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) throw new UnsafeUrlError(`Redirect with no Location header from ${current.hostname}.`);
        const next = new URL(location, current);
        current = normalizeUrl(next.toString());
        if (current.protocol !== "https:" && new URL(rawUrl).protocol === "https:") {
          throw new UnsafeUrlError("Refusing to downgrade from https to http.");
        }
        continue;
      }

      if (!response.ok) throw new UnsafeUrlError(`The page returned HTTP ${response.status}.`);

      const contentType = response.headers.get("content-type") ?? "";
      if (!(/text\/html|application\/xhtml/i.test(contentType) || (options.allowCss && /text\/css/i.test(contentType)))) {
        throw new UnsafeUrlError(`Expected an HTML page, got ${contentType || "an unknown content type"}.`);
      }

      const { text, bytes } = await readCapped(response, maxBytes);
      return {
        status: response.status,
        finalUrl: current.toString(),
        contentType,
        html: text,
        bytes,
        ttfbMs,
      };
    } finally {
      clearTimeout(timer);
      agent?.destroy();
    }
  }

  throw new UnsafeUrlError(`Too many redirects (max ${maxRedirects}).`);
}
