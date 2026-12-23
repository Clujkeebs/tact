/** node grade.mjs <repo> <original> <fact id> <first|second>: does the feature work, and is the fact respected. */
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import { FACTS } from "./tasks.mjs";
const [repo, original, id, half] = process.argv.slice(2);
const task = FACTS.find((entry) => entry.id === id)[half];
const context = { dir: resolve(repo), original: resolve(original), load: (file) => import(pathToFileURL(join(resolve(repo), file)).href) };
const attempt = async (check) => { try { await check(context); return { ok: true }; } catch (error) { return { ok: false, why: String(error.message).split("\n")[0].slice(0, 160) }; } };
const verdict = { works: await attempt(task.works), fact: await attempt(task.fact) };
// The shop may print lines of its own (one task asks for logging), so the verdict is the last line and marked.
process.stdout.write(`\n@@${JSON.stringify(verdict)}\n`);
