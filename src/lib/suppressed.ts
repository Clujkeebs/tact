/**
 * Report a non-critical failure instead of swallowing it.
 *
 * Reserved for cleanup and telemetry: a failed body cancel, key-attribution
 * write, cache purge or analytics send must not fail the user's request, but it
 * still belongs in the logs. See ADR-009 in ARCHITECTURE.md.
 */
export function logSuppressed(operation: string, error: unknown): void {
  console.warn(`[taste] ${operation} failed (non-critical):`, error);
}
