import { accessCode } from "../env";
import { safeEqual } from "../keys";

/**
 * Verify the shared private-preview access code. The comparison is
 * constant-time and a missing or short configured code can never match.
 */
export function verifyAccessCode(candidate: string): boolean {
  const expected = accessCode();
  if (!expected) return false;
  return safeEqual(candidate.trim(), expected);
}
