// Stable for the same catalog and seed. Presentation only, never for random security decisions.
export function referenceOrder<T>(matches: T[], seed: string) {
  if (!/^[1-9]\d{0,8}$/.test(seed)) return matches;
  let state = Number(seed);
  const result = matches.slice();
  for (let i = result.length - 1; i > 0; i--) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const j = Math.floor((state >>> 0) / 4294967296 * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
