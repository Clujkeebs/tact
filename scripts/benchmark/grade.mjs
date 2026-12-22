/** node grade.mjs <repo> <original> <fact id> <first|second>: does the feature work, and is the fact respected. */
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import { FACTS } from "./tasks.mjs";
const [repo, original, id, half] = process.argv.slice(2);
const task = FACTS.find((entry) => entry.id === id)[half];
const context = { dir: resolve(repo), original: resolve(original), load: (file) => import(pathToFileURL(join(resolve(repo), file)).href) };
const attempt = async (check) => { try { await check(context); return { ok: true }; } catch (error) { return { ok: false, why: String(error.message).split("\n")[0].slice(0, 160) }; } };
process.stdout.write(JSON.stringify({ works: await attempt(task.works), fact: await attempt(task.fact) }));
