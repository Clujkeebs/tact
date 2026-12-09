/**
 * Edge-runtime twin of `verifySessionValue` (session.ts), for middleware. It
 * uses Web Crypto instead of `node:crypto`, so it runs on Vercel's Edge and on
 * Cloudflare Workers alike. Keep the format in step with session.ts.
 */

function base64url(bytes: ArrayBuffer): string {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeBase64url(value: string): string {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(padded);
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

/** Constant-time for equal lengths; the length itself is not secret. */
function equal(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifySessionValueEdge(
  value: string | undefined | null,
  secret: string,
  now: number = Date.now(),
): Promise<boolean> {
  if (!value) return false;
  const [body, signature] = value.split(".");
  if (!body || !signature) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const expected = base64url(await crypto.subtle.sign("HMAC", key, encoder.encode(body)));
  if (!equal(signature, expected)) return false;
  try {
    const payload = JSON.parse(decodeBase64url(body)) as { uid?: unknown; exp?: unknown; v?: unknown };
    return payload.v === 1 && typeof payload.uid === "string" && typeof payload.exp === "number" && payload.exp > now;
  } catch {
    return false;
  }
}
