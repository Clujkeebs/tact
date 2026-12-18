import { z } from "zod";

/**
 * Contract for design_cli: the terminal counterpart of design_page. It
 * validates REST bodies, defines the MCP tool and generates the docs.
 */

export const CLI_KINDS = ["cli", "tui", "prompt"] as const;
export const CLI_LANGUAGES = ["node", "python", "go", "rust"] as const;

export const DesignCliShape = {
  name: z
    .string()
    .trim()
    .min(1)
    .max(30)
    .regex(/^[a-z0-9][a-z0-9-]*$/i, "name is the command people type: letters, digits and dashes")
    .describe("The command people type, e.g. 'tact' or 'shipit'"),
  purpose: z.string().trim().min(3).max(200).describe("What the tool does, in one line"),
  kind: z
    .enum(CLI_KINDS)
    .default("cli")
    .describe(
      "cli: subcommands and flags that print and exit (git, gh). tui: a full-screen app that stays open (lazygit, htop). prompt: an interactive wizard that asks questions then acts (create-next-app)",
    ),
  commands: z
    .array(z.string().trim().min(2).max(80))
    .max(20)
    .optional()
    .describe("What people do with it, one per item, e.g. 'deploy the app', 'list deploys'. Each becomes a subcommand"),
  language: z.enum(CLI_LANGUAGES).default("node").describe("The language it is written in; picks the libraries"),
  audience: z
    .enum(["new", "developer", "ops"])
    .default("developer")
    .describe("new: people new to the terminal (more guidance, confirmations). developer: the default. ops: scripts and CI (terse, --json first)"),
  vibe: z.string().trim().min(2).max(120).optional().describe("Mood for colour and voice, e.g. 'calm, precise' or 'playful'"),
  output_sample: z
    .string()
    .max(20_000)
    .optional()
    .describe("Text your CLI printed (help, an error, a run). Tact reviews it against the gates and returns `review`"),
  extras: z
    .array(z.enum(["starter", "completions", "readme"]))
    .default(["starter", "completions", "readme"])
    .describe("Files to build from the spec: starter (a runnable file with no dependencies: node, python, go or rust), completions (bash, zsh, fish) and readme (a Usage section). Pass [] for the spec alone"),
};
export const DesignCliInput = z.object(DesignCliShape);
export type DesignCliInput = z.input<typeof DesignCliInput>;

const Preview = z.object({ title: z.string(), when: z.string(), text: z.string() });
const Gate = z.object({ id: z.string(), rule: z.string(), check: z.string() });

export const DesignCliOutput = z.object({
  name: z.string(),
  kind: z.enum(CLI_KINDS),
  grammar: z.object({
    pattern: z.string(),
    why: z.string(),
    commands: z.array(z.object({ usage: z.string(), summary: z.string(), from: z.string() })),
    global_flags: z.array(z.object({ flag: z.string(), does: z.string() })),
    exit_codes: z.array(z.object({ code: z.number(), means: z.string() })),
  }),
  color: z.object({
    roles: z.array(z.object({ role: z.string(), ansi: z.string(), hex: z.string(), use: z.string() })),
    rules: z.array(z.string()),
  }),
  glyphs: z.array(z.object({ name: z.string(), unicode: z.string(), ascii: z.string() })),
  spinner: z.object({ frames: z.array(z.string()), interval_ms: z.number(), ascii_frames: z.array(z.string()) }),
  voice: z.array(z.string()),
  layout: z.array(z.string()),
  previews: z.array(Preview),
  libraries: z.array(z.object({ need: z.string(), pick: z.string(), url: z.string(), why: z.string() })),
  gates: z.array(Gate),
  review: z
    .object({
      passes: z.boolean(),
      results: z.array(z.object({ id: z.string(), pass: z.boolean(), detail: z.string(), fix: z.string().nullable() })),
    })
    .nullable(),
  starter: z
    .object({ language: z.string(), file: z.string(), run: z.string(), code: z.string() })
    .nullable()
    .optional()
    .describe("A runnable starter file. null when the language has no starter yet (rust)"),
  completions: z.object({ bash: z.string(), zsh: z.string(), fish: z.string(), install: z.array(z.string()) }).optional(),
  readme: z.string().optional(),
  next: z.string(),
});
export type DesignCliOutput = z.infer<typeof DesignCliOutput>;
