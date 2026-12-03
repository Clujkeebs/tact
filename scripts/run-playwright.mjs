import { spawnSync } from "node:child_process";
import { getChromiumPath } from "./chromium.mjs";

const executablePath = await getChromiumPath();
const args = ["playwright", "test", ...process.argv.slice(2)];
const result = spawnSync("npx", args, {
  stdio: "inherit",
  env: {
    ...process.env,
    PLAYWRIGHT_CHROMIUM_PATH: executablePath,
    LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH ?? "/tmp/al2023/lib",
  },
});

process.exit(result.status ?? 1);
