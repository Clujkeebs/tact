"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * False in the server HTML and until React has hydrated, true after.
 *
 * A form handled in JavaScript that is submitted before hydration falls back to
 * a native GET: the page reloads, the typed email lands in the URL (history,
 * logs, referrers) and nothing visible happens. Submit buttons wait for this.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
