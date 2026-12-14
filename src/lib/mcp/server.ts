import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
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
import { workspaceToolMeta, WORKSPACE_TOOL_NAMES } from "./workspace-catalogue";
import { searchLibrary } from "../templates/library";
import { DIRECTION_IDS, PAGE_KINDS } from "../templates/types";
import { UsageLimitError } from "../usage";
import { RateLimitError } from "../errors";
import { checkRateLimit } from "../ratelimit";
import { planLimits } from "../plans";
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
  missionMemory,
  recall,
  recordLesson,
  remember,
  reviewPlanFor,
} from "../agent/memory";
import { listCheckpoints } from "../agent/context";
import { getSkill, searchSkills, skillCategories, SKILLS } from "../agent/skills";
import { readSkillStats, recordSkillOutcome } from "../agent/learning";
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
  appUrl: string;
  analyticsConsent?: boolean;
  now?: Date;
  /** The account's saved prompts, served as `my_<name>`. Loaded only for prompt requests. */
  savedPrompts?: SavedPromptRecord[];
}

const INSTRUCTIONS = `Tact coaches coding agents: memory of the user, plan review, missions with quality gates, checkpoints, and a design and conversion intelligence API.

Use it before writing UI:
1. design_page for a complete page spec in one call (layout, type, colour, spacing, CSS and section classes), or get_layout_patterns when you only need the section order.
2. pick_fonts and pick_colors for individual tokens, or to explore alternatives to the spec.
3. optimize_copy for the hero headline and CTA.
4. choose_images for art direction and stock search queries beyond the hero.
5. audit_page on the built page to score it and get prioritized fixes.
6. verify_fix after applying them, comparing the previous deployment or saved HTML with the current page.

To build a page together with the user, use the Studio workspace tools: list_templates to find a starting point, create_project (or remix_site for an existing URL), then update_project with small patches — the user watches each change live in Tact Studio and can edit at the same time. export_project returns the finished HTML.

Mission mode: for any multi-step job, call start_mission with the goal. Do the step it returns, run its check, then call next_step with the mission token, the outcome and the skills you used. Each reply is your next instruction: keep going without waiting for the user until status is complete, retry once when told to, and ask the user only when status is needs_user. Steps marked with a quality gate complete only with evidence: pass evidence.grade from audit_page (B or better) or evidence.verdict from verify_fix; below the bar, fix the top priorities and audit again. find_skills and get_skill give you 200+ playbooks; find_mcp_servers finds MCP servers in the official registry when you lack a capability; check_sources confirms outside facts before you state them. Long jobs: call save_checkpoint after each milestone; in a new session or after your context is compacted, call load_checkpoint first and follow its resume_prompt; call context_budget when your context is getting full. Memory: call recall at the start of every session and apply its briefing (the user's rules, preferences, stack, brand facts, permissions and lessons from past mistakes); call remember whenever the user states one of those or you find the cause of a failure; call review_plan before a plan of more than three steps or anything risky and fix its must_fix gaps; export_rules turns the memory into the rules file your client reads on its own.

For a whole job, start from a prompt (prompts/list): build_landing_page, waitlist_page, redesign_page, fix_audit_findings, brand_system or conversion_copy. Each names the tools to call in order and a definition of done.
After audit_page or verify_fix, read meta.reprompt in the response (or use the reprompt prompt): it lists what to fix next, how to check it, and when to stop. Follow its status: done = report and stop, retry = fix and verify again, revert = undo the last change, escalate = stop and tell the user.

Every response is JSON. Apply the returned CSS variables, Tailwind config and markup directly.
Do not invent testimonials, numbers or logos. Only use proof values the user supplied.
If a call returns code "usage_limit_exceeded", quote error.message to the user verbatim — it contains the upgrade link.`;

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

export function createTactMcpServer(context: McpContext): McpServer {
  const server = new McpServer(
    { name: "tact", version: "1.0.0", title: "Tact — the coach for coding agents" },
    { instructions: INSTRUCTIONS },
  );

  for (const definition of TOOL_LIST) {
    server.registerTool(
      definition.name,
      {
        title: definition.title,
        description: definition.description,
        inputSchema: definition.inputShape,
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
          return {
            content: [{ type: "text" as const, text: JSON.stringify(toolEnvelope(result, context.appUrl)) }],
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

  registerWorkspaceTools(server, context);
  registerMissionTools(server, context);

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

  return server;
}


/** Studio workspace tools: unmetered, scoped to the key's account. Metadata lives in workspace-catalogue.ts. */
export { WORKSPACE_TOOL_NAMES };

function ok(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify({ ok: true, ...(value as object) }) }] };
}

function registerWorkspaceTools(server: McpServer, context: McpContext) {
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

  server.registerTool(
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
    wrap("list_templates", async (args: { kind?: string; industry?: string; style?: string; q?: string; page?: number }) => {
      const result = searchLibrary(args);
      return ok({
        total: result.total,
        page: result.page,
        pages: result.pages,
        templates: result.entries.map((entry) => ({ slug: entry.slug, title: entry.title, grade: entry.grade, score: entry.score })),
      });
    }),
  );

  server.registerTool(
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

  server.registerTool(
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

  server.registerTool(
    "list_projects",
    { ...workspaceToolMeta("list_projects"), inputSchema: {}, annotations: readOnly },
    wrap("list_projects", async () => {
      const projects = await context.store.listProjects(context.userId);
      return ok({ projects: projects.map((project) => projectView(project, { includeDoc: false, appUrl: context.appUrl })) });
    }),
  );

  server.registerTool(
    "get_project",
    {
      ...workspaceToolMeta("get_project"),
      inputSchema: { project_id: z.string().uuid() },
      annotations: readOnly,
    },
    wrap("get_project", async (args: { project_id: string }) => {
      const project = await requireProject(context.store, context.userId, args.project_id);
      return ok({ project: projectView(project, { appUrl: context.appUrl }) });
    }),
  );

  server.registerTool(
    "update_project",
    {
      ...workspaceToolMeta("update_project"),
      inputSchema: {
        project_id: z.string().uuid(),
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
    wrap("update_project", async (args: { project_id: string; set?: Record<string, unknown>; restyle?: unknown; kind?: string; summary?: string }) => {
      const { project_id: id, ...patch } = args;
      const { project, warnings } = await patchProject(context.store, context.userId, id, patch, "agent");
      return ok({ project: projectView(project, { includeDoc: false, appUrl: context.appUrl }), warnings });
    }),
  );

  server.registerTool(
    "export_project",
    {
      ...workspaceToolMeta("export_project"),
      inputSchema: { project_id: z.string().uuid() },
      annotations: readOnly,
    },
    wrap("export_project", async (args: { project_id: string }) => {
      const project = await requireProject(context.store, context.userId, args.project_id);
      return ok({ project_id: project.id, version: project.version, html: projectHtml(project) });
    }),
  );
}

function limited(context: McpContext, kind: "mcpSearchesPerHour" | "sourceChecksPerHour", label: string) {
  const limit = context.admin ? 1000 : planLimits(context.plan).research[kind];
  const rate = checkRateLimit(`${kind}:${context.userId}`, limit, 60 * 60_000);
  if (!rate.allowed) {
    const upgrade =
      context.admin || context.plan === "builder" ? "" : ` Higher plans allow more: ${context.appUrl.replace(/\/$/, "")}/pricing`;
    throw new RateLimitError(
      `That's ${limit} ${label} this hour; try again in ${Math.ceil(rate.retryAfterSeconds / 60)} minutes.${upgrade}`,
      rate.retryAfterSeconds,
    );
  }
}

function limitedPerHour(context: McpContext, kind: string, limit: number) {
  const rate = checkRateLimit(`${kind}:${context.userId}`, limit, 60 * 60_000);
  if (!rate.allowed) {
    throw new RateLimitError(`That's ${limit} ${kind} this hour; try again in ${Math.ceil(rate.retryAfterSeconds / 60)} minutes.`, rate.retryAfterSeconds);
  }
}

/** Mission mode, skills, MCP research and source checks: unmetered, rate-limited where they reach the network. */
function registerMissionTools(server: McpServer, context: McpContext) {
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

  server.registerTool(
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

  server.registerTool(
    "next_step",
    { ...workspaceToolMeta("next_step"), inputSchema: NextStepInput.shape, annotations: { ...local, idempotentHint: false } },
    wrap("next_step", async (args: NextStepInput) => {
      const position = missionPosition(args.mission);
      const result = nextStep(args);
      // Learn from mistakes: a failed or blocked step with a reason becomes a lesson in this account's memory.
      if ((args.outcome === "failed" || args.outcome === "blocked") && args.note && position) {
        const lesson = `${args.outcome === "failed" ? "Failed" : "Blocked"} at "${position.step}" (${position.kind}: ${position.goal.slice(0, 80)}): ${args.note}`;
        const lessonSaved = await recordLesson(context.store, context.userId, context.plan, lesson);
        if (lessonSaved) Object.assign(result, { lesson_saved: "This is now in memory. When you find the cause or the fix, call remember with kind lesson so it is not repeated." });
      }
      if ((args.outcome === "done" || args.outcome === "failed") && args.skills_used?.length) {
        const recorded = await recordSkillOutcome(context.store, args.skills_used, args.outcome === "done");
        return { ...result, learning: { outcome: args.outcome, recorded } };
      }
      return result;
    }),
  );

  server.registerTool(
    "save_checkpoint",
    { ...workspaceToolMeta("save_checkpoint"), inputSchema: SaveCheckpointInput.shape, annotations: { ...local, readOnlyHint: false } },
    wrap("save_checkpoint", async (args: SaveCheckpointInput) => {
      limitedPerHour(context, "checkpoints", 120);
      return saveCheckpoint(context.store, context.userId, args);
    }),
  );

  server.registerTool(
    "load_checkpoint",
    { ...workspaceToolMeta("load_checkpoint"), inputSchema: LoadCheckpointInput.shape, annotations: { ...local, readOnlyHint: false } },
    wrap("load_checkpoint", async (args: LoadCheckpointInput) => loadCheckpoint(context.store, context.userId, args)),
  );

  server.registerTool(
    "context_budget",
    { ...workspaceToolMeta("context_budget"), inputSchema: ContextBudgetInput.shape, annotations: local },
    wrap("context_budget", async (args: ContextBudgetInput) => contextBudget(args)),
  );

  const writes = { ...local, readOnlyHint: false, idempotentHint: false };

  server.registerTool(
    "remember",
    { ...workspaceToolMeta("remember"), inputSchema: RememberInput.shape, annotations: writes },
    wrap("remember", async (args: RememberInput) => {
      limitedPerHour(context, "memories", 120);
      return remember(context.store, context.userId, context.plan, args);
    }),
  );

  server.registerTool(
    "recall",
    { ...workspaceToolMeta("recall"), inputSchema: RecallInput.shape, annotations: local },
    wrap("recall", async (args: RecallInput) => recall(context.store, context.userId, args)),
  );

  server.registerTool(
    "forget",
    { ...workspaceToolMeta("forget"), inputSchema: ForgetInput.shape, annotations: { ...writes, destructiveHint: true } },
    wrap("forget", async (args: ForgetInput) => forget(context.store, context.userId, args)),
  );

  server.registerTool(
    "review_plan",
    { ...workspaceToolMeta("review_plan"), inputSchema: ReviewPlanInput.shape, annotations: local },
    wrap("review_plan", async (args: ReviewPlanInput) => reviewPlanFor(context.store, context.userId, args)),
  );

  server.registerTool(
    "export_rules",
    { ...workspaceToolMeta("export_rules"), inputSchema: ExportRulesInput.shape, annotations: local },
    wrap("export_rules", async (args: ExportRulesInput) => exportRulesFor(context.store, context.userId, args)),
  );

  server.registerTool(
    "find_skills",
    {
      ...workspaceToolMeta("find_skills"),
      inputSchema: {
        query: z.string().trim().max(200).default("").describe("What you are about to do, e.g. 'pricing page copy' or 'fix low contrast'"),
        category: z.string().max(40).optional().describe("Limit to one category; leave out to search all"),
        limit: z.number().int().min(1).max(25).default(8),
      },
      annotations: local,
    },
    wrap("find_skills", async (args: { query?: string; category?: string; limit?: number }) => {
      const stats = await readSkillStats(context.store);
      const results = searchSkills(args.query ?? "", { category: args.category, limit: args.limit ?? 8, stats });
      return {
        total_skills: SKILLS.length,
        categories: skillCategories(),
        skills: results.map((entry) => ({
          id: entry.skill.id,
          category: entry.skill.category,
          title: entry.skill.title,
          when: entry.skill.when,
          success_rate: entry.success_rate,
          uses: entry.uses,
        })),
        next: "Call get_skill with an id to read its steps and check.",
      };
    }),
  );

  server.registerTool(
    "get_skill",
    { ...workspaceToolMeta("get_skill"), inputSchema: { id: z.string().max(120) }, annotations: local },
    wrap("get_skill", async (args: { id: string }) => {
      const skill = getSkill(args.id);
      if (!skill) throw new ApiError(404, "not_found", `No skill "${args.id}". Search with find_skills.`);
      const stats = (await readSkillStats(context.store))[skill.id];
      return { skill, outcomes: stats ?? { wins: 0, losses: 0 } };
    }),
  );

  server.registerTool(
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

  server.registerTool(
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
