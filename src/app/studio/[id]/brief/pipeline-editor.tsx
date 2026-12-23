"use client";

import { useState, useTransition } from "react";
import { rehearse, scenarios, stages, type Plan, type Scenario } from "@/lib/projects/pipeline";

const control = "mt-1 min-h-12 w-full rounded-control border border-line bg-background p-3 text-base text-ink";

export function PipelineEditor({ initial, version, saveAction }: {
  initial: Plan;
  version?: number;
  saveAction: (steps: Plan) => Promise<"conflict" | "invalid" | "saved">;
}) {
  const [plan, setPlan] = useState(initial);
  const [scenario, setScenario] = useState<Scenario>("missing");
  const [run, setRun] = useState<ReturnType<typeof rehearse>>();
  const [error, setError] = useState("");
  const [saving, startSave] = useTransition();
  const changed = JSON.stringify(plan) !== JSON.stringify(initial);

  return <section className="card space-y-5 p-4 sm:p-6" aria-labelledby="pipeline-title">
    <p className="eyebrow">{changed ? "Unsaved changes" : version ? "Saved draft · v" + version : "Starter template"}</p>
    <h2 id="pipeline-title" className="font-heading text-2xl">Review pipeline</h2>
    <p className="text-sm text-muted">Edit each handoff for this brief. Save only non-sensitive instructions.
      Replacing or revoking the brief clears its private draft.</p>
    <fieldset disabled={saving} className="min-w-0 space-y-5">
      {stages.map((stage, i) => <div key={stage} className="border-t border-line/60 pt-4">
        <h3 className="mb-3 flex items-center gap-3 font-medium">
          <span className="grid size-8 place-items-center rounded-full bg-elevated font-mono text-sm">{i + 1}</span>{stage}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {(["input", "evidence"] as const).map(field => <label key={field} className="min-w-0 text-sm text-muted">
            <span className="sr-only">{stage} </span>{field === "input" ? "Input" : "Evidence needed"}
            <textarea className={control} rows={3} maxLength={180} value={plan[i][field]} onChange={event => {
              const next: Plan = [...plan];
              next[i] = { ...next[i], [field]: event.target.value };
              setPlan(next);
              setRun(undefined);
              setError("");
            }} />
          </label>)}
        </div>
      </div>)}
      <button type="button" className="btn-ghost disabled:opacity-60" disabled={!!version && !changed}
        onClick={() => startSave(async () => {
          try {
            const result = await saveAction(plan);
            setError(result === "conflict" ? "Project changed or unavailable. Reload and review before saving again."
              : result === "invalid" ? "Use 3–180 characters on one line per field. Remove links and sensitive details." : "");
          } catch {
            setError("Save unconfirmed. Reload to check the latest draft.");
          }
        })}>{saving ? "Saving…" : "Save private draft"}</button>
      {error && <p role="alert">{error}</p>}
    </fieldset>
    <div className="space-y-3 border-t border-line pt-5">
      <label className="block text-sm">Simulation scenario
        <select className={control} value={scenario} onChange={event => {
          setScenario(event.target.value as Scenario);
          setRun(undefined);
        }}>
          {Object.entries(scenarios).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <button type="button" className="btn-primary" onClick={() => setRun(rehearse(plan, scenario))}>Run simulation</button>
      <p className="text-sm text-muted">Checks the sequence, sample references and reviewer role in this tab.
        No agents run. No evidence is verified or sample results saved.</p>
      <div role="status" aria-atomic="true">
        {run && <>
          <h3 className="rounded-control border border-line bg-background p-3 font-medium">{run.stop ? "Stopped at " + run.stop : "Simulation passed · real proof still required"}</h3>
          <p className="mt-2 text-sm">Simulation only · no actual execution or real evidence recorded by this check.</p>
          <ol aria-label="Simulation steps" className="mt-3 space-y-3">
            {stages.map((stage, i) => {
              const receipt = run.receipts[i];
              return <li key={stage} className="rounded-control bg-background p-3 text-sm">
                <strong>{stage}</strong> · {receipt ? receipt.reference ? "Simulated" : "Stopped" : "Skipped"}
                {receipt && <>
                  <p>{receipt.owner} · {receipt.from} → {receipt.input}</p>
                </>}
                <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                  <div><dt className="text-xs text-muted">Evidence required</dt><dd>{plan[i].evidence.trim() || "Missing requirement"}</dd></div>
                  <div><dt className="text-xs text-muted">Sample accepted</dt><dd>{receipt?.reference || "None"}</dd></div>
                </dl>
              </li>;
            })}
          </ol>
        </>}
      </div>
    </div>
  </section>;
}
