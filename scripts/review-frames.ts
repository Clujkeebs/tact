// Offline intake. Print a proposed review receipt only after the whole batch passes.
// No URL fetch, untrusted path, public write or implicit rights grant.
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { checkImage } from "./frame-check";
import { flows } from "../src/lib/product-flows";
import { referenceRecords } from "../src/lib/reference-screens";
import { captureFor } from "../src/lib/reference-captures";

async function review(dir:string, ids:string[]) {
  if (!dir || !ids.length || ids.length>24 || new Set(ids).size!==ids.length) throw Error("Choose 1–24 distinct approved screen IDs");
  const seen = new Set<string>();
  const receipts = [];
  for (const id of ids) {
    const entry = referenceRecords.find(s => s.slug===id);
    const grant = entry && captureFor(entry);
    if (!grant || !flows.some(flow=>flow.slug===id)) throw Error("Missing product review or grant");
    const frames = [];
    for (const [width,height] of [[1300,900],[390,844]]) {
      const file = join(dir,id+"-"+width+".webp");
      const info = lstatSync(file);
      if (!info.isFile() || info.size >= 120*1024) throw Error("Unexpected file or size");
      const bytes = readFileSync(file);
      await checkImage(bytes,width,height);
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      if (seen.has(sha256)) throw Error("Duplicate frame");
      seen.add(sha256);
      frames.push({width,height,sha256});
    }
    receipts.push({id,source:grant.source,date:grant.date,author:grant.author,license:grant.license,frames});
  }
  console.log(JSON.stringify({status:"requires visual review",receipts},null,2));
}

review(process.argv[2], process.argv.slice(3)).catch(error=>{
  console.error("Batch quarantined", error.code ?? error.message);
  process.exitCode=1;
});
