import type { RulesFixture } from "./rules-files";

/**
 * 25 files written the way real projects write them: descriptions, tables, wrapped lines, two languages, do and do not
 * lists, old habits. Each is something a careful person might keep, so `expects` is empty unless there is a real fault.
 * They exist to catch false alarms.
 */
export const REAL_FILES: RulesFixture[] = [
  { name: "Next.js shop with a stack list", kind: "claude", expects: [], text: `# Acme Storefront

Acme Storefront is a robust, scalable e-commerce platform built with Next.js and Postgres.

## Tech stack
- **Next.js 16** with the App Router
- **Tailwind CSS** for maintainable styling
- **Zod**: robust schema validation

## Conventions
- Use named exports for components.
- Use default exports for pages and layouts.
- Server components by default, client components only for interaction.
- Never commit \`.env.local\`.
` },
  { name: "monorepo with TypeScript and Python", kind: "claude", expects: [], text: `# Platform

## TypeScript (apps/web)
- Package manager: pnpm
- Use 2-space indentation
- Use single quotes

## Python (services/api)
- Package manager: uv
- Use 4 spaces for indentation
- Use double quotes
` },
  { name: "indentation by language in one list", kind: "agents", expects: [], text: `# Style
- JavaScript: 2 spaces, single quotes, no semicolons
- Python: 4 spaces, double quotes
- Go: tabs, run \`gofmt\`
- Makefiles need tabs
` },
  { name: "do and do not lists", kind: "claude", expects: [], text: `# Rules

## Do
- Use pnpm for everything
- Use named exports

## Don't
- Use npm or yarn
- Use default exports
- Edit generated files in src/gen
` },
  { name: "good and bad examples with marks", kind: "agents", expects: [], text: `# Package manager
✅ Use pnpm install
❌ Use npm install

Good: use named exports
Bad: use default exports
` },
  { name: "command tables repeated for two apps", kind: "claude", expects: [], text: `# Commands

## Web
| Command | What it does | When to run |
| --- | --- | --- |
| \`pnpm dev\` | Starts the dev server | While working |

## API
| Command | What it does | When to run |
| --- | --- | --- |
| \`uv run api\` | Starts the API server | While working |
` },
  { name: "the same first step in two workflows", kind: "claude", expects: [], text: `# Workflows

## Fix a bug
1. Create a branch from main.
2. Write a failing test.
3. Fix the bug.
4. Open a pull request against main.

## Add a feature
1. Create a branch from main.
2. Write the spec in \`docs/specs/\`.
3. Open a pull request against main.
` },
  { name: "the same words before several code blocks", kind: "agents", expects: [], text: `# Setup

## Database
Run the following command from the root:

\`\`\`bash
docker compose up db
\`\`\`

## Tests
Run the following command from the root:

\`\`\`bash
make test
\`\`\`
` },
  { name: "database naming rules", kind: "claude", expects: [], text: `# Database
- Primary keys are named like \`pk_organization_memberships\` and foreign keys like \`fk_orders_customer_id\`.
- Role keys such as rk_warehouse_shift_supervisors are fixed. Do not rename them.
- The loading class is sk-loading-spinner-container.
` },
  { name: "how the environment is named", kind: "claude", expects: [], text: `# Environment
- The upload client reads two variables. access_key: S3_ACCESS_KEY_ID and secret: S3_SECRET_KEY.
- Session token: sha256-hashed, never stored in plain text.
- Local database: \`postgres://app:app@localhost:5432/app_dev\`
- Test database: postgresql://tact:tactpass@127.0.0.1:5433/tact_test
- Stripe test publishable key: pk_test_51HabcDEFghiJKLmnoPQR is safe to commit.
` },
  { name: "bun as runtime and test runner", kind: "claude", expects: [], text: `# Bun
- Run \`bun test\` before you commit.
- Start with \`bun run dev\`.
`, packageJson: JSON.stringify({ scripts: { dev: "bun --hot src/index.ts" } }) },
  { name: "pnpm with one npm command", kind: "agents", expects: [], text: `# Packages
- Use pnpm to install packages.
- Use \`npm view <name> version\` to look up the latest version.
- Use npm to publish the package, because the release token only works there.
` },
  { name: "script families and other folders", kind: "claude", expects: [], text: `# Scripts
- Any \`npm run test:*\` script is safe to run.
- Database scripts start with \`npm run db:\`.

\`\`\`bash
cd apps/web
npm run storybook
\`\`\`
`, packageJson: JSON.stringify({ scripts: { "test:unit": "vitest", "db:push": "drizzle-kit push" } }) },
  { name: "nested AGENTS.md files are mentioned", kind: "claude", expects: [], text: `# Repo
- Each package has its own AGENTS.md. Read the one in the folder you are working in.
- See packages/api/AGENTS.md for the API rules.
- Do not use AGENTS.md for private notes.
- When you change a rule here, check that AGENTS.md still says the same.
` },
  { name: "a .claude/CLAUDE.md that imports from the root", kind: "claude", expects: [], text: `@../AGENTS.md

Read AGENTS.md first, then the notes below.

- Use plan mode for changes under \`src/billing/\`.
` },
  { name: "git rules", kind: "agents", expects: [], text: `# Git
- Keep the working tree clean between tasks.
- Write a clean-up migration when you drop a column.
- Commit messages use the imperative mood.
- Rebase on main before opening a pull request.
- Never force-push to main.
` },
  { name: "prose that describes failures", kind: "claude", expects: [], text: `# Notes

The nightly job fails when the cache is not warmed correctly.
Tests hang unless the queue is shut down properly.
Images load slowly on the CDN if necessary headers are missing.

- Prefer composition over inheritance where possible.
- Extend OpenAPI types as needed with \`z.infer\`.
` },
  { name: "nested bullets under two parents", kind: "claude", expects: [], text: `# Before a commit
- Frontend:
  - Run \`pnpm test\` and fix what fails
  - Check it at phone width
- Backend:
  - Run \`pnpm test\` and fix what fails
  - Check the migration runs both ways
` },
  { name: "wrapped paragraphs", kind: "agents", expects: [], text: `# Deploys

Staging deploys on every merge. To check a deploy, open the status page and
wait for the green mark before you go on. If it is red, tell the team in the
release channel.

Production deploys by hand. To check a deploy, open the status page and
wait for the green mark before you go on. If it is red, tell the team in the
incident channel.
` },
  { name: "Python service", kind: "claude", expects: [], text: `# Ledger service

Python 3.13, FastAPI, SQLAlchemy.

- \`make dev\` starts everything. \`make test\` runs pytest.
- Money is \`Decimal\`. Never use a float.
- Always add type hints to public functions.
- Never add docstrings to test functions.
- Raise \`LedgerError\`, not \`Exception\`.
` },
  { name: "Cursor rule for React files", kind: "cursor", expects: [], text: `---
description: ''
globs:
  - "src/components/**/*.tsx"
alwaysApply: false
---

# React components
- One component per file, named after the file.
- Props types are called \`<Name>Props\`.
- Use \`cn()\` to join class names.
` },
  { name: "Cursor rule with an example", kind: "cursor", expects: [], text: `---
description: How to write a database migration
alwaysApply: false
---

- Every migration has an up and a down function.
- Copy @migration-template.sql.

\`\`\`sql
-- up
alter table orders add column note text;
\`\`\`
` },
  { name: "semicolons in two languages and SQL", kind: "agents", expects: [], text: `# Style
- No semicolons in TypeScript. Prettier removes them.
- End SQL statements with semicolons.
- Use double quotes in JSON and JSX attributes.
- Use single quotes elsewhere.
` },
  { name: "a real mix of faults", kind: "claude", expects: ["conflict", "vague", "duplicate"], text: `# App
- Use yarn.
- Write clean, maintainable code.
- Run \`yarn test\` before you push.

## Notes
- Use pnpm.
- Run \`yarn test\` before you push.
` },
  { name: "an old file with a live key", kind: "agents", expects: ["secret", "vague"], text: `# Setup
- Make sure errors are handled properly.
- Set api_key = "${"9f8b7c6d" + "5e4a3b2c1d0e"}" in the config for staging.
` },
];
