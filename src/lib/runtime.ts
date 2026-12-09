/** Cloudflare Workers (Freebuff Sites) identify themselves this way. */
export const isWorkersRuntime =
  typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
