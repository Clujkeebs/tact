"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { checkRules, gradeFor, readSharedScore, scoreLink, type RulesKind, type RulesReport } from "@/lib/rules-checker";
import { CopyButton } from "./copy-button";
import { FIELD_CLASS } from "./prompt-composer";

const KINDS: { id: RulesKind; name: string; file: string }[] = [
  { id: "claude", name: "CLAUDE.md", file: "CLAUDE.md" },
  { id: "agents", name: "AGENTS.md", file: "AGENTS.md" },
  { id: "cursor", name: "Cursor rule", file: "rule.mdc" },
];

/** Worst first. A paste with thousands of findings would otherwise freeze a phone. */
const MOST_SHOWN = 50;

const SAMPLE = `# Shop

## Setup
- Use npm to install packages.
- Run \`npm run lint\` before every commit.
- Read AGENTS.md before you start.

## Code
- Write clean code and follow best practices.
- Money is integer cents. Never use a float for a price.
- API handlers live in \`src/api/handlers/\`.

## Testing
- Use pnpm to run the tests.
- Run \`npm run lint\` before every commit.
`;

const onHashChange = (tell: () => void) => {
  window.addEventListener("hashchange", tell);
  return () => window.removeEventListener("hashchange", tell);
};

function lineLabel(lines: number[]) {
  if (!lines.length) return "Whole file";
  return lines.length === 1 ? `Line ${lines[0]}` : `Lines ${lines.slice(0, -1).join(", ")} and ${lines.at(-1)}`;
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Grades a pasted rules file in the browser. The fields have no names and sit outside a form, so there is
 * nothing to submit even before the script has loaded.
 */
export function RulesChecker({ page }: { page: string }) {
  const id = useId();
  const [kind, setKind] = useState<RulesKind>("claude");
  const [text, setText] = useState("");
  const [packageText, setPackageText] = useState("");
  const [result, setResult] = useState<{ report: RulesReport; kind: RulesKind; text: string; packageText: string } | null>(null);
  const shared = readSharedScore(useSyncExternalStore(onHashChange, () => window.location.hash, () => ""));

  const check = (value: string, as: RulesKind, scripts: string) => setResult({ report: checkRules(value, as, scripts), kind: as, text: value, packageText: scripts });
  const stale = result !== null && (result.text !== text || result.kind !== kind || result.packageText !== packageText);
  const report = result?.report;
  const file = KINDS.find((entry) => entry.id === (result?.kind ?? kind))!.file;

  return (
    <div>
      {shared !== null && !result ? (
        <p className="mb-5 rounded-card border border-line/60 bg-surface/80 px-4 py-3 text-sm leading-relaxed">
          Someone shared a score of <strong>{shared} out of 100, grade {gradeFor(shared)}</strong>. The link holds that number and nothing about their file. Paste yours to get your own.
        </p>
      ) : null}

      <fieldset>
        <legend className="eyebrow">Which file is it?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {KINDS.map((entry) => (
            <label key={entry.id} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-line/70 px-3.5 text-sm has-[:checked]:border-accent has-[:checked]:text-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent">
              <input type="radio" name={`${id}-kind`} checked={kind === entry.id} onChange={() => setKind(entry.id)} className="accent-[var(--color-accent)]" />
              {entry.name}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="mt-5 block" htmlFor={`${id}-text`}><span className="eyebrow">Paste the file</span></label>
      <textarea
        id={`${id}-text`}
        rows={12}
        spellCheck={false}
        autoComplete="off"
        value={text}
        onChange={(event) => setText(event.target.value)}
        className={`${FIELD_CLASS} font-mono !text-base sm:!text-[13px]`}
      />

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer py-2.5 text-muted hover:text-ink">Also check its commands against package.json</summary>
        <label className="mt-1 block" htmlFor={`${id}-package`}><span className="eyebrow">Paste package.json</span></label>
        <textarea
          id={`${id}-package`}
          rows={5}
          spellCheck={false}
          autoComplete="off"
          value={packageText}
          onChange={(event) => setPackageText(event.target.value)}
          className={`${FIELD_CLASS} font-mono !text-base sm:!text-[13px]`}
        />
      </details>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" onClick={() => check(text, kind, packageText)}>Check the file</button>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            setKind("claude");
            setText(SAMPLE);
            setPackageText("");
            check(SAMPLE, "claude", "");
          }}
        >
          Try a sample
        </button>
        <p className="text-sm text-muted">Checked in this tab. Nothing is uploaded or saved.</p>
      </div>

      <div aria-live="polite" className="mt-8">
        {stale ? <p className="mb-4 text-sm text-warning">You changed the text since this result. Check it again.</p> : null}
        {report && report.score === null ? <p className="text-sm">There is nothing to grade. Paste the contents of the file above.</p> : null}
        {report && report.score !== null ? (
          <section aria-labelledby={`${id}-result`}>
            <h2 id={`${id}-result`} className="font-heading text-3xl tracking-tight">
              Grade {report.grade}, {report.score} out of 100
            </h2>
            <p className="mt-2 text-sm text-muted">
              {report.stats.lines.toLocaleString("en-US")} {report.stats.lines === 1 ? "line" : "lines"}, {report.stats.characters.toLocaleString("en-US")} characters, {report.findings.length === 0 ? "nothing to fix" : `${report.findings.length} ${report.findings.length === 1 ? "thing" : "things"} to fix`}.
              {report.packageJson === "unreadable" ? " The package.json was not valid JSON, so commands were not checked." : ""}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <CopyButton label="Copy score link" context="without your file" value={scoreLink(page, report.score)} />
            </div>

            {report.findings.length ? (
              <ol className="mt-6 divide-y divide-line/40 border-y border-line/40">
                {report.findings.slice(0, MOST_SHOWN).map((finding, index) => (
                  <li key={index} className="py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <h3 className="font-medium">{finding.title}</h3>
                      <span className="text-[13px] text-muted">{lineLabel(finding.lines)}</span>
                    </div>
                    <p className="mt-1 break-words text-sm text-muted">{finding.evidence}</p>
                    <p className="mt-2 max-w-[68ch] text-sm leading-relaxed">{finding.fix}</p>
                  </li>
                ))}
              </ol>
            ) : null}
            {report.findings.length > MOST_SHOWN ? <p className="mt-3 text-sm text-muted">Showing the first {MOST_SHOWN}. Fix these and check again to see the rest.</p> : null}
            {report.findings.length ? null : (
              <p className="mt-6 max-w-[62ch] text-sm leading-relaxed">None of the checks below found a problem. That says the file is short, specific and consistent. It does not say the rules are right.</p>
            )}

            {report.commands.length ? (
              <div className="mt-6">
                <h3 className="font-medium">Commands to try yourself</h3>
                <p className="mt-1 text-sm text-muted">The file tells the agent to run these. This page cannot run them, so check that each one still works.</p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {report.commands.map((command) => <li key={command}><code className="rounded-control border border-line/50 px-2 py-1 font-mono text-[13px]">{command}</code></li>)}
                </ul>
              </div>
            ) : null}

            {report.findings.length ? (
              <div className="code-frame mt-6 min-w-0">
                <div className="code-frame-head">
                  <span className="code-frame-title">Cleaned {file}</span>
                  <span className="flex gap-2">
                    <button type="button" onClick={() => download(file, report.cleaned)} className="inline-flex min-h-10 items-center rounded-control border border-line/60 px-3 text-[13px] font-medium text-ink/80 hover:border-ink/40 hover:text-ink">Download</button>
                    <CopyButton value={report.cleaned} context="the cleaned file" />
                  </span>
                </div>
                <pre tabIndex={0} aria-label={`Cleaned ${file}`} className="code-frame-body max-h-[420px]"><code>{report.cleaned}</code></pre>
              </div>
            ) : null}
            {report.findings.length ? (
              <p className="mt-3 max-w-[68ch] text-sm text-muted">
                Only safe edits are made for you: secrets are blanked{report.removedLines ? ` and ${report.removedLines} repeated ${report.removedLines === 1 ? "line is" : "lines are"} gone` : " and exact repeats removed"}. Vague rules, conflicts and length are yours to decide.
              </p>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}
