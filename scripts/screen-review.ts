import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { screenFields, type Reference } from "../src/lib/design-references";
import { checkImage } from "./frame-check";

const digest = (data:Buffer|string) => createHash("sha256").update(data).digest("hex");
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const candidate = screenFields.extend({
  tags:z.array(z.string().regex(/^[A-Za-z0-9 -]{2,40}$/)).min(3).max(9),
  author:z.string().min(3).max(120).regex(/^[^<>\r\n]+$/),
  license:z.enum(["GPL-2.0-only","GPL-2.0-or-later"]),
  proof:z.string().max(260).regex(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:[A-Za-z0-9_.-]+\.png\?oldid=[1-9]\d+$/),
  sha256:hash,
  width:z.number().int().min(480).max(4096),
  height:z.number().int().min(150).max(4096),
}).refine(row=>{
  const host=new URL(row.source).hostname;
  return host===row.canonical || host.endsWith("."+row.canonical);
},"Product origin mismatch");

export type Candidate = z.infer<typeof candidate>;
export const batch = z.array(candidate).min(1).max(10);
export const approval = z.strictObject({
  reviewed:z.iso.date().refine(s=>s<=new Date().toISOString().slice(0,10)),
  decision:z.literal("Approved for unchanged public display with credit and GPL terms"),
  visualPrivacyAndRightsChecked:z.literal(true),
  fingerprint:hash,
  record:candidate,
});

export function localFile(path:string,max:number) {
  const stat=lstatSync(path);
  if(!stat.isFile() || stat.size>max) throw Error("Expected bounded regular file");
  return readFileSync(path);
}

export function notice(r:Candidate) {
  return [r.slug+".png — "+r.name,r.author+", "+r.checked,r.proof,r.license+" (gpl-2.txt)"].join("\n");
}

// Never request a candidate URL or publish a file. The receipt binds the
// human decision to all editorial fields including the original image digest.
export async function inspect(records:Candidate[],dir:string,existing:Reference[],hashes:Set<string>) {
  const seen=new Set(existing.flatMap(s=>[s.slug,s.canonical,...s.aliases,...(s.rights==="licensed-screen"?[s.evidence.file,s.evidence.proof.split("?")[0]]:[])]));
  const proofs=[];
  for (const r of records) {
    const keys=[r.slug,r.canonical,r.proof.split("?")[0]];
    if(keys.some(k=>seen.has(k)) || hashes.has(r.sha256)) throw Error("Duplicate identity or image: "+r.slug);
    keys.forEach(k=>seen.add(k));
    const bytes=localFile(join(dir,r.slug+".png"),512*1024);
    if(digest(bytes)!==r.sha256) throw Error("Image changed: "+r.slug);
    await checkImage(bytes,r.width,r.height,"png");
    hashes.add(r.sha256);
    proofs.push(digest(JSON.stringify(r)));
  }
  return proofs;
}
