import { normalize } from "../text";
import { BODY, CARD, CTA, H3, LABEL, SMALL, type FormClasses, type Recipe } from "./design-recipes";

/**
 * Agent console shells.
 *
 * An agent console is not a dashboard: there is no sidebar, KPI row or chart. The
 * command surface is the one primary action, live work streams beneath it, and
 * everything else is quiet until the agent needs the owner. Every class reads the
 * same CSS variables design_page returns in `tokens.css`.
 */

const MIC =
  "inline-flex size-16 shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-accent)] text-[var(--color-accent-text)] shadow-lg transition motion-safe:data-[state=listening]:animate-pulse focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]";

const COMMAND_FORM: FormClasses = {
  form: "flex w-full items-center gap-[var(--space-3)]",
  label: "sr-only",
  input:
    "min-h-11 w-full flex-1 border-0 bg-transparent px-[var(--space-4)] font-body text-[length:var(--text-h3)] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-none",
  button: MIC,
  note: "font-body text-[length:var(--text-small)] text-[var(--color-text-muted)]",
};

const commandSurface: Recipe = {
  surface: "elevated",
  padding: "rounded-[var(--radius-pill)] border border-[var(--color-border)] p-[var(--space-2)] shadow-lg",
  layout:
    "Pinned command surface: one text field and one large mic button that submit the same command. While listening, the live transcript replaces the placeholder and a one-word state (listening, thinking, working) shows beside it. No chips, no example prompts, no greeting.",
  grid: "flex items-center gap-[var(--space-3)]",
  heading: LABEL,
  body: BODY,
  cta: MIC,
  card: null,
  form: COMMAND_FORM,
};

const liveWork: Recipe = {
  surface: "background",
  padding: "py-[var(--space-5)]",
  layout:
    "Live work: one card per running job with the product, the latest streaming step line and elapsed time in tabular figures; earlier steps collapse. The agent decides foreground or background, so there is no mode toggle. With nothing running, one short line.",
  grid: "flex flex-col gap-[var(--space-3)]",
  heading: H3,
  body: BODY,
  cta: null,
  card: CARD,
};

const approvals: Recipe = {
  surface: "background",
  padding: "py-[var(--space-5)]",
  layout:
    "Approvals: only money, public posts and destructive actions. Each card leads with the consequence (the exact amount, the verbatim post), then Approve as the accent and Not now as a quiet button. Not rendered when nothing waits.",
  grid: "flex flex-col gap-[var(--space-3)]",
  heading: H3,
  body: BODY,
  cta: CTA,
  card: "rounded-[var(--radius-lg)] border border-[var(--color-accent)] bg-[var(--color-elevated)] p-[var(--space-5)]",
};

const results: Recipe = {
  surface: "background",
  padding: "py-[var(--space-5)]",
  layout:
    "Results feed: one line per finished job, outcome first in the past tense with the number, then a proof link, the product and the time. Newest first; a result without proof is labelled unverified.",
  grid: "flex flex-col divide-y divide-[var(--color-border)]",
  heading: H3,
  body: BODY,
  cta: null,
  card: null,
};

const products: Recipe = {
  surface: "surface",
  padding: "rounded-[var(--radius-lg)] p-[var(--space-4)]",
  layout:
    "Products: one compact row per product with its health as a word and a dot (up, slow, down) and a marker when a job is running on it. Problems sort to the top; tapping a row scopes the next command to that product.",
  grid: "flex flex-col gap-[var(--space-1)]",
  heading: LABEL,
  body: SMALL,
  cta: null,
  card: null,
};

const settingsSheet: Recipe = {
  surface: "elevated",
  padding: "border-l border-[var(--color-border)] p-[var(--space-6)] shadow-lg",
  layout:
    "Settings sheet: a modal dialog opened from one icon button, closed by default. Connections, voice, approval rules and sign out; it closes back to the command surface with focus restored. There is no settings page and no sidebar.",
  grid: "flex flex-col gap-[var(--space-5)]",
  heading: H3,
  body: BODY,
  cta: null,
  card: null,
};

export function consoleShell(pageType: string, name: string): Recipe | null {
  if (pageType !== "agent_console") return null;
  const n = normalize(name);
  if (n.includes("command")) return commandSurface;
  if (n.includes("live work")) return liveWork;
  if (n.includes("approval")) return approvals;
  if (/(results|feed)/.test(n)) return results;
  if (/(products|entities|projects)/.test(n)) return products;
  if (/(settings|sheet)/.test(n)) return settingsSheet;
  return null;
}
