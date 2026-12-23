import { z } from "zod";
import { contrastWarnings } from "./contrast";
import { KIND_SECTIONS, styleFor } from "../templates/catalog";
import { directionOf } from "../templates/render";
import { DIRECTION_IDS, PAGE_KINDS, SECTION_IDS, type PageDoc } from "../templates/types";

/**
 * Edits to a page document, from the Studio UI or from an agent over MCP/REST.
 *
 * Both write small patches, never whole documents: the server applies a patch
 * to the latest version, so a person changing the headline and an agent
 * restyling the palette at the same moment both land. Every path is
 * allow-listed and the result is re-validated, so a patch cannot smuggle in
 * fields the renderer would trust.
 */

const HEX = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex colour like #1F6FEB.");
const text = (max: number) => z.string().trim().max(max);
const item = z.object({ title: text(120), body: text(400), date: text(40).optional() });

const RolesSchema = z.object({
  background: HEX,
  surface: HEX,
  border: HEX,
  text: HEX,
  textMuted: HEX,
  accent: HEX,
  accentText: HEX,
  secondary: HEX,
});

/** An https URL or a root-relative path: never a data:, javascript: or protocol-relative address. */
const ImageSrc = z
  .string()
  .trim()
  .max(600)
  .regex(/^(https:\/\/[^\s"'<>]+|\/(?!\/)[^\s"'<>]*)$/, "Use an https:// URL or a path that starts with /.");
export const PageImageSchema = z.object({
  src: ImageSrc.optional(),
  alt: text(200),
  prompt: text(700).optional(),
  credit: text(120).optional(),
});

export const PageDocSchema = z.object({
  version: z.literal(1),
  kind: z.enum(PAGE_KINDS),
  brand: z.object({ name: text(40).min(1), tagline: text(120), seed: z.string().regex(/^[\w-]{1,120}$/).optional() }),
  style: z.object({
    scheme: z.enum(["light", "dark"]),
    roles: RolesSchema,
    paletteName: text(80),
    fonts: z.object({
      heading: text(80),
      body: text(80),
      headingStack: text(300),
      bodyStack: text(300),
      googleFontsUrl: z.string().url().max(500).refine((url) => url.startsWith("https://fonts.googleapis.com/"), "Fonts must come from Google Fonts."),
    }),
    radius: z.enum(["sharp", "soft", "round"]),
    direction: z.enum(DIRECTION_IDS).optional(),
  }),
  sections: z.array(z.enum(SECTION_IDS)).min(1).max(20),
  content: z.object({
    eyebrow: text(80),
    headline: text(140).min(1),
    subhead: text(300),
    cta: text(40).min(1),
    ctaSecondary: text(40),
    reassurance: text(140),
    features: z.array(item).max(9),
    steps: z.array(item).max(6),
    faqs: z.array(z.object({ q: text(160), a: text(500) })).max(10),
    tiers: z
      .array(
        z.object({
          name: text(40),
          price: text(20),
          period: text(20),
          blurb: text(120),
          features: z.array(text(80)).max(8),
          highlight: z.boolean().optional(),
        }),
      )
      .max(4),
    product: z.object({ name: text(80), price: text(30), detail: text(300) }),
    items: z.array(item).max(12),
    closing: text(160),
    quote: z.object({ text: text(300).min(1), name: text(120) }).optional(),
  }),
  images: z.object({ hero: PageImageSchema.optional(), detail: PageImageSchema.optional() }).optional(),
});

/** Editable scalar paths. Arrays (features, faqs…) are replaced whole. */
const SCALAR_PATHS = [
  "brand.name",
  "brand.tagline",
  "content.eyebrow",
  "content.headline",
  "content.subhead",
  "content.cta",
  "content.ctaSecondary",
  "content.reassurance",
  "content.closing",
  "content.product.name",
  "content.product.price",
  "content.product.detail",
  "style.radius",
  "style.direction",
  "style.roles.background",
  "style.roles.surface",
  "style.roles.border",
  "style.roles.text",
  "style.roles.textMuted",
  "style.roles.accent",
  "style.roles.accentText",
  "style.roles.secondary",
] as const;
const ARRAY_PATHS = ["content.features", "content.steps", "content.faqs", "content.tiers", "content.items", "content.quote", "sections", "images.hero", "images.detail"] as const;
export const PATCH_PATHS = [...SCALAR_PATHS, ...ARRAY_PATHS] as const;

export const ProjectPatch = z
  .object({
    // A plain string-keyed record plus an explicit key check. `z.record` over an
    // enum fills every unset enum key with `undefined` in Zod 4, which would
    // make a one-field patch erase the rest of the page.
    set: z
      .record(z.string(), z.unknown())
      .superRefine((value, ctx) => {
        for (const key of Object.keys(value)) {
          if (!(PATCH_PATHS as readonly string[]).includes(key)) {
            ctx.addIssue({ code: "custom", message: `"${key}" is not editable. Use one of: ${PATCH_PATHS.join(", ")}.`, path: [key] });
          }
        }
      })
      .optional()
      .describe("Path → new value, e.g. {\"content.headline\": \"…\"}. Set a photograph with {\"images.hero\": {\"src\": \"https://…\", \"alt\": \"…\"}} (wide) or images.detail (portrait)"),
    restyle: z
      .object({
        mood: z.string().trim().min(2).max(160),
        industry: z.string().trim().min(2).max(80).optional(),
        scheme: z.enum(["light", "dark"]).optional(),
        radius: z.enum(["sharp", "soft", "round"]).optional(),
        direction: z.enum(DIRECTION_IDS).optional().describe("Art direction: a different composition, graphics and motion, not a colour change"),
        variant: z
          .number()
          .int()
          .min(0)
          .max(23)
          .optional()
          .describe("Which ranked look for the mood: 0 is the best match, each step the next pairing and palette"),
      })
      .optional()
      .describe("Re-pick palette and fonts from a mood, like pick_colors + pick_fonts"),
    kind: z.enum(PAGE_KINDS).optional().describe("Switch page type; resets the section order to that type's default"),
    summary: z.string().trim().max(160).optional().describe("One line for the activity feed, e.g. 'Rewrote the hero for founders'"),
  })
  .refine((patch) => Boolean(patch.set && Object.keys(patch.set).length) || Boolean(patch.restyle) || Boolean(patch.kind), {
    message: "A patch needs at least one of set, restyle or kind.",
  });
export type ProjectPatch = z.infer<typeof ProjectPatch>;

export class PatchError extends Error {
  constructor(
    message: string,
    readonly issues: unknown,
  ) {
    super(message);
    this.name = "PatchError";
  }
}

function setPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const keys = path.split(".");
  let node = target;
  for (const key of keys.slice(0, -1)) node = node[key] as Record<string, unknown>;
  node[keys[keys.length - 1]] = value;
}

function describe(patch: ProjectPatch): string {
  if (patch.summary) return patch.summary;
  const parts: string[] = [];
  if (patch.kind) parts.push(`switched to ${patch.kind.replace(/_/g, " ")}`);
  if (patch.restyle) parts.push(`restyled as "${patch.restyle.mood}"`);
  const keys = Object.keys(patch.set ?? {});
  if (keys.length) parts.push(`edited ${keys.map((key) => key.split(".").pop()).join(", ")}`);
  return parts.join("; ");
}

export interface PatchResult {
  doc: PageDoc;
  summary: string;
  warnings: string[];
}

export function applyPatch(current: PageDoc, patch: ProjectPatch): PatchResult {
  const next = structuredClone(current) as unknown as Record<string, unknown>;
  const doc = next as unknown as PageDoc;

  if (patch.kind && patch.kind !== doc.kind) {
    doc.kind = patch.kind;
    doc.sections = [...KIND_SECTIONS[patch.kind]];
  }
  if (patch.restyle) {
    // A restyle changes colour and type; the composition stays unless a direction is named.
    const direction = patch.restyle.direction ?? directionOf(doc);
    doc.style = styleFor({
      mood: patch.restyle.mood,
      industry: patch.restyle.industry ?? "general",
      scheme: patch.restyle.scheme ?? doc.style.scheme,
      radius: patch.restyle.radius ?? doc.style.radius,
      pick: patch.restyle.variant ?? 0,
      seed: doc.brand.name,
    });
    doc.style.direction = direction;
  }
  for (const [path, value] of Object.entries(patch.set ?? {})) {
    if (path.startsWith("images.")) doc.images ??= {};
    setPath(next, path, typeof value === "string" && path.startsWith("style.roles.") ? value.toUpperCase() : value);
  }

  const parsed = PageDocSchema.safeParse(next);
  if (!parsed.success) throw new PatchError("The patch makes an invalid page.", parsed.error.issues);
  const result = parsed.data as PageDoc;

  return { doc: result, summary: describe(patch), warnings: contrastWarnings(result) };
}
