"use client";

import { useState } from "react";
import { checkResponse, describeRule, RESPONSE_ATTEMPTS, RESPONSE_LIMIT, type ResponseRule } from "@/lib/prompts/response";
import { CopyButton } from "./copy-button";

export function AnswerReview({ rules, check, example }: {rules: ResponseRule[]; check: string; example?: string}) {
  const [answer, setAnswer] = useState("");
  const [issue, setIssue] = useState("");
  const [attempt, setAttempt] = useState(1);
  const [previous, setPrevious] = useState<{ score: number; rules: string }>();
  const signature = JSON.stringify(rules);
  const comparable = previous?.rules === signature;
  const round = comparable ? attempt : 1;
  const result = checkResponse(rules, answer, round);
  const count = result.results.filter(r => r.pass).length;
  const ready = !!answer.trim();
  const feedback = issue.trim();
  const revision = feedback && result.status !== "stop"
    ? [result.status === "retry" ? result.prompt : "Revise the previous answer while keeping all original requirements.", "Address this feedback.", feedback].join("\n")
    : result.prompt;
  const revise = result.status === "retry" || result.status === "stop" || !!feedback;
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="agent-response" className="text-base">Agent’s answer</label>
        {example && !ready && round === 1 && <button type="button" className="min-h-9 text-sm text-accent underline underline-offset-4"
          onClick={() => setAnswer(example)}>Try a sample answer</button>}
      </div>
      <textarea id="agent-response" spellCheck={false} rows={4} maxLength={RESPONSE_LIMIT} value={answer}
        onChange={e => setAnswer(e.target.value)}
        placeholder="Paste the answer here. It stays in this tab."
        className="w-full resize-y rounded-xl border border-line/60 bg-background p-4 text-base leading-relaxed" />
      {rules.length > 0 ? (
        <>
          <p className="text-sm text-accent" role="status">{ready ? `${count} of ${rules.length} format checks passed` : "Checks from your request"}
            {comparable && ` · Previous answer passed ${previous.score}`}</p>
          <ul className="divide-y divide-line/40">
            {rules.map((rule, i) => (
              <li key={i} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2 text-sm">
                <span className="min-w-0 [overflow-wrap:anywhere]">{describeRule(rule)}</span>
                {ready && <span className={result.results[i].pass ? "text-success" : "text-accent"}>
                  {result.results[i].pass ? "Pass" : "Check"} · {result.results[i].observed}
                </span>}
              </li>
            ))}
          </ul>
          <p className="text-xs leading-relaxed text-muted">Words split at spaces. Use a dash for each bullet and a blank line between separate drafts. Character counts include links as typed. Verify accuracy yourself.</p>
        </>
      ) : <p className="text-sm leading-relaxed text-muted">This task needs a human check. {check}</p>}
      <label className="block text-sm text-muted">
        What did it miss?
        <textarea className="mt-2 w-full resize-y rounded-xl border border-line/60 bg-background p-3 text-base text-ink"
          value={issue} onChange={e => setIssue(e.target.value)} maxLength={800} rows={2} placeholder="Optional feedback for the next pass" />
      </label>
      {ready && revise && (
        <div className="space-y-3 border-t border-line/50 pt-4">
          <h3 className="font-body text-sm text-accent">{round >= RESPONSE_ATTEMPTS ? "Review the remaining issues" : "Follow-up prompt"} · {round} / {RESPONSE_ATTEMPTS}</h3>
          <p className="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">{round >= RESPONSE_ATTEMPTS && feedback && result.status !== "stop" ? "Check whether your feedback conflicts with the original request before asking for another revision." : revision}</p>
          {round < RESPONSE_ATTEMPTS && (
            <div className="flex flex-wrap gap-2">
              <CopyButton key={revision} value={revision} label="Copy follow-up" />
              <button type="button" className="btn-ghost !py-2 !text-sm" onClick={() => {
                setPrevious({score: count, rules: signature}); setAnswer(""); setIssue(""); setAttempt(round + 1);
                document.getElementById("agent-response")?.focus();
              }}>Check a revision</button>
            </div>
          )}
        </div>
      )}
      {(ready || round > 1) && <button type="button" onClick={() => { setAnswer(""); setIssue(""); setAttempt(1); setPrevious(undefined); }}
        className="min-h-10 text-sm text-muted underline underline-offset-4">Reset answer</button>}
    </div>
  );
}
