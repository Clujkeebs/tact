import { rmSync } from "node:fs";

// The E2E server uses its own JSON store so a run never touches .data/store.json
// or a developer's real local account.
rmSync(".data/e2e", { recursive: true, force: true });
