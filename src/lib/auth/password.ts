import { randomBytes, scrypt as scryptCallback, timingSafeEqual, type ScryptOptions } from "node:crypto";

/**
 * Password digests for plain-Postgres deployments, with Node's built-in scrypt.
 *
 * Format: `scrypt$N$r$p$salt$hash` (salt and hash base64url). The parameters
 * travel with the digest, so they can be raised later without invalidating
 * existing passwords. N=2^15, r=8 costs about 32 MiB and tens of milliseconds
 * per attempt: cheap for one sign-in, expensive for an offline guesser.
 */

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 200;

const COST = { N: 2 ** 15, r: 8, p: 1 };
const KEY_LENGTH = 32;
const MAX_MEMORY = 64 * 1024 * 1024;

function scrypt(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password.normalize("NFKC"), salt, KEY_LENGTH, options, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

/** Null when acceptable, otherwise the message to show. */
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Use at most ${PASSWORD_MAX_LENGTH} characters.`;
  }
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, { ...COST, maxmem: MAX_MEMORY });
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64url"), key.toString("base64url")].join("$");
}

/** Constant-time check. A malformed digest never matches and never throws. */
export async function verifyPassword(password: string, digest: string): Promise<boolean> {
  const [scheme, n, r, p, salt, hash] = digest.split("$");
  const N = Number(n);
  const R = Number(r);
  const P = Number(p);
  // Bounds keep a corrupted digest from making scrypt throw or allocate wildly.
  const sane =
    Number.isSafeInteger(N) && N > 1 && N <= 2 ** 20 && (N & (N - 1)) === 0 &&
    Number.isSafeInteger(R) && R >= 1 && R <= 32 &&
    Number.isSafeInteger(P) && P >= 1 && P <= 16 &&
    128 * N * R <= MAX_MEMORY / 2;
  if (scheme !== "scrypt" || !salt || !hash || !sane) return false;
  const expected = Buffer.from(hash, "base64url");
  if (expected.length !== KEY_LENGTH) return false;
  const actual = await scrypt(password, Buffer.from(salt, "base64url"), { N, r: R, p: P, maxmem: MAX_MEMORY });
  return timingSafeEqual(actual, expected);
}
