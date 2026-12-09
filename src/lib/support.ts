import { optionalEnv } from "./env";

/**
 * The address customers can actually reach.
 *
 * Both the Privacy and Terms pages publish it, and the Pro plan promises email
 * support, so it must be a monitored mailbox rather than a placeholder. Set
 * `SUPPORT_EMAIL` to route support and billing mail somewhere else; the default
 * is the operator address this deployment was launched with.
 */
export const DEFAULT_SUPPORT_EMAIL = "clujkeebs@aol.com";

/** The operator's own account: always an admin, on the top plan, unmetered. */
export const OWNER_EMAIL = "clujkeebs@aol.com";

export function supportEmail(): string {
  return optionalEnv("SUPPORT_EMAIL") ?? DEFAULT_SUPPORT_EMAIL;
}

export function supportMailto(subject?: string): string {
  const address = supportEmail();
  return subject ? `mailto:${address}?subject=${encodeURIComponent(subject)}` : `mailto:${address}`;
}
