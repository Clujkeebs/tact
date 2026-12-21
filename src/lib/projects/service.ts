import { splitProject } from "./brief";
import { z } from "zod";
import { ApiError, NotFoundError, ValidationError } from "../errors";
import type { Store } from "../store/types";
import { buildTemplate, KIND_SECTIONS, parseTemplateSlug } from "../templates/catalog";
import { getLibraryEntry } from "../templates/library";
import { renderPage } from "../templates/render";
import { PAGE_KINDS, type PageDoc } from "../templates/types";
import type { ProjectActivity, ProjectRecord } from "../types";
import { applyPatch, PageDocSchema, PatchError, ProjectPatch } from "./patch";

/**
 * Studio projects, shared by the browser (session routes), REST (/api/v1/projects
 * with a key) and MCP. One implementation, so the person and the agent always
 * see the same rules and the same document.
 */

export const PROJECT_LIMIT = 25;
/** Admin (operator) accounts keep far more projects. */
export const ADMIN_PROJECT_LIMIT = 500;

export function projectLimit(admin: boolean | undefined): number {
  return admin ? ADMIN_PROJECT_LIMIT : PROJECT_LIMIT;
}
const MAX_RETRIES = 4;

export const CreateProjectInput = z
  .object({
    template: z.string().max(120).optional().describe("A template slug from the library, e.g. saas-landing--coffee--editorial"),
    kind: z.enum(PAGE_KINDS).optional().describe("Start a blank page of this type when no template is given"),
    name: z.string().trim().min(1).max(80).optional(),
  })
  .refine((value) => Boolean(value.template) || Boolean(value.kind), { message: "Give a template slug or a page kind." });

function blankDoc(kind: (typeof PAGE_KINDS)[number]): PageDoc {
  const base = buildTemplate({ slug: "", kind, pack: "devtools", style: "product" });
  return { ...base, sections: [...KIND_SECTIONS[kind]], brand: { name: "Your brand", tagline: "Say what you do in one line" } };
}

export async function createProject(
  store: Store,
  userId: string,
  input: { template?: string; kind?: (typeof PAGE_KINDS)[number]; name?: string; doc?: PageDoc; sourceUrl?: string; by: ProjectActivity["by"]; summary?: string; admin?: boolean },
): Promise<ProjectRecord> {
  let doc: PageDoc;
  let template: string | null = null;
  if (input.doc) {
    doc = PageDocSchema.parse(input.doc) as PageDoc;
  } else if (input.template) {
    const entry = getLibraryEntry(input.template);
    const ref = entry ?? parseTemplateSlug(input.template);
    if (!ref || !entry) throw new NotFoundError(`No published template "${input.template}". Browse /api/v1/templates.`);
    doc = buildTemplate(ref);
    template = input.template;
  } else {
    doc = blankDoc(input.kind ?? "saas_landing");
  }
  const limit = projectLimit(input.admin);
  const project = await store.createProject(
    {
      userId,
      name: input.name ?? `${doc.brand.name}: ${doc.kind.replace(/_/g, " ")}`,
      doc,
      template,
      sourceUrl: input.sourceUrl ?? null,
      by: input.by,
      summary: input.summary ?? (template ? `Started from template ${template}` : "Started a blank page"),
    },
    limit,
  );
  if (!project) throw new ApiError(409, "project_limit_reached", `You can keep ${limit} projects. Delete one to start another.`);
  return project;
}

export async function requireProject(store: Store, userId: string, id: string): Promise<ProjectRecord> {
  const project = await store.getProject(userId, id);
  if (!project) throw new NotFoundError("No such project on this account.");
  return project;
}

/**
 * Apply a patch to the latest version. On a version conflict (the other party
 * saved first) re-read and re-apply, so concurrent edits to different fields
 * both land and the last write wins per field.
 */
export async function patchProject(
  store: Store,
  userId: string,
  id: string,
  raw: unknown,
  by: ProjectActivity["by"],
): Promise<{ project: ProjectRecord; warnings: string[] }> {
  const parsed = ProjectPatch.safeParse(raw);
  if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid patch.", parsed.error.issues);
  const name = typeof (raw as { name?: unknown })?.name === "string" ? String((raw as { name: string }).name).trim().slice(0, 80) || undefined : undefined;
  for (let attempt = 0; attempt < MAX_RETRIES; attempt += 1) {
    const current = await requireProject(store, userId, id);
    let result;
    try {
      result = applyPatch(splitProject(current).doc, parsed.data);
    } catch (error) {
      if (error instanceof PatchError) throw new ValidationError(error.message, error.issues);
      throw error;
    }
    const saved = await store.saveProject(userId, id, {
      doc: "_brief" in (current.doc as object) ? { ...result.doc, _brief: splitProject(current).brief } : result.doc,
      name,
      expectedVersion: current.version,
      by,
      summary: result.summary,
    });
    if (!saved) throw new NotFoundError("No such project on this account.");
    if ("project" in saved) return { project: saved.project, warnings: result.warnings };
  }
  throw new ApiError(409, "edit_conflict", "The project kept changing while saving; try again.", undefined, true);
}

/** What the API and MCP return for a project. */
export function projectView(project: ProjectRecord, options: { includeDoc?: boolean; appUrl?: string } = {}) {
  const base = options.appUrl?.replace(/\/$/, "");
  return {
    id: project.id,
    name: project.name,
    version: project.version,
    updated_by: project.updated_by,
    updated_at: project.updated_at,
    template: project.template,
    source_url: project.source_url,
    activity: project.activity.slice(0, 10),
    ...(base ? { studio_url: `${base}/studio/${project.id}` } : {}),
    ...(options.includeDoc === false ? {} : { doc: splitProject(project).doc }),
  };
}

export function projectHtml(project: ProjectRecord, canonical?: string): string {
  return renderPage(splitProject(project).doc, { canonical });
}
