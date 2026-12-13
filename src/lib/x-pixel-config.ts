/**
 * X pixel configuration, shared by server and client code. NEXT_PUBLIC_ values
 * are inlined at build time, so set them before the deploy that should use them.
 */
export const X_PIXEL_ID = process.env.NEXT_PUBLIC_X_PIXEL_ID?.trim() || "";
export const X_PIXEL_ENABLED = /^[a-z0-9]{4,12}$/i.test(X_PIXEL_ID);
export const X_EVENT_IDS = {
  signup: process.env.NEXT_PUBLIC_X_EVENT_SIGNUP?.trim() || "",
  purchase: process.env.NEXT_PUBLIC_X_EVENT_PURCHASE?.trim() || "",
} as const;
export type XConversion = keyof typeof X_EVENT_IDS;

export function isValidXEventId(id: string): boolean {
  return /^tw-[a-z0-9]+-[a-z0-9]+$/i.test(id);
}
