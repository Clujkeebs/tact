import { readFileSync, statSync } from "node:fs";
import { checkBatch } from "../src/lib/design-references";

// No URL fetching, dynamic imports or writes. Only accept small local JSON lists.
const path = process.argv[2];
if (!path || !path.endsWith(".json")) throw new Error("Supply a local JSON file");
const file = statSync(path);
if (!file.isFile() || file.size > 128 * 1024) throw new Error("Use a regular file up to 128 KiB");
console.log(checkBatch(JSON.parse(readFileSync(path, "utf8"))));
console.log("Validation only. Editorial and rights review still required.");
