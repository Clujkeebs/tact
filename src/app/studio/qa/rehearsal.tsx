"use client";
import { useState } from "react";
import { candidate, inspectSample, sample } from "@/lib/projects/qa-sample";

export function Rehearsal() {
  const [fixed, revise] = useState(false);
  const [report, show] = useState<ReturnType<typeof inspectSample>>();
  const input = fixed ? candidate() : sample;
  function change(next: boolean) {
    revise(next);
    show(undefined);
  }
  return <section aria-label="Test workspace" className="card mt-6 grid gap-5 p-5">
    <div>
      <h2 className="font-heading text-xl">button.json · {fixed ? "Candidate" : "Original"}</h2>
      <pre className="mt-2 whitespace-pre-wrap rounded-control bg-elevated p-3 text-sm">{JSON.stringify(input, null, 2)}</pre>
    </div>
    <div className="grid min-h-20 place-items-center rounded-control border border-line/40">
      <span aria-hidden="true" className="inline-flex items-center rounded-control px-5 text-sm" style={{ color: input.text, background: input.surface, height: input.height }}>{input.label}</span>
    </div>
    <p className="text-sm text-muted">The sample is inert. Check normal text contrast against 4.5:1 and target height against 44 px.</p>
    <div className="flex flex-wrap gap-2">
      <button className="btn-primary" onClick={() => show(inspectSample(fixed))}>Run two checks</button>
      {!fixed && report && <button className="btn-ghost" onClick={() => change(true)}>Preview a fix</button>}
      {(fixed || report) && <button className="btn-ghost" onClick={() => change(false)}>Discard changes</button>}
    </div>
    <div role="status">
      {report ? <>
        <h3 className="font-medium">{report.fixture} · {report.revision} · {report.checks.filter(c => c.passed).length} of 2 passed</h3>
        {report.checks.map(c => <p key={c.name} className="mt-2 text-sm">{c.passed ? "Pass" : "Fail"} · {c.name} · {c.observed} ({c.expected})</p>)}
      </> : <p>{fixed ? "Candidate ready. Run the same checks again." : "No checks run."}</p>}
    </div>
  </section>;
}
