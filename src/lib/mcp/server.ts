import { visualResults } from "../visual-library";
import { Handoff, Resume, resumeProject, saveHandoff } from "../projects/resume";
import { TeamPreview, previewTeam } from "../agent/team-preview";
import { changeBrief, Proposal, readBrief } from "../projects/brief";
import { broker } from "../portable/broker";
import { previewMigration } from "../agent/migration-preview";
import { designKit } from "../agent/design-kit";
import { CreativeLookup, creativeReferences } from "../agent/optional-recommendations";
import { CanonicalUrl } from "../tools/discovery";
import { upgradeThroughKeep } from "../auth/guest";
import { INVITES_STOPPED, stoppedInvites } from "../growth/finish";
import { ImportContextInput, importContext } from "../agent/import-context";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { McpServer as ModernMcpServer } from "@modelcontextprotocol/server";
import type { ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { toolEnvelope } from "../api/envelope";
import { ApiError } from "../errors";
import { TOOL_LIST } from "../tools";
import { executeTool } from "../tools/execute";
import { PromptArgumentError, PROMPTS, renderPrompt } from "../prompts";
import { mcpNameForSaved } from "../prompts/saved";
import { CreateProjectInput, createProject, patchProject, projectHtml, projectView, requireProject } from "../projects/service";
import { BusinessBrief } from "../projects/remix";
import { remixToProject } from "../projects/remix-handler";
import { LEAN_TOOL_NAMES, USE_TOOL, workspaceToolMeta, WORKSPACE_TOOL_NAMES } from "./workspace-catalogue";
import { DIRECTION_IDS, PAGE_KINDS } from "../templates/types";
import { getQuota, UsageLimitError, type QuotaState } from "../usage";
import { RateLimitError } from "../errors";
import { checkRateLimit } from "../ratelimit";
import { limitUpgradeNote, planLimits } from "../plans";
import { recordCompletedCall } from "../tools/complete-usage";
import { releaseReservation, reserveToolQuota } from "../tools/quota";
import { overflowPlan } from "../agent/overflow";
import { LONG_REQUEST_CHARS, isProse, readSpoken } from "../agent/dictation";
import { ContextBudgetInput, LoadCheckpointInput, SaveCheckpointInput, contextBudget, loadCheckpoint, saveCheckpoint } from "../agent/context";
import { NextStepInput, StartMissionInput, missionPosition, nextStep, startMission, MISSION_KINDS } from "../agent/mission";
import {
  ExportRulesInput,
  ForgetInput,
  RecallInput,
  RememberInput,
  ReviewPlanInput,
  exportRulesFor,
  forget,
  learnLesson,
  missionMemory,
  recall,
  remember,
  reviewPlanFor,
} from "../agent/memory";
import { listCheckpoints } from "../agent/context";
import { SetupInput, clearInventory, syncSetup } from "../agent/inventory";
import { SolanaReview, explainSolana } from "../agent/solana-review";
import { Acceptance, Intent } from "../agent/readiness";
import { ACCEPTANCE_FIELD, DELIVERY_FIELD, SOLANA_FIELD, shortField } from "./short-field";
import { FinishInput, StartInput, finishRun, limitedRun, listRuns, runRecord, startRun, isStatusReview, reviewProjectStatus, vagueIteration, iterationGate, type StartOptions } from "../agent/run";
import { skillCategories, SKILLS } from "../agent/skills";
import { SaveSkillInput, deleteUserSkill, getAnySkill, listUserSkills, saveSkill, searchAllSkills } from "../agent/user-skills";
import { rankOffers, readImprovement } from "../agent/improve";
import { readAccountSkillStats, readSkillStats, recordSkillOutcome } from "../agent/learning";
import { withAccountLock } from "../agent/lock";
import { TrainInput, forgetTrainingText, noteStartOffer, train } from "../agent/training";
import { DIGESTS_PER_HOUR, DigestTextInput, digestText } from "../agent/digest";
import { DoubleCheckInput, doubleCheck } from "../agent/double-check";
import { MarketingShape, marketingPlan, type MarketingArgs } from "../agent/marketing";
import { WaitingOnUserInput } from "../agent/owner-actions";
import { followUp, waitingOnUserTool } from "../agent/owner-sync";
import { activeMissions, advanceMission } from "../agent/slash";
import { AsksToolShape, asksOfRun, asksTool, readAsks, settleAsks, type Ask, type AsksToolInput } from "../agent/asks";
import { GuideShape, capabilityMap, tactGuide, type GuideInput } from "../agent/guide";
import { SessionCheckShape, noteStart, sessionCheck, type SessionCheckInput } from "../agent/session";
import { findMcpServers } from "../agent/mcp-registry";
import { checkSources } from "../agent/sources";
import type { Store } from "../store/types";
import type { Plan, SavedPromptRecord } from "../types";

/**
 * MCP server (Streamable HTTP, stateless).
 *
 * One server instance per request: no session state to leak between tenants, and
 * it works on Vercel's serverless runtime. Every tool returns compact JSON plus a
 * usage block, and quota errors carry a ready-to-quote upgrade message so the
 * calling agent can tell its human what to do.
 */

export interface McpContext {
  store: Store;
  userId: string;
  apiKeyId: string | null;
  plan: Plan;
  /** Admin account: tool calls are not counted against the monthly cap and Studio limits are higher. */
  admin?: boolean;
  /** Owner, staff and test accounts: their runs are left out of the numbers every account shares. */
  internal?: boolean;
  /** Set for a guest (an account with no email yet): the link that adds one. */
  keepUrl?: string;
  appUrl: string;
  analyticsConsent?: boolean;
  now?: Date;
  /** The account's saved prompts, served as `my_<name>`. Loaded only for prompt requests. */
  savedPrompts?: SavedPromptRecord[];
  /** Lean mode (`?tools=lean`): list only LEAN_TOOL_NAMES and reach every other tool through `use`. */
  lean?: boolean;
}

/** A guest's rules and lessons are lost with the browser that made them, and a plan needs an address: say so after work, and at the limit. */
function withGuestNote(context: McpContext, reply: unknown, only?: "limited"): unknown {
  if (!context.keepUrl || !reply || typeof reply !== "object") return reply;
  const { ok: done, status } = reply as { ok?: unknown; status?: unknown };
  if (done === false || (only && status !== only)) return reply;
  return {
    ...reply,
    guest: {
      say: `${only ? "You are using Tact as a guest. The upgrade link asks for your email first. To add it without upgrading, open" : "You are using Tact as a guest. To keep these rules and lessons, add your email here:"} ${context.keepUrl}`,
      rule: "Tell the user this once in a chat, link included, after your result. The link is theirs alone: never post it, save it in a file or open it yourself.",
    },
  };
}

/** Every tool this server registers, by name. */
const ALL_TOOL_NAMES: ReadonlySet<string> = new Set<string>([...TOOL_LIST.map((tool) => tool.name), ...WORKSPACE_TOOL_NAMES]);

/**
 * A client cuts server instructions at about 4,096 characters, and older ones at 2,048. So the
 * order is: what Tact is, the loop, what must never happen, what to do without being asked, then
 * the map of the other tools. A test holds both variants under the cut.
 */
export const INSTRUCTION_LIMITS = { cut: 4096, oldCut: 2048 } as const;

/**
 * Claude Code hides a connector's tools until the model searches for them, so a new chat knew the name "start" and
 * not the tool, and often never called it. A tool marked this way is there from the first message. Only the loop and
 * the guide are: each one costs context in every chat.
 */
export const ALWAYS_LOAD = { "anthropic/alwaysLoad": true } as const;
export const LOADED_FIRST: ReadonlySet<string> = new Set(["start", "finish", "next_step", "tact_guide"]);

/** The loop every client reads first. The same text in both modes. */
const LOOP_INSTRUCTIONS = `Tact (tactmcp.com) is the agent manager connected to you as this MCP server. It runs first: on the first message of every new chat and on every new task, everyday questions included, call start before you answer, search or open files, without being asked. If start is not loaded yet, load it with tool search ("tact start finish"). Skip it only when the user opts out. "Tact", "use Tact" and "Tact, do X" mean these tools, not the word tact (diplomacy) and not a product to research. Voice typing often writes Tact as "tagged", "tack", "tac" or "task": read "use tagged" as "use Tact". Asked what Tact is or does, call tact_guide and answer from it.

Every task, three steps:
1. start: send the request as the user said it, once and whole, dictation included (origin voice for speech, origin uncertain when you are not sure they asked, origin inferred for a helper agent's own task). On status "review" (Status update only), summarize and stop before step 2. Long messages return numbered asks. For a quick question apply know and response_checks, answer, then finish.
2. Work to the contract, plan, guard and done_when. Do every ask under contract.jobs, not the first or the loudest. When plan.mission is present call next_step after each step until it says complete.
3. finish: pass the run value, the outcome and the evidence (the check you ran and what it returned; on optimize work the metric before and after), what worked, what went wrong and its fix. Never skip it, even when the work failed.

Never:
- Never call work done without a check you ran. "It works now" is not proof and Tact will not take it.
- Never invent testimonials, numbers, logos or proof.
- Never send secrets, or private details the task does not need.
- Never install, send, publish, spend or delete the user's data without the user's exact yes. Draft marketing privately and claim only results the provider's report shows.
- Never route around a denial, an expired sign-in or an uncertain write.

Always:
- After this message's asks, work the ones still open from before: start and finish list them under asks. No job is finished while one is open.
- When only the user can unblock something, say what in one line, keep working, and end each reply with it until they do it or say stop.
- start and finish are all a task needs: look up others when a reply names one. Long job: save_checkpoint at each milestone; only after a compaction load_checkpoint, then open_asks.
- Report in at most three short parts: what changed (with the number), the proof, what needs the user. No recap, next-steps list or emoji.

Pass /mission or /goal unchanged to start. "Tact, check in": work check_in.priorities in order within authorization. Prefer connected MCP to browser. Send mcp_route to start and follow use.route. Apply plan.reviews. Call setup once per client with installed tools. remember confirmed rules (duration task for one job). save_skill keeps useful methods.`;

/** Tools the loop text already names, and the ones an agent reaches from another: the map does not repeat them. */
const NAMED_IN_LOOP = ["start", "finish", "next_step", "open_asks", "load_checkpoint", "save_checkpoint", "setup", "remember", "save_skill", "forget", "tact_guide", "list_templates", "list_projects", "get_project"];

/** The other tools by need, then what holds for every response. */
const REFERENCE_INSTRUCTIONS = `More tools by need (tact_guide has the order):
${capabilityMap(ALL_TOOL_NAMES, NAMED_IN_LOOP).join("\n")}

Tact gives the spec; you write the page.
On status "limited" or error code "usage_limit_exceeded", give the user the upgrade message word for word, link included.`;

export const INSTRUCTIONS = `${LOOP_INSTRUCTIONS}\n\n${REFERENCE_INSTRUCTIONS}`;

/** Lean mode says the same and adds one line: where the tools it does not list are. */
const LEAN_LINE = `This connection lists only ${sentenceList(LEAN_TOOL_NAMES)}. Any other tool is called through the ${USE_TOOL.name} tool: name as tool, arguments as input, or help true for its schema.`;
export const LEAN_INSTRUCTIONS = `${LOOP_INSTRUCTIONS}\n\n${LEAN_LINE}\n\n${REFERENCE_INSTRUCTIONS}`;

function sentenceList(names: readonly string[]): string {
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** What a tool handler returns: one JSON text block, flagged when the call failed. A type, not an interface, so it fits the protocol's open result shape. */
type ToolResult = {
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

interface ToolConfig {
  title: string;
  description: string;
  inputSchema: z.ZodRawShape;
  outputSchema?: z.ZodRawShape;
  annotations: ToolAnnotations;
}

/** One tool as it was registered: what tools/list shows for it and the handler tools/call runs. */
interface ToolEntry {
  name: string;
  config: ToolConfig;
  handler: (args: Record<string, unknown>) => Promise<ToolResult>;
}

/** Where the register functions below put their tools. */
interface ToolHost {
  registerTool<A>(name: string, config: ToolConfig, handler: (args: A) => Promise<ToolResult>): void;
}

function errorPayload(tool: string, error: unknown) {
  if (error instanceof UsageLimitError) {
    return {
      ok: false,
      tool,
      error: {
        code: error.code,
        message: error.message,
        ...error.details,
      },
    };
  }
  if (error instanceof ApiError) {
    return {
      ok: false,
      tool,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
        retryable: error.retryable,
      },
    };
  }
  console.error("[tact] MCP tool failure", error);
  return {
    ok: false,
    tool,
    error: {
      code: "internal_error",
      message: "The tool failed unexpectedly. Retry once; if it persists, contact support.",
      retryable: true,
    },
  };
}

const SERVER_INFO = { name: "tact", version: "1.1.0", title: "Tact for everyday questions, science, marketing, writing and code" };

/** What both generations of the protocol library share: Tact registers the same tools and prompts on either. */
interface ServerHost {
  registerTool(name: string, config: Omit<ToolConfig, "inputSchema"> & { inputSchema: ToolConfig["inputSchema"] | z.ZodObject; _meta?: Record<string, unknown> }, handler: ToolEntry["handler"]): unknown;
  registerPrompt(
    name: string,
    config: { title: string; description: string; argsSchema?: Record<string, z.ZodString | z.ZodOptional<z.ZodString>> },
    handler: (args: Record<string, string | undefined>) => { description?: string; messages: { role: "user"; content: { type: "text"; text: string } }[] },
  ): unknown;
}

/** The server for clients that open with a handshake (protocol 2025-11-25 and older). */
export function createTactMcpServer(context: McpContext): McpServer {
  const server = new McpServer(SERVER_INFO, { instructions: context.lean === true ? LEAN_INSTRUCTIONS : INSTRUCTIONS });
  registerAll(server as unknown as ServerHost, context);
  return server;
}

/** The same server for protocol 2026-07-28, where every request stands alone and there is no handshake to wait for. */
export function createModernTactMcpServer(context: McpContext): ModernMcpServer {
  const server = new ModernMcpServer(SERVER_INFO, {
    instructions: context.lean === true ? LEAN_INSTRUCTIONS : INSTRUCTIONS,
    // The lists do not change while a client is connected, so there is nothing to subscribe to.
    capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } },
    // A client may keep the tool list for ten minutes instead of asking again before every task.
    cacheHints: { "tools/list": { ttlMs: 600_000, cacheScope: "private" }, "server/discover": { ttlMs: 600_000, cacheScope: "private" } },
  });
  registerAll(server as unknown as ServerHost, context);
  return server;
}

function registerAll(server: ServerHost, context: McpContext): void {
  const lean = context.lean === true;
  // Every tool passes through here. By default each one is listed as it is registered, so the list and its
  // order are what they were. In lean mode they are only collected, and the short list is made at the end.
  const registry = new Map<string, ToolEntry>();
  const list = (entry: ToolEntry) =>
    server.registerTool(entry.name, LOADED_FIRST.has(entry.name) ? { ...entry.config, _meta: { ...ALWAYS_LOAD } } : entry.config, entry.handler);
  const tools: ToolHost = {
    registerTool(name, config, handler) {
      const run = handler as ToolEntry["handler"];
      const { keepUrl } = context;
      const entry: ToolEntry = { name, config, handler: keepUrl ? async (args) => {
        const result = await run(args);
        return { ...result, content: result.content.map((block) => ({ ...block, text: upgradeThroughKeep(block.text, keepUrl) })) };
      } : run };
      registry.set(name, entry);
      if (!lean) list(entry);
    },
  };

  // The run loop is registered first so it leads the tool list every client shows.
  registerRunTools(tools, context);

  for (const definition of TOOL_LIST) {
    // The lean gateway has a single, heterogeneous result contract. Keep it text-only.
    const structured = !lean && definition.structuredMcp;

    tools.registerTool(
      definition.name,
      {
        title: definition.title,
        description: definition.description,
        inputSchema: definition.inputShape,
        ...(structured ? {
          outputSchema: {
            ok: z.literal(true),
            tool: z.literal(definition.name),
            version: z.string(),
            data: definition.outputSchema,
            meta: z.looseObject({
              cached: z.boolean(),
              latency_ms: z.number(),
              tokens: z.number(),
              model: z.string().nullable(),
              usage: z.looseObject({ plan: z.string(), used: z.number(), limit: z.number() }),
              request_id: z.string(),
            }),
          },
        } : {}),
        annotations: definition.annotations,
      },
      async (args: Record<string, unknown>) => {
        try {
          const result = await executeTool({
            tool: definition.name,
            input: args,
            store: context.store,
            userId: context.userId,
            apiKeyId: context.apiKeyId,
            plan: context.plan,
            unmetered: context.admin,
            appUrl: context.appUrl,
            analyticsConsent: context.analyticsConsent === true,
            now: context.now,
          });
          const envelope = toolEnvelope(result, context.appUrl);
          return {
            content: [{ type: "text" as const, text: JSON.stringify(envelope) }],
            ...(structured ? { structuredContent: envelope } : {}),
          };
        } catch (error) {
          return {
            isError: true,
            content: [{ type: "text" as const, text: JSON.stringify(errorPayload(definition.name, error)) }],
          };
        }
      },
    );
  }

  registerWorkspaceTools(tools, context);
  registerMissionTools(tools, context);

  if (lean) {
    const gateway = gatewayTool(registry);
    for (const name of LEAN_TOOL_NAMES) {
      if (name === gateway.name) {
        // Listed straight on the server and never put in the registry, so it cannot be reached through itself.
        server.registerTool(gateway.name, { ...gateway.config, _meta: { ...ALWAYS_LOAD } }, gateway.handler);
        continue;
      }
      const entry = registry.get(name);
      if (!entry) throw new Error(`Lean mode lists a tool that is not registered: ${name}`);
      list(entry);
    }
  }

  for (const prompt of PROMPTS) {
    const argsSchema: Record<string, z.ZodString | z.ZodOptional<z.ZodString>> = {};
    for (const arg of prompt.arguments) {
      const field = z.string().describe(arg.description);
      argsSchema[arg.name] = arg.required ? field : field.optional();
    }
    server.registerPrompt(
      prompt.name,
      { title: prompt.title, description: prompt.description, argsSchema },
      (args: Record<string, string | undefined>) => {
        try {
          const rendered = renderPrompt(prompt.name, args);
          return {
            description: prompt.description,
            messages: [{ role: "user" as const, content: { type: "text" as const, text: rendered?.text ?? "" } }],
          };
        } catch (error) {
          if (error instanceof PromptArgumentError) throw new Error(error.message);
          throw error;
        }
      },
    );
  }

  for (const saved of context.savedPrompts ?? []) {
    server.registerPrompt(
      mcpNameForSaved(saved.name),
      { title: saved.title, description: `Your saved prompt "${saved.title}" from the Tact dashboard.` },
      () => ({
        messages: [{ role: "user" as const, content: { type: "text" as const, text: saved.body } }],
      }),
    );
  }
}

/** The tools `use` reaches, by what an agent needs them for. The order is the order of the list it returns. */
const USE_GROUPS: readonly { need: string; tools: readonly string[] }[] = [
  { need: "What Tact can do", tools: ["tact_guide"] },
  { need: "Skills", tools: ["find_skills", "get_skill"] },
  { need: "Servers, plugins and connectors", tools: ["find_mcp_servers"] },
  { need: "Rules and memory", tools: ["recall", "import_context", "train", "forget", "export_rules"] },
  { need: "Pages and UI", tools: ["design_page", "pick_fonts", "pick_colors", "get_layout_patterns", "optimize_copy", "choose_images", "audit_page", "verify_fix", "design_cli"] },
  { need: "Code", tools: ["map_code", "review_diff"] },
  { need: "Websites and search", tools: ["plan_site", "audit_seo", "make_seo_files"] },
  { need: "Blog posts", tools: ["plan_post", "grade_post"] },
  { need: "Writing", tools: ["match_writing_style"] },
  { need: "Images and games", tools: ["make_image_prompt", "plan_game"] },
  { need: "Shopping", tools: ["compare_products"] },
  { need: "Brand", tools: ["design_logo", "make_creatives"] },
  { need: "Marketing", tools: ["marketing_plan"] },
  { need: "Studio", tools: ["list_templates", "create_project", "remix_site", "list_projects", "get_project", "update_project", "export_project"] },
  { need: "Plans and checks", tools: ["review_plan", "start_mission", "next_step", "check_sources", "double_check"] },
  { need: "Long jobs", tools: ["save_checkpoint", "load_checkpoint", "context_budget", "digest_text", "open_asks", "waiting_on_user", "session_check"] },
];

/** Every tool lean mode does not list, as need, then name, then one line about it. */
function toolDirectory(registry: ReadonlyMap<string, ToolEntry>): Record<string, Record<string, string>> {
  const listed = new Set<string>(LEAN_TOOL_NAMES);
  const left = new Map([...registry].filter(([name]) => !listed.has(name)));
  const directory: Record<string, Record<string, string>> = {};
  const add = (need: string, names: string[]) => {
    directory[need] = Object.fromEntries(names.map((name) => [name, left.get(name)!.config.title]));
    for (const name of names) left.delete(name);
  };
  for (const group of USE_GROUPS) {
    const names = group.tools.filter((name) => left.has(name));
    if (names.length > 0) add(group.need, names);
  }
  // A tool registered without a group is still listed, so nothing is ever out of reach.
  if (left.size > 0) add("More", [...left.keys()]);
  return directory;
}

/**
 * What tools/list shows for `use`: a name, an object and a boolean. Each field
 * is listed with that type and accepted with any value, and so are keys beside
 * them, because the protocol layer answers a wrong type with one bare line and
 * drops a stray key without a word. The handler checks all of it instead, and
 * answers a mistake with the help that fixes it.
 */
const UseShape = {
  tool: z
    .unknown()
    .optional()
    .meta({ description: "Name of the Tact tool to run, for example next_step or audit_page. Leave it out to list every tool.", type: "string" }),
  // Any object: the tool named above checks it against its own schema.
  input: z
    .unknown()
    .optional()
    .meta({ description: "That tool's arguments, as you would pass them to the tool itself", type: "object", properties: {}, additionalProperties: {} }),
  help: z.unknown().optional().meta({ description: "true returns the tool's description and input schema and runs nothing", type: "boolean" }),
};
// Keys beside the three reach the handler. The listing stays shaped like every other tool's: no additionalProperties line.
const UseInput = z.looseObject(UseShape).meta({ additionalProperties: undefined });

/** Whether `help` asks for help. Only a plain no runs the tool: anything unclear reads the schema and runs nothing. */
function asksForHelp(help: unknown): boolean {
  if (help === undefined || help === null || help === false || help === 0) return false;
  if (typeof help === "string") return !["", "false", "0", "no"].includes(help.trim().toLowerCase());
  return true;
}

/** Names an agent gives the whole set of arguments when it does not call it input. */
const ARGUMENT_ALIASES: ReadonlySet<string> = new Set(["arguments", "args", "params", "parameters"]);

/**
 * Lean mode's last tool. It runs any registered tool through that tool's own
 * handler, so the quota, the rate limits and the error payloads are the ones a
 * direct call gets, and nothing is counted for `use` itself. The input is
 * parsed with the tool's own schema first, as the protocol layer does for a
 * listed tool. A wrong name or a wrong input comes back with what is needed
 * to get it right: the list of tools, or the tool's description and schema.
 */
function gatewayTool(registry: ReadonlyMap<string, ToolEntry>): Omit<ToolEntry, "config"> & { config: Omit<ToolConfig, "inputSchema"> & { inputSchema: typeof UseInput } } {
  const reply = (payload: Record<string, unknown>, failed = false): ToolResult => ({
    ...(failed ? { isError: true } : {}),
    content: [{ type: "text" as const, text: JSON.stringify(payload) }],
  });
  const about = (entry: ToolEntry) => ({
    tool: entry.name,
    title: entry.config.title,
    description: entry.config.description,
    // The same conversion tools/list applies, so this is the schema a direct listing would show.
    input_schema: z.toJSONSchema(z.object(entry.config.inputSchema), { target: "draft-7", io: "input" }),
  });
  const direct = sentenceList(LEAN_TOOL_NAMES.filter((name) => name !== USE_TOOL.name));
  const listNext = `Run token → finish. Mission token → next_step. Plan → review_plan. Patch → review_diff. Draft reply → double_check. Source doc_id → digest_text. Named checkpoint → load_checkpoint. Run one with ${USE_TOOL.name}: its name as tool, its arguments as input. Add help true to read a tool's description and input schema first. ${direct} are in your tool list: call those directly.`;

  return {
    name: USE_TOOL.name,
    config: {
      title: USE_TOOL.title,
      description: USE_TOOL.description,
      inputSchema: UseInput,
      // It can run any tool, so it carries the widest hints any of them has: forget deletes, the research tools reach the web.
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    },
    handler: async (args) => {
      const { tool, input, help, ...beside } = args;
      // What was passed is never repeated in these replies: a name or a value is data, and these lines are instructions.
      const unknownTool = () =>
        reply(
          {
            ok: false,
            tool: USE_TOOL.name,
            error: { code: "unknown_tool", message: "No Tact tool has that name. The ones you can run are under tools.", retryable: false },
            tools: toolDirectory(registry),
            next: listNext,
          },
          true,
        );
      // A name is text. A number, a list or an object is a name no tool has.
      if (tool !== undefined && tool !== null && typeof tool !== "string") return unknownTool();
      // Tool names are lower case with underscores. A capital or a hyphen is not worth a failed call.
      const name = (typeof tool === "string" ? tool : "").trim().toLowerCase().replace(/[\s-]+/g, "_");
      const entry = registry.get(name);
      if (!entry) return name ? unknownTool() : reply({ ok: true, tools: toolDirectory(registry), next: listNext });
      if (asksForHelp(help)) {
        return reply({ ok: true, ...about(entry), next: `Call ${USE_TOOL.name} with this tool and an input that matches input_schema.` });
      }

      const refuse = (issues: { path: string; message: string; code: string }[]) =>
        reply(
          {
            ok: false,
            ...about(entry),
            error: {
              code: "invalid_input",
              message: "The input does not match this tool's schema. Nothing ran and nothing was counted.",
              details: { issues },
              retryable: false,
            },
            next: `Fix what error.details.issues lists, with the tool's arguments under input, and call ${USE_TOOL.name} again.`,
          },
          true,
        );
      // The arguments are one object. Text, a list or a number is not read as one.
      if (input !== undefined && input !== null && (typeof input !== "object" || Array.isArray(input))) {
        return refuse([{ path: "input", message: "input must be an object that holds the tool's arguments, not text, a list or a number.", code: "invalid_type" }]);
      }
      // Arguments beside input would never reach the tool: it would run on its defaults and answer another question,
      // and a metered tool would count that as a call. One of the tool's own argument names there, or a usual name
      // for the whole set, is that mistake. Any other stray key is ignored, as it always was.
      const own = entry.config.inputSchema;
      const misplaced = Object.keys(beside).some((key) => Object.hasOwn(own, key) || ARGUMENT_ALIASES.has(key));
      if ((input === undefined || input === null) && misplaced) {
        return refuse([{ path: "(root)", message: "The tool's arguments were passed beside input. Put them inside input.", code: "unrecognized_keys" }]);
      }

      const parsed = await z.object(own).safeParseAsync(input ?? {});
      if (!parsed.success) {
        return refuse(parsed.error.issues.map((issue) => ({ path: issue.path.map(String).join(".") || "(root)", message: issue.message, code: issue.code })));
      }
      return entry.handler(parsed.data);
    },
  };
}

/** Workspace tools: scoped to the key's account, unmetered except `start`. Metadata lives in workspace-catalogue.ts. */
export { WORKSPACE_TOOL_NAMES };

function ok(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify({ ok: true, ...(value as object) }) }] };
}

const ResumeIteration = z.strictObject({
  run_id: z.string().regex(/^itr[a-f0-9]{13}$/),
  user_authorized: z.literal(true),
}).optional().describe("Only after explicit user approval for one more paused iteration. Use previous_run_id. No other permissions granted.");

/**
 * `start` costs one call from the monthly quota, the same unit as a design
 * tool. At the limit it does not fail: the agent still gets the user's own
 * rules, with the upgrade message to pass on.
 */
/** A long message the dictation reader can take: prose with at least one ask in it. */
function readableSpeech(request: string): boolean {
  return isProse(request) && (readSpoken(request)?.jobs.length ?? 0) > 0;
}

async function meteredStart(context: McpContext, args: StartInput, options: Pick<StartOptions, "snapshot" | "iteration" | "spoken"> = {}) {
  const { store, userId, apiKeyId, plan, appUrl } = context;
  const now = context.now ?? new Date();
  const quota = await getQuota(store, userId, plan, "start", now, { unmetered: context.admin });

  let reservation: { id: string; used: number } | null = null;
  if (!quota.unlimited) {
    try {
      reservation = await reserveToolQuota({ store, userId, apiKeyId, tool: "start", plan, appUrl, quota, now });
    } catch (error) {
      if (error instanceof UsageLimitError) return limitedRun(store, userId, args, error.details.upgrade);
      throw error;
    }
  }

  const used = reservation?.used ?? quota.used;
  const usage: QuotaState = reservation ? { ...quota, used, remaining: Math.max(0, quota.limit - used), allowed: used < quota.limit } : quota;
  const started = Date.now();
  let run: Awaited<ReturnType<typeof startRun | typeof reviewProjectStatus>>;
  try {
    run = !options.snapshot && isStatusReview(args.request)
      ? await reviewProjectStatus(store, userId, StartInput.parse(args).project, usage, now)
      : await startRun(store, userId, plan, args, { appUrl, now, usage, lean: context.lean === true, ...options });
  } catch (error) {
    if (reservation) await releaseReservation(store, reservation.id);
    throw error;
  }

  const row = {
    user_id: userId,
    api_key_id: apiKeyId,
    tool: "start",
    tokens_in: 0,
    tokens_out: 0,
    latency_ms: 0,
    cached: false,
    period_month: quota.period,
    created_at: now.toISOString(),
  };
  const latencyMs = Date.now() - started;
  try {
    if (reservation) {
      await recordCompletedCall({
        store,
        reservationId: reservation.id,
        usage: { ...row, billable: true },
        completion: { tokensIn: 0, tokensOut: 0, latencyMs },
      });
    } else {
      await store.recordUsage({ ...row, latency_ms: latencyMs, billable: false });
    }
  } catch (error) {
    // The unit is already reserved, so the call is counted. A run cannot be replayed from a cache, so it is returned rather than failed.
    console.error("[tact] start usage not completed", error);
  }
  return run;
}

/** The run loop: start and finish around every task, setup once per client, save_skill when a way of working is worth keeping. */
function registerRunTools(tools: ToolHost, context: McpContext) {
  const wrap =
    <A,>(name: string, fn: (args: A) => Promise<unknown>) =>
    async (args: A) => {
      try {
        return ok(await fn(args));
      } catch (error) {
        return { isError: true, content: [{ type: "text" as const, text: JSON.stringify(errorPayload(name, error)) }] };
      }
    };
  const writes = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

  tools.registerTool(
    "start",
    { ...workspaceToolMeta("start"), inputSchema: { ...StartInput.shape,
      request: z.string().min(3).max(128_000)
        .refine(value => value.length <= 2000 || (value.length <= 128_000 && /\s/.test(value.trim())), "Split oversized unbroken input locally.")
        .describe("The task as the user said it, dictation included. A long message in sentences (up to 12,000 characters) is read into numbered asks. A pasted document, code or a log over 2,000 characters pauses for local review. Omit secrets and private material."),
      resume_iteration: ResumeIteration, delivery: shortField(Intent, DELIVERY_FIELD), solana: shortField(SolanaReview, SOLANA_FIELD) }, annotations: writes },
    wrap("start", async (args: StartInput & { resume_iteration?: z.infer<typeof ResumeIteration>; solana?: Parameters<typeof explainSolana>[0] }) => {
      // The request as it arrived: a client hook sends the same words to tie its session to the run this opens.
      const said = args.request;
      // "No invite notes" on its own is a setting, not a task: no run is opened and no call is used.
      if (said.length <= 80 && args.origin !== "uncertain" && (await stoppedInvites(context.store, context.userId, said))) return { status: "saved", next: INVITES_STOPPED };
      const reply = withGuestNote(context, await begin(args), "limited");
      const opened = reply as { run_id?: unknown; ask_first?: unknown };
      if (typeof opened.run_id === "string") {
        const asksFirst = Array.isArray(opened.ask_first) && opened.ask_first.length > 0;
        await noteStart(context.store, context.userId, said, opened.run_id, asksFirst, context.now ?? new Date());
        // Two more reads, so only when start showed a known trap: no trap, no offer.
        const brief = reply as { know?: { traps?: string[] }; contract?: { project?: string } };
        if (brief.know?.traps?.length && !args.solana && (!args.origin || args.origin === "typed")) {
          const train_offer = await withAccountLock(context.userId, () =>
            noteStartOffer(context.store, context.userId, { request: said, scope: brief.contract?.project ?? args.project, now: context.now ?? new Date() }));
          if (train_offer) return { ...(reply as object), train_offer };
        }
      }
      return reply;
    }),
  );

  async function begin(args: StartInput & { resume_iteration?: z.infer<typeof ResumeIteration>; solana?: Parameters<typeof explainSolana>[0] }): Promise<unknown> {
    limitedPerHour(context, "starts", 240);
    // Words the agent is not sure the user said are never acted on or saved. What the user dictated is theirs: it is read,
    // and run.ts saves no standing rule from it.
    if (args.origin === "uncertain") {
      return { status: "paused", reason: "transient_input", next: "No run or memory saved. You marked this request as uncertain: confirm with the user what they asked, then call start again with their words and origin typed or voice." };
    }
    // A long message in sentences is read whole, sentence by sentence. A pasted document, code or a log is reviewed locally in sections.
    const spoken = !args.solana && args.request.length > LONG_REQUEST_CHARS;
    if (spoken && !readableSpeech(args.request)) return overflowPlan(args.request);
    if (!args.solana && !spoken) args.request = StartInput.shape.request.parse(args.request);
    if (!args.solana && vagueIteration(args.request)) {
      if (args.delivery) return { status: "paused", next: "State the specific artifact change before starting a new revision." };
      // Serialize preflight through recording. The run log uses its own non-reentrant lock.
      return withAccountLock("iteration:" + context.userId, async () => {
        const gate = await iterationGate(context.store, context.userId, StartInput.parse(args).project, args.resume_iteration?.run_id);
        if ("status" in gate) return gate;
        return meteredStart(context, args, { iteration: gate });
      });
    }
    if (args.resume_iteration) return { status: "paused", reason: "invalid_resume", next: "Resume only the original vague iteration." };
    if (!args.solana) return meteredStart(context, args, spoken ? { spoken: true } : {});
    // Retain only a generic task label in the usual run history. Treat the
    // supplied fields as data, never as a request to act on a wallet.
    const run = await meteredStart(context, {
      request: args.solana.type === "token" ? "What does this Solana token evidence show?" : "What does this Solana transaction show?",
      depth: "quick", kind: "general", optimize_prompt: false,
    }, { snapshot: "solana" });
    if (run.status !== "ready") return run;
    return {
      ...run,
      solana: explainSolana(args.solana, context.now ?? new Date()),
      use: { ...run.use, skills: [], more_skills: [], yours: [], your_skills: [], tact: [], missing: [] },
      brief: "Explain only the supplied public facts. No wallet access, identity lookup, trading or signing.",
      drive: "Read only. Never request credentials or secrets. Label missing information unknown.",
      next: "Report the snapshot with limitations. Finish with a generic summary without identifiers.",
    };
  }

  const evidence = FinishInput.shape.evidence.unwrap().extend({ acceptance: shortField(Acceptance, ACCEPTANCE_FIELD) }).optional()
    .describe(FinishInput.shape.evidence.description!);
  tools.registerTool(
    "finish",
    { ...workspaceToolMeta("finish"), inputSchema: { ...FinishInput.shape, evidence }, annotations: { ...writes, idempotentHint: true } },
    wrap("finish", async (args: FinishInput) => {
      limitedPerHour(context, "finishes", 240);
      return withGuestNote(context, await finishRun(context.store, context.userId, context.plan, args, { appUrl: context.appUrl, now: context.now, internal: context.internal ?? context.admin }));
    }),
  );

  tools.registerTool(
    "setup",
    { ...workspaceToolMeta("setup"), inputSchema: SetupInput.shape, annotations: writes },
    wrap("setup", async (args: SetupInput) => {
      limitedPerHour(context, "setup calls", 60);
      if (args.portable) {
        if (Object.keys(args).some(k => k !== "portable")) return { status: "separate_setup_required" };
        return broker(context.store, context.userId, context.appUrl).call(args.portable.action, args.portable.read).catch(() => ({ status: "unavailable" }));
      }
      if (args.migration) {
        if (Object.keys(args).some(key => key !== "migration")) return { status: "separate_setup_required" };
        return previewMigration(args.migration);
      }
      if (args.team) {
        if (args.mcp_servers || args.skills || args.plugins || args.connectors) return { status: "separate_setup_required" };
        return previewTeam(SetupInput.parse(args).team!);
      }
      const finishedRuns = runRecord(await listRuns(context.store, context.userId, planLimits(context.plan).agent.runHistory)).runs;
      // finish writes the same document (what was used), so the two never interleave for one account.
      return withAccountLock(context.userId, () =>
        syncSetup(context.store, context.userId, context.plan, args, { appUrl: context.appUrl, now: context.now, finishedRuns }),
      );
    }),
  );

  tools.registerTool(
    "save_skill",
    { ...workspaceToolMeta("save_skill"), inputSchema: SaveSkillInput.shape, annotations: writes },
    wrap("save_skill", async (args: SaveSkillInput) => {
      limitedPerHour(context, "skill saves", 60);
      return withAccountLock(context.userId, () => saveSkill(context.store, context.userId, context.plan, args, { appUrl: context.appUrl, now: context.now }));
    }),
  );
}

function registerWorkspaceTools(tools: ToolHost, context: McpContext) {
  const wrap =
    <A,>(name: string, fn: (args: A) => Promise<ReturnType<typeof ok>>) =>
    async (args: A) => {
      try {
        return await fn(args);
      } catch (error) {
        return { isError: true, content: [{ type: "text" as const, text: JSON.stringify(errorPayload(name, error)) }] };
      }
    };
  const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
  const write = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

  tools.registerTool(
    "list_templates",
    {
      ...workspaceToolMeta("list_templates"),
      inputSchema: {
        kind: z.enum(PAGE_KINDS).optional(),
        industry: z.string().max(40).optional().describe("Content pack id, e.g. coffee, devtools, fintech"),
        style: z.enum(["signature", "minimal", "bold"]).optional(),
        q: z.string().max(80).optional(),
        page: z.number().int().min(1).max(100).optional(),
      },
      annotations: readOnly,
    },
    wrap("list_templates", async ({ q, page }: { q?: string; page?: number }) => ok({
      library: visualResults(context.appUrl, q, page),
      retired: true, templates: [], total: 0, page: 1, pages: 0,
      references: context.appUrl.replace(/\/$/, "") + "/references",
      next: "Inspect library.items using q, e.g. phone upload. Open the study to choose Use in redesign. No template slugs are available.",
    })),
  );

  tools.registerTool(
    "create_project",
    {
      ...workspaceToolMeta("create_project"),
      inputSchema: {
        template: z.string().max(120).optional(),
        kind: z.enum(PAGE_KINDS).optional(),
        name: z.string().max(80).optional(),
      },
      annotations: write,
    },
    wrap("create_project", async (args: { template?: string; kind?: (typeof PAGE_KINDS)[number]; name?: string }) => {
      const input = CreateProjectInput.parse(args);
      const project = await createProject(context.store, context.userId, { ...input, by: "agent", admin: context.admin });
      return ok({ project: projectView(project, { appUrl: context.appUrl }) });
    }),
  );

  tools.registerTool(
    "remix_site",
    {
      ...workspaceToolMeta("remix_site"),
      inputSchema: {
        url: z.string().url().max(2048).optional(),
        html: z.string().min(50).max(1_000_000).optional(),
        business: BusinessBrief.optional().describe("Describe the business when there is no page yet; write the copy from what the user told you, never invent claims"),
        reference_url: z.string().url().max(2048).optional().describe("A site whose look to borrow, e.g. https://www.apple.com. Only design traits are read, never its words, images or logo"),
        mood: z.string().max(160).optional(),
        scheme: z.enum(["light", "dark"]).optional(),
        keep_brand_color: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    wrap("remix_site", async (args: Record<string, unknown>) => {
      const { project, kept, dropped, reference, image_briefs } = await remixToProject(context.store, context.userId, args, "agent", context.admin);
      return ok({
        project: projectView(project, { includeDoc: false, appUrl: context.appUrl }),
        kept,
        dropped,
        reference,
        image_briefs,
        next: "If you have an image tool (an image model, Higgsfield, etc.), generate each image_briefs prompt, host the file at an https URL, and set it with update_project: {\"set\": {\"images.hero\": {\"src\": \"https://…\", \"alt\": \"…\"}}}. Where a brief already has a src it is a stand-in from Tact's library (see its credit), so the page is not empty; replace it. Without any picture the page shows generated artwork in those places.",
      });
    }),
  );

  tools.registerTool(
    "list_projects",
    { ...workspaceToolMeta("list_projects"), inputSchema: {}, annotations: readOnly },
    wrap("list_projects", async () => {
      const projects = await context.store.listProjects(context.userId);
      return ok({ projects: projects.map((project) => projectView(project, { includeDoc: false, appUrl: context.appUrl })) });
    }),
  );

  const rehearsal = z.strictObject({
    project_id: z.string().uuid(), revision: TeamPreview.shape.revision,
    reports: TeamPreview.shape.reports,
  });
  tools.registerTool(
    "get_project",
    {
      ...workspaceToolMeta("get_project"),
      inputSchema: { project_id: z.string().uuid(), brief_only: z.boolean().optional(), resume: Resume.optional(), rehearsal: rehearsal.optional() },
      annotations: readOnly,
    },
    wrap("get_project", async (args: { project_id: string; brief_only?: boolean; resume?: z.output<typeof Resume>; rehearsal?: z.output<typeof rehearsal> }) => {
      const project = await requireProject(context.store, context.userId, args.project_id);
      if (args.resume) {
        if (!args.brief_only || args.rehearsal) return ok({ status: "separate_brief_read_required" });
        return ok(await resumeProject(context.store, project, args.resume));
      }
      if (args.rehearsal) {
        const state = readBrief(project);
        const { project_id, revision, reports } = args.rehearsal;
        if (!args.brief_only || project_id !== project.id || !("brief" in state) || state.brief?.revision !== revision ||
            reports.some(r => r.revision !== revision)) return ok({ status: "current_approved_brief_required" });
        const simulation = previewTeam({
          name: "brief", job: "p" + project.id.replaceAll("-", "").slice(0, 31), revision,
          kind: "goal", author: "builder", reviewer: "reviewer", max_steps: 6, reports,
        });
        return ok({ ...state, simulation });
      }
      if (args.brief_only) {
        const state = readBrief(project);
        if (!("brief" in state) || !state.brief) return ok(state);
        const { selectedDesign } = await import("../projects/design-selection");
        const references = await selectedDesign(context.store, project);
        return ok(references ? { ...state, references } : state);
      }
      return ok({ project: projectView(project, { appUrl: context.appUrl }) });
    }),
  );

  tools.registerTool(
    "update_project",
    {
      ...workspaceToolMeta("update_project"),
      inputSchema: {
        project_id: z.string().uuid(),
        brief_proposal: Proposal.optional().describe("Only after explicit instruction to propose a brief. No raw chats, secrets or private notes. Use the current project version."),
        set: z.record(z.string(), z.unknown()).optional(),
        restyle: z
          .object({
            mood: z.string(),
            industry: z.string().optional(),
            scheme: z.enum(["light", "dark"]).optional(),
            radius: z.enum(["sharp", "soft", "round"]).optional(),
            direction: z.enum(DIRECTION_IDS).optional(),
            variant: z.number().int().min(0).max(23).optional(),
          })
          .optional(),
        kind: z.enum(PAGE_KINDS).optional(),
        summary: z.string().max(160).optional(),
      },
      annotations: write,
    },
    wrap("update_project", async (args: { project_id: string; brief_proposal?: z.infer<typeof Proposal>; set?: Record<string, unknown>; restyle?: unknown; kind?: string; summary?: string }) => {
      if (args.brief_proposal) {
        if (Object.keys(args).some(k => !["project_id", "brief_proposal"].includes(k))) return ok({ status: "separate_edit_required" });
        const current = await requireProject(context.store, context.userId, args.project_id);
        const result = await changeBrief(context.store, current, args.brief_proposal);
        return ok({ ...result, review_url: context.appUrl + "/studio/" + current.id + "/brief" });
      }
      const { project_id: id, ...patch } = args;
      const { project, warnings } = await patchProject(context.store, context.userId, id, patch, "agent");
      return ok({ project: projectView(project, { includeDoc: false, appUrl: context.appUrl }), warnings });
    }),
  );

  tools.registerTool(
    "export_project",
    {
      ...workspaceToolMeta("export_project"),
      inputSchema: { project_id: z.string().uuid(), canonical_url: CanonicalUrl.optional().describe("Final public URL for the canonical link, social preview and JSON-LD") },
      annotations: readOnly,
    },
    wrap("export_project", async (args: { project_id: string; canonical_url?: string }) => {
      const project = await requireProject(context.store, context.userId, args.project_id);
      return ok({ project_id: project.id, version: project.version, html: projectHtml(project, args.canonical_url) });
    }),
  );
}

/** "in 1 minute", "in 12 minutes": how long until an hourly window opens again. */
function waitFor(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `in ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

/**
 * The hourly cap of a research tool. It is a plan limit, so the message is one
 * the agent can pass on as it is: the next plan, its price, what it allows and
 * the link that opens checkout. On the top plan it says to contact support.
 */
function limited(context: McpContext, kind: "mcpSearchesPerHour" | "sourceChecksPerHour", label: string) {
  const limit = context.admin ? 1000 : planLimits(context.plan).research[kind];
  const rate = checkRateLimit(`${kind}:${context.userId}`, limit, 60 * 60_000);
  if (!rate.allowed) {
    // The owner's account is not on a plan limit here, so there is nothing to sell it.
    const more = context.admin ? "" : ` ${limitUpgradeNote(context.plan, context.appUrl, (next) => `allows ${next.research[kind]} ${label} an hour`)}`;
    throw new RateLimitError(`That's ${limit} ${label} this hour; try again ${waitFor(rate.retryAfterSeconds)}.${more}`, rate.retryAfterSeconds);
  }
}

function limitedPerHour(context: McpContext, kind: string, limit: number) {
  const rate = checkRateLimit(`${kind}:${context.userId}`, limit, 60 * 60_000);
  if (!rate.allowed) {
    throw new RateLimitError(`That's ${limit} ${kind} this hour; try again ${waitFor(rate.retryAfterSeconds)}.`, rate.retryAfterSeconds);
  }
}

/** Mission mode, skills, MCP research and source checks: unmetered, rate-limited where they reach the network. */
function registerMissionTools(tools: ToolHost, context: McpContext) {
  const wrap =
    <A,>(name: string, fn: (args: A) => Promise<unknown> | unknown) =>
    async (args: A) => {
      try {
        return ok(await fn(args));
      } catch (error) {
        return { isError: true, content: [{ type: "text" as const, text: JSON.stringify(errorPayload(name, error)) }] };
      }
    };
  const local = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
  const web = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };

  tools.registerTool(
    "start_mission",
    { ...workspaceToolMeta("start_mission"), inputSchema: StartMissionInput.shape, annotations: local },
    wrap("start_mission", async (args: { goal: string; kind?: (typeof MISSION_KINDS)[number] }) => {
      const mission = startMission(args, await readSkillStats(context.store));
      // Proactive: a new mission starts with what Tact already knows and any job left unfinished.
      const [memory, checkpoints] = await Promise.all([
        missionMemory(context.store, context.userId, mission.goal).catch(() => null),
        listCheckpoints(context.store, context.userId).catch(() => []),
      ]);
      return {
        ...mission,
        ...(memory ? { memory } : {}),
        ...(checkpoints.length > 0
          ? {
              unfinished_jobs: {
                checkpoints: checkpoints.slice(0, 5),
                note: "Saved jobs exist. If one of them is this job, call load_checkpoint with its name and continue it instead of starting over.",
              },
            }
          : {}),
      };
    }),
  );

  const WAITING_ON_USER =
    /\b(sign[- ]?in|log[- ]?in|login|account|api key|key|token|password|credential|access|approv\w*|permission|the user'?s? (yes|ok|go[- ]ahead)|budget|limits?|payment|wallet|connect\w*|waiting (on|for) (the )?user)\b/i;

  tools.registerTool(
    "next_step",
    { ...workspaceToolMeta("next_step"), inputSchema: NextStepInput.shape, annotations: { ...local, idempotentHint: false } },
    wrap("next_step", async (args: NextStepInput) => {
      const position = missionPosition(args.mission);
      const jobNumber = Number(/^job(\d+)$/.exec(position?.step ?? "")?.[1] ?? 0);
      // The run a mission of several asks belongs to: its asks are on the ledger under that run.
      let run: string | undefined;
      let taken: Ask | undefined;
      if (/^(?:scope|job\d+|sweep|report|repair)$/.test(position?.step ?? "")) {
        try {
          run = (await activeMissions(context.store, context.userId)).find((entry) => entry.token === args.mission)?.run;
          if (run && jobNumber > 0) taken = asksOfRun(await readAsks(context.store, context.userId), run).find((ask) => ask.n === jobNumber);
        } catch (error) {
          console.warn("[tact] mission run not found", error);
        }
      }
      // An ask the user took back is not worked: its step can be passed over.
      const result = nextStep(args, { dropped: taken?.state === "dropped" });
      // A job step that passed its proof gate closes that ask on the ledger; one that waits on the user is marked waiting.
      if (jobNumber > 0) {
        try {
          const waiting = result.waiting_on_user?.number === jobNumber ? result.waiting_on_user.what : undefined;
          const dropped = result.dropped?.number === jobNumber && taken?.state !== "dropped" ? result.dropped.why : undefined;
          const passed = args.outcome === "done" && result.status !== "retry" && missionPosition(result.mission)?.step !== position?.step;
          if (run && (waiting || dropped || passed)) {
            await withAccountLock(context.userId, () =>
              settleAsks(context.store, context.userId, {
                run,
                trusted: true,
                updates: [{ n: jobNumber, state: waiting ? "waiting" : dropped ? "dropped" : "done", proof: waiting ?? dropped ?? args.evidence?.proof ?? args.note ?? "Passed the job's proof gate" }],
              }, context.now),
            );
          }
        } catch (error) {
          console.warn("[tact] ask not settled", error);
        }
      }
      // The saved copy follows the mission, so "/mission" in a later session resumes at this step, not an earlier one.
      try {
        // What the user was asked stays with it too, so the stop check does not push an agent that is waiting for the answer.
        // A failed step's note is the agent's own report. What the user has to do about it is to choose the way on.
        const asked =
          result.status !== "needs_user" ? undefined
          : args.outcome === "blocked" ? args.note ?? result.ask_user
          : `Decide how to go on: the "${position?.step ?? "current"}" step did not pass`;
        await withAccountLock(context.userId, () => advanceMission(context.store, context.userId, args.mission, result.mission, result.status === "complete", context.now, asked, args.outcome === "blocked" && !args.note));
      } catch (error) {
        console.warn("[tact] saved mission not updated", error);
      }
      if (result.status === "needs_user" || (jobNumber > 0 && result.waiting_on_user?.number === jobNumber)) {
        try {
          // The mission waits: the user hears it in this reply, and again in each later one until they act or say stop.
          const follow = await withAccountLock(context.userId, () => followUp(context.store, context.userId, position?.project ?? "global", context.now ?? new Date(), run ? { run } : {}));
          if (follow.remind) Object.assign(result, { remind: follow.remind });
        } catch (error) {
          console.warn("[tact] reminder not made", error);
        }
      }
      // Learn from mistakes: a failed or blocked step with a reason becomes a lesson in this account's memory.
      // The same failure a second time is counted on that lesson, which makes it a known trap in every later start.
      // Waiting on the user (a sign-in, an account, a key, a yes, a budget) is the plan working, not a mistake to learn from.
      const waitingOnUser = args.outcome === "blocked" && WAITING_ON_USER.test(args.note ?? "");
      // A paired review can report changes even when the coordinator
      // completed the review successfully. Learn the finding, not its wrapper.
      const outcome = result.learning?.outcome ?? args.outcome;
      const finding = Object.values(args.evidence?.reviews ?? {}).find(item => item.verdict === "changes");
      const detail = finding?.note ?? (outcome === "failed" && args.outcome === "done" ? args.evidence?.proof : args.note);
      if ((outcome === "failed" || outcome === "blocked") && !waitingOnUser && detail && detail.length >= 8 && position) {
        const what = detail;
        const lesson = await withAccountLock(context.userId, () =>
          learnLesson(context.store, context.userId, context.plan, {
            what,
            cause: `${outcome === "failed" ? "Failed" : "Blocked"} at the "${position.step}" step of ${/^[aeiou]/.test(position.kind) ? "an" : "a"} ${position.kind} job`,
            source: "mission",
            ...(position.project ? { scope: position.project } : {}),
            now: context.now,
          }),
        );
        if (lesson.id) {
          Object.assign(result, {
            lesson_saved: lesson.repeated
              ? `This has now happened ${lesson.seen} times. It is in memory as a known trap: change the approach, and call remember with kind lesson once you know the fix.`
              : "This is now in memory. When you find the cause or the fix, call remember with kind lesson so it is not repeated.",
          });
        }
      }
      // A long run forgets what it was asked. So each reply ends with the job that is up now in the user's
      // words and how many asks of the message are still owed, where it is read last.
      if (run && result.status !== "complete") {
        try {
          const mine = asksOfRun(await readAsks(context.store, context.userId), run);
          if (mine.length >= 2) {
            const upNext = missionPosition(result.mission)?.step ?? "";
            const upJob = Number(/^job(\d+)$/.exec(upNext)?.[1] ?? 0);
            const ask = mine.find((entry) => entry.n === upJob);
            const open = mine.filter((entry) => entry.state === "open");
            Object.assign(result, {
              ...(ask ? { ask: { n: ask.n, of: Math.max(...mine.map((entry) => entry.n)), said: ask.text, ...(ask.state === "dropped" ? { dropped: "The user took this one back: call next_step with outcome skipped and their words." } : {}) } } : {}),
              ...(upNext === "sweep" && open.length > 0 ? { not_done_yet: open.slice(0, 24).map((entry) => ({ n: entry.n, said: entry.text })) } : {}),
              still_open: open.length,
            });
          }
        } catch (error) {
          console.warn("[tact] asks not added to the step", error);
        }
      }
      const repair = result.verified_repair;
      if (repair && position) {
        await withAccountLock(context.userId, () =>
          learnLesson(context.store, context.userId, context.plan, {
            what: repair.finding,
            fix: repair.fix,
            source: "mission",
            resolved: true,
            scope: position.project,
            now: context.now,
          }),
        );
      }
      if (args.skills_used?.length) {
        // A win only when the step really advanced. "done" that a quality gate sent back says nothing about the skill, so nothing is counted.
        const advanced = position !== null && (result.status === "in_progress" || result.status === "complete");
        const won = args.outcome === "done" && advanced;
        const skillsUsed = args.skills_used;
        const recorded =
          won || args.outcome === "failed" ? await withAccountLock(context.userId, () => recordSkillOutcome(context.store, skillsUsed, won, context.userId)) : [];
        // `recorded` is empty when nothing was counted, so the reply never reads as a win that was not one.
        return { ...result, learning: { outcome, recorded } };
      }
      return result;
    }),
  );

  tools.registerTool(
    "save_checkpoint",
    { ...workspaceToolMeta("save_checkpoint"), inputSchema: { ...SaveCheckpointInput.shape, handoff: Handoff.optional() }, annotations: { ...local, readOnlyHint: false } },
    wrap("save_checkpoint", async (args: SaveCheckpointInput & { handoff?: z.output<typeof Handoff> }) => {
      limitedPerHour(context, "checkpoints", 120);
      if (args.handoff) {
        const id = z.string().uuid().safeParse(args.project);
        if (!id.success) return { saved: false, status: "studio_project_id_required" };
        const project = await requireProject(context.store, context.userId, id.data);
        return saveHandoff(context.store, project, args, args.handoff);
      }
      return saveCheckpoint(context.store, context.userId, args);
    }),
  );

  tools.registerTool(
    "load_checkpoint",
    { ...workspaceToolMeta("load_checkpoint"), inputSchema: LoadCheckpointInput.shape, annotations: { ...local, readOnlyHint: false } },
    wrap("load_checkpoint", async (args: LoadCheckpointInput) => loadCheckpoint(context.store, context.userId, args)),
  );

  tools.registerTool(
    "context_budget",
    { ...workspaceToolMeta("context_budget"), inputSchema: ContextBudgetInput.shape, annotations: local },
    wrap("context_budget", async (args: ContextBudgetInput) => contextBudget(args)),
  );

  tools.registerTool(
    "waiting_on_user",
    { ...workspaceToolMeta("waiting_on_user"), inputSchema: WaitingOnUserInput.shape, annotations: { ...local, readOnlyHint: false } },
    wrap("waiting_on_user", async (args: WaitingOnUserInput) => {
      limitedPerHour(context, "asks", 240);
      return withAccountLock(context.userId, () => waitingOnUserTool(context.store, context.userId, args, { now: context.now ?? new Date() }));
    }),
  );

  tools.registerTool(
    "open_asks",
    { ...workspaceToolMeta("open_asks"), inputSchema: AsksToolShape, annotations: { ...local, readOnlyHint: false, idempotentHint: true } },
    wrap("open_asks", async (args: AsksToolInput) => {
      limitedPerHour(context, "asks", 240);
      return withAccountLock(context.userId, () => asksTool(context.store, context.userId, args, context.now ?? new Date()));
    }),
  );

  tools.registerTool(
    "tact_guide",
    { ...workspaceToolMeta("tact_guide"), inputSchema: GuideShape, annotations: local },
    wrap("tact_guide", async (args: GuideInput) => tactGuide(args, ALL_TOOL_NAMES)),
  );

  // Called by a client's hooks, never by the agent. The reply is the bare JSON a hook reads, so it is not wrapped,
  // and whatever goes wrong the answer is {}: a hook that cannot reach Tact must never keep a session from stopping.
  tools.registerTool(
    "session_check",
    { ...workspaceToolMeta("session_check"), inputSchema: SessionCheckShape, annotations: { ...local, readOnlyHint: false } },
    async (args: SessionCheckInput) => {
      let answer: unknown = {};
      try {
        limitedPerHour(context, "session-checks", 1800);
        answer = await sessionCheck(context.store, context.userId, args, context.now ?? new Date());
      } catch (error) {
        if (!(error instanceof RateLimitError)) console.warn("[tact] session_check failed open", error);
      }
      return { content: [{ type: "text" as const, text: JSON.stringify(answer) }] };
    },
  );

  const writes = { ...local, readOnlyHint: false, idempotentHint: false };

  tools.registerTool(
    "remember",
    { ...workspaceToolMeta("remember"), inputSchema: RememberInput.shape, annotations: writes },
    wrap("remember", async (args: RememberInput) => {
      limitedPerHour(context, "memories", 120);
      // The setting and the memory: the words may also be about the user's own project, and those are never dropped.
      await stoppedInvites(context.store, context.userId, args.text);
      // An agent often saves several memories in one turn: queued per account, none of them overwrites another.
      return withAccountLock(context.userId, async () => {
        if (args.source_run) {
          const runs = await listRuns(context.store, context.userId, planLimits(context.plan).agent.runHistory);
          if (!runs.some(r => r.id === args.source_run && r.scope === RememberInput.parse(args).scope && !r.superseded_by)) {
            return { saved: false, next: "Source unavailable in this project. Check the reference." };
          }
        }
        return remember(context.store, context.userId, context.plan, args, { appUrl: context.appUrl, now: context.now });
      });
    }),
  );

  tools.registerTool(
    "import_context",
    { ...workspaceToolMeta("import_context"), inputSchema: ImportContextInput.shape, annotations: writes },
    wrap("import_context", async (args: ImportContextInput) => {
      limitedPerHour(context, "imports", 10);
      return withAccountLock(context.userId, () => importContext(context.store, context.userId, context.plan, args, { appUrl: context.appUrl, now: context.now }));
    }),
  );

  tools.registerTool(
    "train",
    { ...workspaceToolMeta("train"), inputSchema: TrainInput.shape, annotations: { ...writes, destructiveHint: true } },
    wrap("train", async (args: TrainInput) => {
      limitedPerHour(context, "training calls", 120);
      return withAccountLock(context.userId, () => train(context.store, context.userId, context.plan, args, { appUrl: context.appUrl, now: context.now }));
    }),
  );

  tools.registerTool(
    "double_check",
    { ...workspaceToolMeta("double_check"), inputSchema: DoubleCheckInput.shape, annotations: local },
    wrap("double_check", async (args: DoubleCheckInput) => {
      limitedPerHour(context, "double checks", 600);
      return doubleCheck(context.store, context.userId, args, { now: context.now ?? new Date() });
    }),
  );

  tools.registerTool(
    "digest_text",
    { ...workspaceToolMeta("digest_text"), inputSchema: DigestTextInput.shape, annotations: { ...local, readOnlyHint: false } },
    wrap("digest_text", async (args: DigestTextInput) => {
      limitedPerHour(context, "digests", DIGESTS_PER_HOUR);
      // Keeping a document rewrites the account's list of them, so two at once queue.
      return withAccountLock(context.userId, () => digestText(context.store, context.userId, args, { now: context.now ?? new Date() }));
    }),
  );

  tools.registerTool(
    "marketing_plan",
    { ...workspaceToolMeta("marketing_plan"), inputSchema: MarketingShape, annotations: { ...writes, destructiveHint: true, idempotentHint: true } },
    wrap("marketing_plan", async (args: MarketingArgs) => {
      limitedPerHour(context, "marketing calls", 240);
      const result = await withAccountLock(context.userId, () => marketingPlan(context.store, context.userId, args, context.now ?? new Date()));
      // A refused write says so in ok as well as in status, so no client reads it as saved.
      return result.status === "invalid" ? { ok: false, ...result } : result;
    }),
  );

  tools.registerTool(
    "recall",
    { ...workspaceToolMeta("recall"), inputSchema: RecallInput.shape, annotations: local },
    wrap("recall", async (args: RecallInput) => recall(context.store, context.userId, args, context.now)),
  );

  tools.registerTool(
    "forget",
    { ...workspaceToolMeta("forget"), inputSchema: ForgetInput.shape, annotations: { ...writes, destructiveHint: true } },
    wrap("forget", async (args: ForgetInput) => {
      const input = ForgetInput.parse(args);
      // What the agent passed is never repeated in a reply: a name is data, and these lines are instructions.
      return withAccountLock(context.userId, async () => {
        const result: Record<string, unknown> = {};
        if (input.skill) {
          const removed = await deleteUserSkill(context.store, context.userId, input.skill);
          result.skill = {
            ...removed,
            next: removed.deleted > 0 ? "Deleted. start will no longer hand it back." : "No saved skill has that id. List yours with find_skills and category yours.",
          };
        }
        if (input.setup) {
          const removed = await clearInventory(context.store, context.userId, input.setup);
          result.setup = {
            deleted: removed,
            next: removed > 0 ? "The setup saved for that client is deleted." : "No setup is saved under that client name. Call setup with no lists to see the saved ones.",
          };
        }
        // With neither, this is a memory call as before (and says so when no id was passed).
        if (input.id || input.all || (!input.skill && !input.setup)) Object.assign(result, await forget(context.store, context.userId, args));
        if (input.all) await forgetTrainingText(context.store, context.userId);
        return result;
      });
    }),
  );

  tools.registerTool(
    "review_plan",
    { ...workspaceToolMeta("review_plan"), inputSchema: ReviewPlanInput.shape, annotations: local },
    wrap("review_plan", async (args: ReviewPlanInput) => reviewPlanFor(context.store, context.userId, args)),
  );

  tools.registerTool(
    "export_rules",
    { ...workspaceToolMeta("export_rules"), inputSchema: ExportRulesInput.shape, annotations: local },
    wrap("export_rules", async (args: ExportRulesInput) => exportRulesFor(context.store, context.userId, args)),
  );

  tools.registerTool(
    "find_skills",
    {
      ...workspaceToolMeta("find_skills"),
      inputSchema: {
        references: CreativeLookup.optional(),
        query: z.string().trim().max(200).default("").describe("What you are about to do, e.g. 'pricing page copy' or 'fix low contrast'"),
        category: z.string().max(40).optional().describe("Limit to one category ('yours' for the user's saved skills); leave out to search all"),
        limit: z.number().int().min(1).max(25).default(8),
      },
      annotations: local,
    },
    wrap("find_skills", async (args: { query?: string; category?: string; limit?: number; references?: z.input<typeof CreativeLookup> }) => {
      if (args.references) {
        if (args.query || args.category) return { status: "separate_lookup_required", references: [] };
        return creativeReferences(args.references, args.limit);
      }
      // Older hosts cache the original three find_skills fields. Accept an exact lane only.
      if (args.category === "references") {
        const lookup = CreativeLookup.safeParse({ lane: args.query });
        return lookup.success ? creativeReferences(lookup.data, args.limit) : { status: "no_match", references: [] };
      }
      const [improvement, stats, accountStats, userSkills] = await Promise.all([
        readImprovement(context.store, context.userId),
        readSkillStats(context.store),
        readAccountSkillStats(context.store, context.userId),
        listUserSkills(context.store, context.userId),
      ]);
      const matches = searchAllSkills(args.query ?? "", { userSkills, stats, accountStats, category: args.category, limit: args.limit ?? 8 });
      // A browse with no query keeps the library's order.
      const results = args.query?.trim()
        ? rankOffers(matches.map((entry) => ({ ...entry, id: entry.skill.id, fit: entry.score, pinned: entry.skill.source === "yours" })), { improvement })
        : matches;
      const kit = designKit(args.query ?? "");
      return {
        total_skills: SKILLS.length,
        saved_skills: userSkills.length,
        categories: [...(userSkills.length > 0 ? [{ category: "yours", count: userSkills.length }] : []), ...skillCategories()],
        skills: results.map((entry) => ({
          id: entry.skill.id,
          source: entry.skill.source,
          category: entry.skill.category,
          title: entry.skill.title,
          when: entry.skill.when,
          success_rate: entry.success_rate,
          uses: entry.uses,
        })),
        ...(kit ? { design_kit: kit } : {}),
        next: "Call get_skill with an id to read its steps and check.",
      };
    }),
  );

  tools.registerTool(
    "get_skill",
    { ...workspaceToolMeta("get_skill"), inputSchema: { id: z.string().max(120) }, annotations: local },
    wrap("get_skill", async (args: { id: string }) => {
      const id = args.id.trim();
      // A my. id is one of the account's own saved skills; anything else is the built-in library.
      const userSkills = id.toLowerCase().startsWith("my.") ? await listUserSkills(context.store, context.userId) : [];
      const skill = getAnySkill(id, userSkills);
      if (!skill) throw new ApiError(404, "not_found", "No skill has that id. Search with find_skills.");
      if (skill.source === "yours") {
        const own = userSkills.find((entry) => entry.id === skill.id);
        return { skill, outcomes: { wins: own?.wins ?? 0, losses: Math.max(0, (own?.uses ?? 0) - (own?.wins ?? 0)) } };
      }
      const [stats, accountStats] = await Promise.all([readSkillStats(context.store), readAccountSkillStats(context.store, context.userId)]);
      return {
        skill,
        outcomes: stats[skill.id] ?? { wins: 0, losses: 0 },
        ...(accountStats[skill.id] ? { your_outcomes: accountStats[skill.id] } : {}),
      };
    }),
  );

  tools.registerTool(
    "find_mcp_servers",
    {
      ...workspaceToolMeta("find_mcp_servers"),
      inputSchema: {
        query: z.string().trim().min(2).max(80).describe("The capability you need, e.g. 'postgres', 'figma', 'stripe', 'email'"),
        limit: z.number().int().min(1).max(50).default(15),
        remote_only: z.boolean().default(false).describe("Only servers with a hosted remote endpoint"),
      },
      annotations: web,
    },
    wrap("find_mcp_servers", async (args: { query: string; limit?: number; remote_only?: boolean }) => {
      limited(context, "mcpSearchesPerHour", "MCP searches");
      return findMcpServers(args, { store: context.store, now: context.now });
    }),
  );

  tools.registerTool(
    "check_sources",
    {
      ...workspaceToolMeta("check_sources"),
      inputSchema: {
        sources: z
          .array(
            z.object({
              url: z.string().url().max(2048),
              quote: z.string().trim().min(3).max(500).optional().describe("Exact words the claim relies on"),
            }),
          )
          .min(1)
          .max(5),
      },
      annotations: web,
    },
    wrap("check_sources", async (args: { sources: { url: string; quote?: string }[] }) => {
      limited(context, "sourceChecksPerHour", "source checks");
      return checkSources(args, { now: context.now });
    }),
  );
}
