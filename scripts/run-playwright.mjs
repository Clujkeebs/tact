import { spawnSync } from "node:child_process";
import { getChromiumPath } from "./chromium.mjs";

// The bundled Chromium is for the bare Linux workspace image. CI installs Playwright's
// own browser with its system libraries, and other platforms use that browser too.
const executablePath = process.platform === "linux" && !process.env.CI ? await getChromiumPath() : undefined;
const args = ["playwright", "test", ...process.argv.slice(2)];
const result = spawnSync("npx", args, {
  stdio: "inherit",
  env: {
    ...process.env,
    ...(executablePath ? { PLAYWRIGHT_CHROMIUM_PATH: executablePath, LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH ?? "/tmp/al2023/lib" } : {}),
  },
});

process.exit(result.status ?? 1);
