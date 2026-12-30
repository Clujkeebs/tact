import { z } from "zod";

/**
 * Reprompting: turn a tool result into the agent's next instruction.
 *
 * Agents fail in two predictable ways after an audit: they fix everything at
 * once and break something, or they loop on the same finding forever. The
 * reprompt fixes both. It names at most five findings in priority order, gives
 * each a check the agent can run before claiming success, and carries an
 * attempt budget with an explicit stop rule, so a stuck loop ends in a summary
 * for the human instead of another identical edit.
 *
 * Deterministic and free: it reads JSON the agent already has and never calls a
 * model, so it cannot invent problems the audit did not find.
 */

export const DEFAULT_MAX_ATTEMPTS = 3;
const MAX_FOCUS = 5;
const PASSING_GRADES = new Set(["A", "B"]);
const BLOCKING_SEVERITIES = new Set(["critical", "high"]);

export const REPROMPT_STATUSES = ["done", "retry", "revert", "fix_input", "escalate"] as const;
export type RepromptStatus = (typeof REPROMPT_STATUSES)[number];

export const RepromptInput = z.object({
  result: z
    .unknown()
    .describe("The JSON an audit_page or verify_fix call returned (the envelope or its `data`), or a Tact error body"),
  attempt: z.number().int().min(1).max(20).optional().describe("Which attempt just finished, starting at 1"),
  max_attempts: z.number().int().min(1).max(10).default(DEFAULT_MAX_ATTEMPTS),
  goal: z.string().max(200).optional().describe("What the page must achieve, in the user's words"),
});
export type RepromptInput = z.input<typeof RepromptInput>;

export interface RepromptFocus {
  finding_id: string;
  title: string;
  severity: string;
  fix: string;
  /** A check the agent can run itself before it claims the fix landed. */
  acceptance: string;
}

export interface Reprompt {
  status: RepromptStatus;
  source: "audit_page" | "verify_fix" | "error" | "unknown";
  attempt: number | null;
  max_attempts: number;
  summary: string;
  focus: RepromptFocus[];
  acceptance_checks: string[];
  stop_rule: string;
  /** The next instruction, ready to send to the coding agent as-is. */
  prompt: string;
}

interface Finding {
  id: string;
  category?: string;
  severity: string;
  title: string;
  evidence?: string;
  fix: string;
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Accept the REST/MCP envelope, its `data`, or a JSON string of either. */
function unwrap(result: unknown): unknown {
  let value = result;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return value;
    }
  }
  if (isObject(value) && value.ok === true && isObject(value.data)) return value.data;
  return value;
}

function findings(value: unknown): Finding[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is Finding =>
      isObject(item) && typeof item.id === "string" && typeof item.title === "string" && typeof item.fix === "string",
  ).map((item) => ({ ...item, severity: typeof item.severity === "string" ? item.severity : "medium" }));
}

const SEVERITY_ORDER: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

function acceptanceFor(finding: Finding): string {
  const category = finding.category ?? "";
  if (category === "cta") return `The primary call to action is visible without scrolling at 375px and 1440px, and "${finding.title}" no longer appears in a fresh audit.`;
  if (category === "mobile") return `No horizontal scroll at 375px, tap targets are at least 44px, and "${finding.title}" no longer appears in a fresh audit.`;
  if (category === "speed") return `The page weighs less than before (compare bytes in the next audit) and "${finding.title}" no longer appears.`;
  if (category === "trust") return `Every proof element uses only facts the user supplied, and "${finding.title}" no longer appears in a fresh audit.`;
  return `"${finding.title}" no longer appears when the deployed page is audited again.`;
}

function focusFrom(list: Finding[], ranked: string[] = []): RepromptFocus[] {
  const rank = new Map(ranked.map((id, index) => [id, index]));
  return [...list]
    .sort(
      (a, b) =>
        (rank.get(a.id) ?? 100 + (SEVERITY_ORDER[a.severity] ?? 4)) -
        (rank.get(b.id) ?? 100 + (SEVERITY_ORDER[b.severity] ?? 4)),
    )
    .slice(0, MAX_FOCUS)
    .map((finding) => ({
      finding_id: finding.id,
      title: finding.title,
      severity: finding.severity,
      fix: finding.fix,
      acceptance: acceptanceFor(finding),
    }));
}

function stopRule(attempt: number | null, max: number): string {
  if (attempt === null) {
    return `Make at most ${max} fix-and-verify rounds. If a round does not resolve at least one listed finding, or this is round ${max}, stop editing and report to the user instead.`;
  }
  return `This was attempt ${attempt} of ${max}. Stop editing after attempt ${max}, or as soon as a round resolves nothing, and report to the user instead.`;
}

const GUARDRAILS = [
  "Fix the findings in the order listed, one at a time; do not redesign sections that are not listed.",
  "Do not invent testimonials, customer logos, metrics or awards. If a fix needs proof the user has not supplied, leave a clearly marked TODO and ask.",
  "Keep the existing brand tokens (fonts, colours, spacing) unless a finding names them.",
];

function render(parts: {
  heading: string;
  summary: string;
  focus: RepromptFocus[];
  steps: string[];
  checks: string[];
  stop: string;
  goal?: string;
}): string {
  const lines = [`## ${parts.heading}`, "", parts.summary];
  if (parts.goal) lines.push("", `Page goal: ${parts.goal}`);
  if (parts.focus.length > 0) {
    lines.push("", "### Fix these, in order");
    parts.focus.forEach((item, index) => {
      lines.push(
        `${index + 1}. **${item.title}** (${item.severity}, \`${item.finding_id}\`)`,
        `   - Fix: ${item.fix}`,
        `   - Done when: ${item.acceptance}`,
      );
    });
  }
  if (parts.steps.length > 0) {
    lines.push("", "### Then");
    parts.steps.forEach((step, index) => lines.push(`${index + 1}. ${step}`));
  }
  if (parts.checks.length > 0) {
    lines.push("", "### Before you say it is finished");
    for (const check of parts.checks) lines.push(`- ${check}`);
  }
  lines.push("", "### Rules", ...GUARDRAILS.map((rule) => `- ${rule}`), `- ${parts.stop}`);
  return lines.join("\n");
}

function escalate(
  base: Pick<Reprompt, "source" | "attempt" | "max_attempts" | "focus">,
  reason: string,
  goal?: string,
): Reprompt {
  const summary = `${reason} Stop editing and hand back to the user.`;
  const remaining = base.focus.map((item) => `${item.title} (${item.severity})`);
  const prompt = [
    "## Stop and report",
    "",
    summary,
    ...(goal ? ["", `Page goal: ${goal}`] : []),
    "",
    "Tell the user, in three short parts:",
    "1. What you changed in each attempt and what the audits showed.",
    remaining.length > 0
      ? `2. What is still open: ${remaining.join("; ")}.`
      : "2. What is still open, if anything.",
    "3. What you need from them to continue (a decision, real proof such as testimonials or numbers, or access).",
    "",
    "Do not make further edits until the user replies.",
  ].join("\n");
  return {
    ...base,
    status: "escalate",
    summary,
    acceptance_checks: [],
    stop_rule: "Attempt budget spent or no progress: wait for the user.",
    prompt,
  };
}

function fromAudit(data: Json, attempt: number | null, max: number, goal?: string): Reprompt {
  const all = findings(data.findings);
  const ranked = Array.isArray(data.priorities)
    ? data.priorities.filter(isObject).map((item) => String(item.finding_id))
    : [];
  const grade = typeof data.grade === "string" ? data.grade : "?";
  const overall = isObject(data.scores) && typeof data.scores.overall === "number" ? data.scores.overall : null;
  const blocking = all.filter((finding) => BLOCKING_SEVERITIES.has(finding.severity));
  const focus = focusFrom(blocking.length > 0 ? blocking : all, ranked);
  const base = { source: "audit_page" as const, attempt, max_attempts: max, focus };
  const score = overall === null ? `grade ${grade}` : `grade ${grade} (${overall}/100)`;

  if (PASSING_GRADES.has(grade) && blocking.length === 0) {
    const summary = `Static HTML checks pass at ${score} with no critical or high findings.`;
    const polish = focus.slice(0, 2);
    return {
      ...base,
      focus: polish,
      status: "done",
      summary,
      acceptance_checks: [],
      stop_rule: "Static audit complete. Rendered design and the visitor path still need review.",
      prompt: render({
        heading: "Static checks passed",
        summary: `${summary}${polish.length > 0 ? " Two optional polish items are listed; apply them only if they are quick." : ""}`,
        focus: polish,
        steps: ["Report the static score only. It cannot judge appearance or approve release. Address design objections against a selected reference, review the render on mobile and desktop, including tablet layouts, and test the visitor path."],
        checks: [],
        stop: "Do not run another audit loop for optional polish.",
        goal,
      }),
    };
  }

  if (attempt !== null && attempt >= max) {
    return escalate(base, `After ${attempt} attempts the page is still at ${score}.`, goal);
  }

  const summary = `The page is at ${score} with ${blocking.length} critical or high finding${blocking.length === 1 ? "" : "s"}. Fix the top ${focus.length}, redeploy, then verify.`;
  const checks = [
    "The page builds with no errors and renders at 375px and 1440px.",
    ...focus.map((item) => item.acceptance),
  ];
  return {
    ...base,
    status: "retry",
    summary,
    acceptance_checks: checks,
    stop_rule: stopRule(attempt, max),
    prompt: render({
      heading: `Fix round ${attempt === null ? "" : `${attempt + 1} `}— audit says ${score}`.replace("  ", " "),
      summary,
      focus,
      steps: [
        "Deploy or save the updated page.",
        "Call verify_fix with the previous URL or HTML as `before` and the new one as `after`.",
        "Send the verify_fix result back through the reprompt step to get the next instruction.",
      ],
      checks,
      stop: stopRule(attempt, max),
      goal,
    }),
  };
}

function fromVerify(data: Json, attempt: number | null, max: number, goal?: string): Reprompt {
  const comparison = isObject(data.comparison) ? data.comparison : {};
  const verdict = typeof comparison.verdict === "string" ? comparison.verdict : "unchanged";
  const persisting = findings(data.persisting);
  const introduced = findings(data.introduced);
  const resolved = findings(data.resolved);
  const after = isObject(data.after) ? data.after : {};
  const grade = typeof after.grade === "string" ? after.grade : "?";
  const blocking = persisting.filter((finding) => BLOCKING_SEVERITIES.has(finding.severity));
  const base = { source: "verify_fix" as const, attempt, max_attempts: max };

  if (verdict === "regressed" || (introduced.some((f) => BLOCKING_SEVERITIES.has(f.severity)) && resolved.length === 0)) {
    const focus = focusFrom(introduced);
    const summary = `The last change made the page worse (${introduced.length} new finding${introduced.length === 1 ? "" : "s"}, ${resolved.length} resolved). Undo it before trying anything else.`;
    if (attempt !== null && attempt >= max) return escalate({ ...base, focus }, summary, goal);
    const checks = ["The reverted page audits at least as well as the baseline."];
    return {
      ...base,
      status: "revert",
      focus,
      summary,
      acceptance_checks: checks,
      stop_rule: stopRule(attempt, max),
      prompt: render({
        heading: "Revert the last change",
        summary,
        focus,
        steps: [
          "Revert the edit that introduced these findings (git revert or restore the previous file), rather than patching on top of it.",
          "Re-apply only the parts of the change that targeted a listed finding, one at a time.",
          "Run verify_fix again against the same baseline and send the result back through the reprompt step.",
        ],
        checks,
        stop: stopRule(attempt, max),
        goal,
      }),
    };
  }

  const focus = focusFrom(blocking.length > 0 ? blocking : [...introduced, ...persisting]);
  if (PASSING_GRADES.has(grade) && blocking.length === 0 && !introduced.some((f) => BLOCKING_SEVERITIES.has(f.severity))) {
    const summary = `Verified: ${resolved.length} finding${resolved.length === 1 ? "" : "s"} resolved and the page is at grade ${grade} with nothing critical or high left.`;
    return {
      ...base,
      status: "done",
      focus: [],
      summary,
      acceptance_checks: [],
      stop_rule: "Done.",
      prompt: render({
        heading: "Static comparison complete",
        summary,
        focus: [],
        steps: ["Report the before/after static scores. They do not resolve design objections or verify the rendered workflow."],
        checks: [],
        stop: "Do not start another audit loop.",
        goal,
      }),
    };
  }

  if (verdict === "unchanged" && resolved.length === 0) {
    const summary = "Nothing changed between the two audits, so the fix probably never reached the page that was audited.";
    if (attempt !== null && attempt >= max) return escalate({ ...base, focus }, summary, goal);
    const checks = [
      "The `after` URL serves the new build (check a string you changed appears in its HTML).",
      ...focus.map((item) => item.acceptance),
    ];
    return {
      ...base,
      status: "retry",
      focus,
      summary,
      acceptance_checks: checks,
      stop_rule: stopRule(attempt, max),
      prompt: render({
        heading: "The fix did not land",
        summary,
        focus,
        steps: [
          "Confirm the change is saved, built and deployed to the URL you audited (or pass the new HTML directly as `after_html`).",
          "Check for a CDN or browser cache serving the old page.",
          "Run verify_fix again and send the result back through the reprompt step.",
        ],
        checks,
        stop: stopRule(attempt, max),
        goal,
      }),
    };
  }

  if (attempt !== null && attempt >= max) {
    return escalate({ ...base, focus }, `After ${attempt} attempts ${blocking.length} critical or high finding${blocking.length === 1 ? " is" : "s are"} still open.`, goal);
  }

  const summary = `Progress: ${resolved.length} resolved, ${persisting.length} still open${introduced.length > 0 ? `, ${introduced.length} new` : ""}. Keep going on what is left.`;
  const checks = focus.map((item) => item.acceptance);
  return {
    ...base,
    status: "retry",
    focus,
    summary,
    acceptance_checks: checks,
    stop_rule: stopRule(attempt, max),
    prompt: render({
      heading: "Next fix round",
      summary,
      focus,
      steps: [
        "Use the page you just verified as the new baseline (`before`).",
        "Deploy the next fixes, run verify_fix and send the result back through the reprompt step.",
      ],
      checks,
      stop: stopRule(attempt, max),
      goal,
    }),
  };
}

function fromError(error: Json, attempt: number | null, max: number): Reprompt {
  const code = typeof error.code === "string" ? error.code : "unknown_error";
  const message = typeof error.message === "string" ? error.message : "The call failed.";
  const base = { source: "error" as const, attempt, max_attempts: max, focus: [] };

  if (code === "usage_limit_exceeded") {
    return {
      ...base,
      status: "escalate",
      summary: "The account is out of calls; only the user can change that.",
      acceptance_checks: [],
      stop_rule: "Wait for the user.",
      prompt: ["## Tell the user", "", "Quote this message to the user verbatim, then wait:", "", `> ${message}`].join("\n"),
    };
  }
  if (code === "invalid_input") {
    // REST puts schema issues in `issues`; MCP and other errors use `details`.
    const detail = error.issues ?? error.details;
    const details = detail === undefined ? "" : `\n\nDetails:\n\n\`\`\`json\n${JSON.stringify(detail, null, 2).slice(0, 4000)}\n\`\`\``;
    return {
      ...base,
      status: "fix_input",
      summary: "The request was rejected before it ran; correct the arguments and call again once.",
      acceptance_checks: ["The corrected call matches the tool's input schema (see GET /api/v1 or the MCP tool definition)."],
      stop_rule: "Retry once with corrected input; if it fails the same way, show the error to the user.",
      prompt: [
        "## Fix the call",
        "",
        `The tool rejected its input: ${message}${details}`,
        "",
        "Correct only the named fields, keep everything else the same, and call the tool once more.",
      ].join("\n"),
    };
  }
  const retryable = error.retryable === true || code === "rate_limited" || code === "internal_error";
  if (retryable && (attempt === null || attempt < max)) {
    return {
      ...base,
      status: "retry",
      summary: "A temporary failure; the same call should work after a short wait.",
      acceptance_checks: [],
      stop_rule: stopRule(attempt, max),
      prompt: ["## Retry", "", `The call failed with \`${code}\`: ${message}`, "", "Wait a few seconds and make the identical call once more. Do not change the input."].join("\n"),
    };
  }
  return escalate(base, `The call failed with \`${code}\`: ${message}`);
}

export function buildReprompt(input: RepromptInput): Reprompt {
  const parsed = RepromptInput.parse(input);
  const data = unwrap(parsed.result);
  const attempt = parsed.attempt ?? null;
  const max = parsed.max_attempts;

  if (isObject(data) && data.ok === false && isObject(data.error)) return fromError(data.error, attempt, max);
  if (isObject(data) && isObject(data.comparison) && Array.isArray(data.persisting)) {
    return fromVerify(data, attempt, max, parsed.goal);
  }
  if (isObject(data) && Array.isArray(data.findings) && typeof data.grade === "string") {
    return fromAudit(data, attempt, max, parsed.goal);
  }

  const summary = "This is not an audit_page or verify_fix result, so there is nothing to reprompt from.";
  return {
    status: "fix_input",
    source: "unknown",
    attempt,
    max_attempts: max,
    summary,
    focus: [],
    acceptance_checks: [],
    stop_rule: "Run audit_page first.",
    prompt: [
      "## Audit first",
      "",
      summary,
      "",
      "Call audit_page on the deployed page (or its HTML) and pass the whole result back to the reprompt step.",
    ].join("\n"),
  };
}
