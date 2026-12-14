import { optionalEnv } from "./env";

/**
 * The address customers can actually reach.
 *
 * Both the Privacy and Terms pages publish it, and the Pro plan promises email
 * support, so it must be a monitored mailbox rather than a placeholder. Set
 * `SUPPORT_EMAIL` to route support and billing mail somewhere else; the default
 * is the product's own support address, which forwards to the operator.
 */
export const DEFAULT_SUPPORT_EMAIL = "support@tactmcp.com";

/** General enquiries: partnerships, press and listings. */
export const HELLO_EMAIL = "hello@tactmcp.com";

/** The maker's X account: where launch news and replies happen. */
export const X_HANDLE = "samuel_hustles";
export const X_URL = `https://x.com/${X_HANDLE}`;

/**
 * The operator's own account: always an admin, on the top plan, unmetered.
 *
 * Stored as the SHA-256 of the lowercased address, so a public repository does
 * not publish a personal mailbox. To change the owner, replace it with the
 * output of:
 *   node -e "console.log(require('crypto').createHash('sha256').update('you@example.com').digest('hex'))"
 */
export const OWNER_EMAIL_SHA256 = "1212fe2a13527ad9f2485c8961f641b6e3324a7385cf358aa3d9e8e6a6c41068";

export function supportEmail(): string {
  return optionalEnv("SUPPORT_EMAIL") ?? DEFAULT_SUPPORT_EMAIL;
}

export function supportMailto(subject?: string): string {
  const address = supportEmail();
  return subject ? `mailto:${address}?subject=${encodeURIComponent(subject)}` : `mailto:${address}`;
}
