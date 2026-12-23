import type { RulesKind } from "../../src/lib/rules-checker";

/** Files like the ones people paste. `expects` is the exact set of finding ids each one must give. */
export interface RulesFixture { name: string; kind: RulesKind; text: string; packageJson?: string; expects: string[] }

const many = (count: number, line: (index: number) => string) => Array.from({ length: count }, (_, index) => line(index)).join("\n");
const NAMES = ["orders", "invoices", "refunds", "customers", "stock", "shipping", "coupons", "reports", "exports", "alerts"];

// Built from parts so secret scanners do not read this file as a leak.
const FAKE = { openai: "sk-" + "proj-" + "a1B2c3D4e5F6g7H8i9J0k1L2m3N4", aws: "AKIA" + "Q3EGRXHV7NT2PLWZ", github: "ghp_" + "Zx9".repeat(12), db: "postgres://shop:" + "hunter2horse" + "@db.internal:5432/shop" };

export const RULES_FILES: RulesFixture[] = [
  { name: "a short, specific CLAUDE.md", kind: "claude", expects: [], text: "# Shop\n\n## Commands\n- Run `npm test` before every commit.\n- Start the site with `npm run dev` on port 3001.\n\n## Code\n- API handlers live in `src/api/handlers/`.\n- Money is integer cents. Never use a float for a price.\n" },
  { name: "a short, specific AGENTS.md", kind: "agents", expects: [], text: "# AGENTS.md\n\n- Use `pnpm`, not npm.\n- Run `pnpm lint` before opening a pull request.\n- Put new migrations in `db/migrations/` with a down file beside each one.\n" },
  { name: "a good always-on Cursor rule", kind: "cursor", expects: [], text: "---\nalwaysApply: true\n---\n\n- Use named exports in `src/components/`.\n- Never edit files in `dist/`.\n" },
  { name: "a good scoped Cursor rule", kind: "cursor", expects: [], text: "---\nglobs: src/api/**/*.ts\nalwaysApply: false\n---\n\n- Validate every request body with zod.\n- Return errors as `{ code, message }`.\n" },
  { name: "nothing but good intentions", kind: "claude", expects: ["vague"], text: "# Rules\n- Write clean code.\n- Follow best practices.\n- Handle errors properly.\n- Be careful with the database.\n- Make sure the code is good quality.\n" },
  { name: "vague words next to a checkable rule are fine", kind: "claude", expects: [], text: "- Format code properly: run `npm run format`.\n- Keep functions simple: 40 lines at most.\n" },
  { name: "npm and pnpm in one file", kind: "claude", expects: ["conflict"], text: "## Setup\n- Use npm to install packages.\n\n## Testing\n- Use pnpm to run the tests.\n" },
  { name: "pnpm, not npm is one rule, not two", kind: "agents", expects: [], text: "- Always use pnpm instead of npm.\n- Don't use yarn or npm here.\n" },
  { name: "prose that names two package managers without choosing", kind: "claude", expects: [], text: "This is the Bun repository, an all-in-one JavaScript runtime designed for speed. Use it as a guide.\n\n- `src/install/` is the package manager (`lockfile/`, `npm.rs` registry client).\n" },
  { name: "a symlink that was checked out as text", kind: "claude", expects: ["no-import"], text: "AGENTS.md" },
  { name: "tabs in one place and spaces in another", kind: "claude", expects: ["conflict"], text: "- Use tabs for indentation in every file.\n- Use 2-space indentation in TypeScript.\n" },
  { name: "always and never about the same thing", kind: "agents", expects: ["conflict"], text: "- Always add comments to exported functions.\n- Never add comments to exported functions.\n" },
  { name: "two short rules that say the opposite", kind: "claude", expects: ["conflict"], text: "- Use npm\n- Never use npm\n" },
  { name: "short headings and rules that agree", kind: "claude", expects: [], text: "# Use tests\n- Never use yarn\n- Use npm\n- Don't use yarn\n" },
  { name: "the same rule said twice", kind: "claude", expects: ["duplicate"], text: "- Run `npm test` before committing.\n- Keep pull requests under 400 lines.\n\n## Reminders\n- Run `npm test` before committing.\n" },
  { name: "the same rule in other punctuation", kind: "agents", expects: ["duplicate"], text: "* Never edit files in `dist/`\n\n1. **Never edit files in dist.**\n" },
  { name: "an OpenAI key", kind: "claude", expects: ["secret"], text: `- Call the API with ${FAKE.openai} when testing the summary job.\n` },
  { name: "AWS and GitHub keys in a code block", kind: "agents", expects: ["secret"], text: `## Deploy\n\n\`\`\`bash\nexport AWS_ACCESS_KEY_ID=${FAKE.aws}\nexport GITHUB_TOKEN=${FAKE.github}\n\`\`\`\n` },
  { name: "a database address with its password", kind: "claude", expects: ["secret"], text: `- The staging database is ${FAKE.db}\n` },
  { name: "placeholders are not secrets", kind: "claude", expects: [], text: "- Set `API_KEY=your-api-key-here` in `.env.local`.\n- Read the password from `process.env.DB_PASSWORD`.\n- Connect with `postgres://user:password@localhost:5432/dev`.\n" },
  { name: "a CLAUDE.md of 260 lines", kind: "claude", expects: ["too-long"], text: `# Rules\n${many(259, (i) => `- The ${NAMES[i % 10]} module number ${i} keeps its tests in \`tests/${NAMES[i % 10]}-${i}.test.ts\`.`)}\n` },
  { name: "notes for people in a comment do not count", kind: "claude", expects: [], text: `# Rules\n- Run \`make lint\` before a commit.\n\n<!--\n${many(300, (i) => `note ${i}`)}\n-->\n` },
  { name: "an AGENTS.md over the size Codex reads", kind: "agents", expects: ["too-long"], text: `# Rules\n${many(190, (i) => `- In \`src/${NAMES[i % 10]}/part-${i}.ts\`, ${`${NAMES[i % 10]} step ${i} reads column ${i}, `.repeat(6)}and writes \`${i}\`.`)}\n` },
  { name: "commands that are no longer in package.json", kind: "claude", expects: ["stale-command"], text: "- Run `npm run lint` and `npm run typecheck` before a commit.\n- Start with `npm run start:old`.\n", packageJson: JSON.stringify({ scripts: { lint: "eslint .", typecheck: "tsc --noEmit" } }) },
  { name: "commands that all exist", kind: "claude", expects: [], text: "- Run `npm test`, then `pnpm run lint`.\n- Install with `npm ci`.\n".replace("pnpm", "npm"), packageJson: JSON.stringify({ scripts: { test: "vitest", lint: "eslint ." } }) },
  { name: "a CLAUDE.md that points at AGENTS.md in words", kind: "claude", expects: ["no-import"], text: "Read AGENTS.md before you start.\n\n- Use plan mode for changes under `src/billing/`.\n" },
  { name: "a CLAUDE.md that imports AGENTS.md", kind: "claude", expects: [], text: "@AGENTS.md\n\n## Claude Code\n\n- Use plan mode for changes under `src/billing/`.\n" },
  { name: "a Cursor rule with no frontmatter", kind: "cursor", expects: ["frontmatter"], text: "# React\n- Use named exports in `src/components/`.\n" },
  { name: "a Cursor rule that only loads by hand", kind: "cursor", expects: ["frontmatter"], text: "---\nalwaysApply: false\n---\n- Every migration has an up and a down function.\n" },
  { name: "a Cursor rule whose globs are ignored", kind: "cursor", expects: ["frontmatter"], text: "---\nglobs: src/**/*.ts\nalwaysApply: true\n---\n- Validate input with zod.\n" },
  { name: "Windows line endings and a byte order mark", kind: "claude", expects: ["duplicate"], text: "\uFEFF# Rules\r\n- Use the logger in `src/log.ts`.\r\n- Use the logger in `src/log.ts`.\r\n" },
  { name: "rules in another language", kind: "agents", expects: [], text: "# Regras\n- Corre `npm test` antes de cada commit.\n- Os preços são sempre inteiros, em cêntimos.\n" },
  { name: "an example conversation in a code block", kind: "claude", expects: [], text: "- Commit messages follow this form:\n\n```\nfeat: write clean code\nfeat: write clean code\n```\n" },
  { name: "several things wrong at once", kind: "claude", expects: ["secret", "conflict", "vague", "duplicate"], text: `# Rules\n- Use yarn to install packages.\n- Use bun to install packages.\n- Write clean code.\n- The token is ${FAKE.github}\n- Deploys go out from \`main\` only.\n- Deploys go out from \`main\` only.\n` },
];

export const FAKE_SECRETS = Object.values(FAKE);
