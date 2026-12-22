import { ApiError } from "../errors";
import { auditPage, PROOF_UNCHECKED_IDS, URL_ONLY_FINDING_IDS } from "./audit-page";
import type { z } from "zod";
import type { VerifyFixInput, VerifyFixOutput } from "./schemas";

/**
 * verify_fix — the close of the audit loop.
 *
 * `audit_page` tells an agent what to fix. This tool answers the next question:
 * did the change actually help? It audits a baseline and the current page with
 * the same deterministic rule set, then diffs the findings by stable rule id.
 *
 * It is deliberately not a second audit engine: both sides run through
 * `auditPage`, so the comparison uses the rules a fresh audit would (a cached
 * result can still age out). The verdict comes from the findings, not the
 * score: response time is environmental, so a TTFB difference alone must never
 * read as a fix.
 */

type Input = z.infer<typeof VerifyFixInput>;
type Output = z.infer<typeof VerifyFixOutput>;
type Audit = Awaited<ReturnType<typeof auditPage>>;
type Finding = Audit["findings"][number];
type Verdict = Output["comparison"]["verdict"];

/**
 * Findings decide the verdict. New problems with no fixes are a regression;
 * fixes plus new problems are mixed; fixes alone are an improvement. A score
 * that moves without a finding changing (for example a TTFB swing) is not one.
 */
export function findingVerdict(resolvedCount: number, introducedCount: number): Verdict {
  if (introducedCount === 0) return resolvedCount > 0 ? "improved" : "unchanged";
  return resolvedCount > 0 ? "mixed" : "regressed";
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

function buildNotes(input: Input): string[] {
  const notes = [
    "The before document is caller-supplied: `resolved` means the check no longer fires on the after page, not that a particular change caused it.",
  ];
  if (input.before_html !== undefined || input.after_html !== undefined) {
    notes.push(
      "Inline HTML is measured as a saved snapshot: response-time checks are skipped, so the comparison covers markup, content, image metadata and document size only.",
    );
  } else {
    notes.push(
      "Both pages are fetched live, so server response time and document size can move the speed score by a point or two without a markup change.",
    );
  }
  return notes;
}

async function auditSide(label: "Before" | "After", input: Input, kind = input.kind): Promise<Audit> {
  const url = label === "Before" ? input.before_url : input.after_url;
  const html = label === "Before" ? input.before_html : input.after_html;
  try {
    return await auditPage({
      ...(url ? { url } : { html: html ?? "" }),
      goal: input.goal,
      kind,
    });
  } catch (error) {
    if (error instanceof ApiError) {
      // Name the side: "Could not resolve example.com" is useless when two
      // different pages were fetched in parallel.
      throw new ApiError(error.status, error.code, `${label} page: ${error.message}`, error.details, error.retryable);
    }
    throw error;
  }
}

function sideOf(audit: Audit): Output["before"] {
  return {
    source: audit.source.type,
    value: audit.source.value,
    status: audit.source.status,
    bytes: audit.source.bytes,
    ttfb_ms: audit.source.ttfb_ms,
    scores: audit.scores,
    grade: audit.grade,
  };
}

export function compareAudits(before: Audit, after: Audit, notes: string[]): Output {
  const sameSourceType = before.source.type === after.source.type;
  const allNotes = [...notes];

  // Response time is environmental: two fetches seconds apart can differ, and
  // an inline snapshot has none at all. It still contributes to each side's
  // score, but it is never a "resolved" or "introduced" page finding.
  const excludedFindings = [
    ...new Set(
      [...before.findings, ...after.findings]
        .filter((finding) => URL_ONLY_FINDING_IDS.has(finding.id))
        .map((finding) => finding.id),
    ),
  ];
  const beforeFindings = before.findings.filter((finding) => !URL_ONLY_FINDING_IDS.has(finding.id));
  const afterFindings = after.findings.filter((finding) => !URL_ONLY_FINDING_IDS.has(finding.id));
  const beforeById = new Map(beforeFindings.map((finding) => [finding.id, finding]));
  const afterById = new Map(afterFindings.map((finding) => [finding.id, finding]));

  // Both finding lists are already ordered by impact, then effort, then id.
  const resolved = beforeFindings.filter((finding) => !afterById.has(finding.id));
  const persisting = beforeFindings
    .filter((finding) => afterById.has(finding.id))
    .map((finding) => afterById.get(finding.id) as Finding);
  const introduced = afterFindings.filter((finding) => !beforeById.has(finding.id));

  if (excludedFindings.length > 0) {
    allNotes.push(
      "`slow-ttfb` is excluded from the finding diff because response time varies between fetches (and inline HTML has none); it still contributes to the score delta.",
    );
  } else if (!sameSourceType) {
    allNotes.push(
      "The sides use different source types, so only markup, content, image metadata and document size are compared.",
    );
  }
  if (before.source.type === "url" && after.source.type === "url" && before.source.value === after.source.value) {
    allNotes.push(
      "Both sides resolved to the same URL, so both were measured now; pass the previous deployment or a saved `before_html` snapshot for a real before/after.",
    );
  }

  const overallDelta = after.scores.overall - before.scores.overall;
  const verdict = findingVerdict(resolved.length, introduced.length);
  if (introduced.some((finding) => PROOF_UNCHECKED_IDS.has(finding.id))) {
    allNotes.push("This change added proof that nobody can check. Adding it is not an improvement: link each number and quote to its source, or take it out.");
  } else if (resolved.some((finding) => PROOF_UNCHECKED_IDS.has(finding.id))) {
    allNotes.push("Proof that nobody can check is gone or is now sourced. A page without testimonials is not marked down for that.");
  }
  const grades = before.grade === after.grade ? after.grade : `${before.grade} → ${after.grade}`;
  // The verdict leads: an agent quoting only the score cannot turn a +3 TTFB
  // swing into an "improvement" that the finding diff denies.
  const verdictLabel = verdict.charAt(0).toUpperCase() + verdict.slice(1);
  const summaryBase = `${verdictLabel}. Overall ${before.scores.overall} → ${after.scores.overall} (${signed(overallDelta)}, ${grades}): ${resolved.length} resolved, ${persisting.length} persisting, ${introduced.length} new.`;
  const summary =
    excludedFindings.length > 0
      ? `${summaryBase} Excluded from the finding diff: ${excludedFindings.join(", ")}; the score still includes ${
          excludedFindings.length === 1 ? "it" : "them"
        }.`
      : summaryBase;

  const next: string[] = [];
  const fixFirst = introduced;
  if (fixFirst.length > 0) {
    next.push(
      `Fix the ${fixFirst.length === 1 ? "new finding" : `${fixFirst.length} new findings`} first: ${fixFirst
        .slice(0, 3)
        .map((finding) => finding.title)
        .join(", ")}.`,
    );
  }
  if (persisting.length > 0) {
    next.push(
      `${fixFirst.length > 0 ? "Then the" : "The"} highest-impact remaining ${
        persisting.length === 1 ? "finding" : "findings"
      }: ${persisting
        .slice(0, 3)
        .map((finding) => finding.title)
        .join(", ")}.`,
    );
  }
  if (introduced.length === 0 && persisting.length === 0) {
    if (resolved.length > 0) {
      next.push(
        "Every comparable finding from the baseline is resolved; keep this pair as the reference for the next change.",
      );
    } else if (excludedFindings.length > 0) {
      next.push("No comparable finding changed; a response-time-only difference is not treated as a fix.");
    } else {
      next.push("Neither audit found a comparable problem; re-run after a meaningful change rather than on a schedule.");
    }
  }
  next.push("Re-run verify_fix after the next change, using this page (or its HTML) as the new `before`.");

  return {
    comparison: {
      verdict,
      summary,
      resolved_count: resolved.length,
      persisting_count: persisting.length,
      introduced_count: introduced.length,
      excluded_findings: excludedFindings,
      delta_basis: "full_audit",
    },
    before: sideOf(before),
    after: sideOf(after),
    delta: {
      overall: overallDelta,
      hierarchy: after.scores.hierarchy - before.scores.hierarchy,
      cta: after.scores.cta - before.scores.cta,
      trust: after.scores.trust - before.scores.trust,
      clarity: after.scores.clarity - before.scores.clarity,
      mobile: after.scores.mobile - before.scores.mobile,
      speed: after.scores.speed - before.scores.speed,
    },
    resolved,
    persisting,
    introduced,
    notes: allNotes,
    next,
  };
}

export async function verifyFix(input: Input): Promise<Output> {
  // Both audits are independent network/parse jobs. Running them together keeps
  // the worst case near one fetch timeout instead of two.
  const [before, firstAfter] = await Promise.all([auditSide("Before", input), auditSide("After", input)]);
  // Both sides are graded as the same kind of page, or a score could move only
  // because a different set of checks applied.
  const after =
    firstAfter.page.kind === before.page.kind ? firstAfter : await auditSide("After", input, before.page.kind);
  return compareAudits(before, after, buildNotes(input));
}
