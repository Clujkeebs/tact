import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { referenceRecords } from "../src/lib/reference-screens";
import { visuals } from "../src/lib/visual-library";
import { approval, batch, checkCatalogPage, inspect, localFile, notice } from "./screen-review";

async function main() {
  const dir=realpathSync(process.argv[2]);
  if(dir.startsWith(resolve(".")+"/") || dir===resolve(".")) throw Error("Keep drafts outside the checkout");
  const queue=batch.parse(JSON.parse(localFile(join(dir,"queue.json"),65536).toString()));
  for(const r of queue) if(r.catalog) checkCatalogPage(r,localFile(join(dir,r.slug+'.html'),256*1024));
  const hashes=new Set(visuals.flatMap(({capture:c})=>[c.desktop,...(c.phone?[c.phone]:[]),...(c.compact?[c.compact.path]:[])])
    .map(path=>createHash("sha256").update(localFile("public"+path,1024*1024)).digest("hex")));
  const ids=await inspect(queue,dir,referenceRecords,hashes);
  if(!process.argv[3]) {
    console.log(JSON.stringify(queue.map(({slug,proof},i)=>({slug,proof,fingerprint:ids[i]})),null,2));
    return;
  }
  if(process.argv[3]!=="--reviewed" || process.argv[4]!==ids.join(",")) throw Error("Missing or stale review");
  const rows=queue.map((record,i)=>approval.parse({record,fingerprint:ids[i],
    reviewed:new Date().toISOString().slice(0,10),visualPrivacyAndRightsChecked:true,
    decision:"Approved for unchanged public display with credit and GPL terms"}));
  console.log(JSON.stringify(rows,null,2));
  console.error(queue.map(notice).join("\n\n"));
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
