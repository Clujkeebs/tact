import { z } from "zod";
import { CODEMAP_SCRIPT, CODEMAP_VERSION } from "./codemap-script";

/**
 * map_code: a map of the user's codebase that the agent reads instead of
 * opening files one by one, built on the user's own machine. Tact is a remote
 * server and never sees the code: it hands over one script with no
 * dependencies that writes .tact/CODEMAP.md (a short overview) and
 * .tact/codemap.json (every file's imports and the names it defines), then
 * answers find, uses, deps and impact from the map. Deterministic.
 */

export const MapCodeShape = {
  question: z
    .string()
    .trim()
    .max(200)
    .optional()
    .describe("Optional: what you are about to look for or change, e.g. 'where is login handled' or 'src/lib/auth.ts'. Returns the map commands to answer it."),
};
export const MapCodeInput = z.object(MapCodeShape);

export const MapCodeOutput = z.object({
  file: z.string(),
  code: z.string(),
  version: z.string(),
  run: z.array(z.string()),
  ask: z.array(z.object({ command: z.string(), answers: z.string() })),
  rules: z.array(z.string()),
  remember: z.string(),
  next: z.string(),
});
export type MapCodeOutput = z.infer<typeof MapCodeOutput>;

const FILE = ".tact/codemap.mjs";
const STOP = new Set("where what which how does is are the a an to of in for and or with my our this that file files code handled handle change changing fix find look see".split(" "));

/** The map commands that answer a question: a path gets deps and impact, words get find. */
function commandsFor(question: string | undefined): string[] {
  if (!question) return [];
  const path = question.match(/[\w@.-]*\/[\w@./-]+\.\w+|\b[\w-]+\.(?:ts|tsx|js|jsx|mjs|py|go|rs|rb|java|kt|swift|php|cs|vue|svelte|sql|md)\b/);
  if (path) return [`node ${FILE} deps ${path[0]}`, `node ${FILE} impact ${path[0]}`];
  const words = question.toLowerCase().replace(/[^a-z0-9_ ]+/g, " ").split(/\s+/).filter((word) => word.length > 2 && !STOP.has(word));
  return words.slice(0, 3).map((word) => `node ${FILE} find ${word}`);
}

export function mapCode(input: z.infer<typeof MapCodeInput>): MapCodeOutput {
  const asked = commandsFor(input.question);
  return {
    file: FILE,
    code: CODEMAP_SCRIPT,
    version: CODEMAP_VERSION,
    run: [`mkdir -p .tact`, `Save code to ${FILE}`, `node ${FILE}`, ...asked],
    ask: [
      { command: `node ${FILE} find <word>`, answers: "Files and defined names (functions, classes, types, headings) that contain the word" },
      { command: `node ${FILE} uses <file or name>`, answers: "Which files import a file, or where a name is defined and every line that mentions it" },
      { command: `node ${FILE} deps <file>`, answers: "What a file imports, in this project and from outside packages" },
      { command: `node ${FILE} impact <file>`, answers: "Every file that depends on it, directly or not, and which of those are tests to run" },
      { command: `node ${FILE} stats`, answers: "File count and how many tokens CODEMAP.md costs against reading every file" },
    ],
    rules: [
      "Read .tact/CODEMAP.md at the start of a task instead of listing and opening files to get your bearings.",
      "Before opening files to find something, ask the map (find, uses); open only the files it points to.",
      "Before changing a file, run impact on it and run the tests it lists.",
      `After editing, run node ${FILE} again: it only rereads files that changed.`,
      "The map is built and kept on this machine; code is never sent to Tact.",
    ],
    remember: `This project has a code map: read .tact/CODEMAP.md first and ask node ${FILE} find|uses|deps|impact before opening files.`,
    next: `Save code to ${FILE} (create .tact first), run it with node, then read .tact/CODEMAP.md. Call remember with the 'remember' line so every later start says the map exists.`,
  };
}
