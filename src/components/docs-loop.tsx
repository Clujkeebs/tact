import type { ReactNode } from "react";
import type { z } from "zod";

import { AgentFirstPrompt } from "@/components/agent-first-prompt";
import { CodeBlock } from "@/components/code-block";
import demoRuns from "@/data/demo-runs.generated.json";
import { SetupInput } from "@/lib/agent/inventory";
import { RememberInput } from "@/lib/agent/memory";
import { FinishInput, RUN_OUTCOMES, StartInput } from "@/lib/agent/run";
import { SaveSkillInput } from "@/lib/agent/user-skills";
import { workspaceToolMeta, type WorkspaceToolName } from "@/lib/mcp/workspace-catalogue";
import { inputJsonSchema } from "@/lib/tools/json-schema";

/** One input of a loop tool, read from the schema the MCP server validates against. */
export interface LoopField {
  name: string;
  type: string;
  required: boolean;
  description: string;
}

interface JsonSchemaProperty {
  type?: string;
  description?: string;
  enum?: unknown[];
}

/**
 * The inputs of a tool as rows for the docs, in schema order. The names, the
 * required flags and the descriptions are the ones the agent is given, so this
 * list cannot drift from the tool. An unreadable schema yields no rows.
 */
export function loopFields(schema: z.ZodTypeAny): LoopField[] {
  const json = inputJsonSchema(schema) as { properties?: Record<string, JsonSchemaProperty>; required?: string[] } | null;
  const required = new Set(json?.required ?? []);
  return Object.entries(json?.properties ?? {}).map(([name, property]) => ({
    name,
    type: Array.isArray(property.enum) ? property.enum.map(String).join(" | ") : (property.type ?? ""),
    required: required.has(name),
    description: property.description ?? "",
  }));
}

/**
 * The first generated run: what `start` returned for a request a person would
 * type. `request` is what the script sent, so it is shown apart from the reply.
 */
const { request: SAMPLE_REQUEST, ...SAMPLE_RESPONSE } = demoRuns.runs[0];

function Tool({ children }: { children: ReactNode }) {
  return <code className="font-mono text-[0.92em] text-ink">{children}</code>;
}

function Inputs({ tool, schema }: { tool: WorkspaceToolName; schema: z.ZodTypeAny }) {
  const fields = loopFields(schema);
  if (fields.length === 0) return null;
  return (
    <details className="group mt-1">
      <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-2 text-[13px] font-medium text-ink">
        <span className="font-mono text-muted transition group-open:rotate-45" aria-hidden="true">
          +
        </span>
        Inputs of {tool}
      </summary>
      <dl className="divide-y divide-line/20 border-y border-line/20">
        {fields.map((field) => (
          <div key={field.name} className="grid gap-x-4 gap-y-0.5 py-2 text-xs leading-relaxed sm:grid-cols-[9rem_minmax(0,1fr)]">
            <dt className="min-w-0 break-words font-mono text-[11.5px] text-ink">
              {field.name}
              {field.required ? null : <span className="font-body text-muted"> (optional)</span>}
            </dt>
            <dd className="min-w-0 text-muted">
              {field.description}
              {field.type.includes(" | ") ? <span className="mt-0.5 block break-words font-mono text-[11px]">{field.type}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

/** A row of the loop: the step on the left, what happens on the right. */
function Row({ label, name, isTool, children }: { label: string; name: string; isTool: boolean; children: ReactNode }) {
  return (
    <div className="grid gap-x-8 gap-y-2 py-5 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
      <div className="flex items-baseline gap-3 sm:block">
        <p className="font-mono text-[11px] tabular-nums text-muted">{label}</p>
        <h3 className={`text-ink sm:mt-1 ${isTool ? "font-mono text-sm font-medium" : "font-body text-sm font-medium"}`}>{name}</h3>
      </div>
      <div className="min-w-0 text-sm leading-relaxed text-muted">{children}</div>
    </div>
  );
}

function Exchange({ sends, returns }: { sends: ReactNode; returns: ReactNode }) {
  return (
    <dl className="space-y-2">
      <div className="grid gap-x-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
        <dt className="text-ink/85">Your agent sends</dt>
        <dd>{sends}</dd>
      </div>
      <div className="grid gap-x-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
        <dt className="text-ink/85">Tact returns</dt>
        <dd>{returns}</dd>
      </div>
    </dl>
  );
}

/**
 * The top of /docs: the loop an agent runs on every task, the prompt that
 * starts it and a real `start` response. Tool titles come from the workspace
 * catalogue and the inputs from the schemas, so only the explanations are prose.
 */
export function DocsLoop() {
  return (
    <section id="loop" className="mt-12 scroll-mt-24">
      <h2 className="font-heading text-2xl tracking-tight">The loop</h2>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Every task runs the same way: start, work, finish. Your agent calls <Tool>start</Tool> before it reads a file
        and <Tool>finish</Tool> when the work is done, stopped or failed. That is how a rule you stated once reaches
        every task, and how a mistake made once is not made again.
      </p>

      <div className="mt-6 divide-y divide-line/30 border-y border-line/30">
        <Row label="1" name="start" isTool>
          <p className="text-ink">{workspaceToolMeta("start").title}</p>
          <div className="mt-2">
            <Exchange
              sends="The request exactly as you wrote it, and the project it belongs to."
              returns="The run: the rules, permissions and lessons that apply, which of your installed skills and servers fit, a plan with a check for each step, and what done means. It is the only call in the loop that counts against your quota."
            />
          </div>
          <Inputs tool="start" schema={StartInput} />
        </Row>

        <Row label="2" name="work" isTool={false}>
          <p>
            Your agent does the task, following the plan and proving each step with its check. A larger job comes back
            as a mission: <Tool>next_step</Tool> hands over one step at a time, and a gated step completes only with
            evidence.
          </p>
        </Row>

        <Row label="3" name="finish" isTool>
          <p className="text-ink">{workspaceToolMeta("finish").title}</p>
          <div className="mt-2">
            <Exchange
              sends={`The run value from start, the outcome (${RUN_OUTCOMES.join(", ")}), the evidence, what worked, what went wrong and anything you corrected.`}
              returns="What Tact kept: problems and their fixes as lessons, your corrections as preferences, and credit for the skills and tools used on a run with evidence. Free."
            />
          </div>
          <Inputs tool="finish" schema={FinishInput} />
        </Row>

        <Row label="Once per client" name="setup" isTool>
          <p className="text-ink">{workspaceToolMeta("setup").title}</p>
          <div className="mt-2">
            <Exchange
              sends="Every MCP server, skill, plugin and connector the client has installed."
              returns="What each one is for, where two overlap and what is missing. From then on start routes each task to your own tools first. Free."
            />
          </div>
          <Inputs tool="setup" schema={SetupInput} />
        </Row>

        <Row label="Any time" name="save_skill" isTool>
          <p className="text-ink">{workspaceToolMeta("save_skill").title}</p>
          <p className="mt-2">
            Keeps a way of doing a job (when to use it, the steps, the check) so <Tool>start</Tool> hands it back the
            next time the same kind of job comes up. Free.
          </p>
          <Inputs tool="save_skill" schema={SaveSkillInput} />
        </Row>

        <Row label="Any time" name="remember" isTool>
          <p className="text-ink">{workspaceToolMeta("remember").title}</p>
          <p className="mt-2">
            Keeps one rule, preference, permission or lesson in a sentence, for every project or for one.{" "}
            <Tool>start</Tool> returns it whenever it applies. Free.
          </p>
          <Inputs tool="remember" schema={RememberInput} />
        </Row>
      </div>

      <h3 className="mt-10 font-body text-sm font-medium text-ink">The prompt that starts it</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Connect a client below, then paste this into it once. It makes the agent report what it has installed and
        keeps it on the loop for the tasks that follow.
      </p>
      <AgentFirstPrompt className="mt-3" />

      <h3 className="mt-10 font-body text-sm font-medium text-ink">What start returns</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Real output of the <Tool>start</Tool> call for the request &ldquo;{SAMPLE_REQUEST}&rdquo;, on a sample account
        with a synced setup and {SAMPLE_RESPONSE.record.runs} finished runs. The live response also carries{" "}
        <Tool>run</Tool>, the value <Tool>finish</Tool> takes, and <Tool>run_id</Tool>. Both are random, so the sample
        leaves them out.
      </p>
      <div className="mt-3">
        <CodeBlock title="start response" code={JSON.stringify(SAMPLE_RESPONSE, null, 2)} />
      </div>
    </section>
  );
}
