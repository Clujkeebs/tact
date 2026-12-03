import { existsSync, rmSync } from "node:fs";

/**
 * This workspace image has no system Chrome libraries (libnss3, libglib), so
 * Playwright's downloaded browser cannot start. @sparticuz/chromium ships a
 * Chromium build with its shared libraries; extracting it here keeps the E2E
 * and Lighthouse commands self-contained.
 *
 * On a normal developer machine you can skip this and use `npx playwright test`
 * directly: the config only overrides the executable when this wrapper sets it.
 */
export async function getChromiumPath() {
  process.env.AWS_LAMBDA_JS_RUNTIME ??= "nodejs22.x";

  const binary = "/tmp/chromium";
  const libs = "/tmp/al2023/lib/libnss3.so";
  if (existsSync(binary) && !existsSync(libs)) {
    // A previous extraction produced the binary without its libraries.
    rmSync(binary, { force: true });
  }

  const sparticuz = (await import("@sparticuz/chromium")).default;
  const executablePath = await sparticuz.executablePath();
  process.env.LD_LIBRARY_PATH ??= "/tmp/al2023/lib";
  return executablePath;
}
