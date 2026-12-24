import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { screenFields, type Reference } from "../src/lib/design-references";
import { checkImage } from "./frame-check";

const digest = (data:Buffer|string) => createHash("sha256").update(data).digest("hex");
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const original=z.string().max(180).regex(/^https:\/\/static\.gnome\.org\/catalog\/app-screenshot\/[a-zA-Z0-9.-]+\/image-[1-9]_orig\.png$/);
const catalog=z.strictObject({
  appId:z.string().regex(/^[a-zA-Z][a-zA-Z0-9-]*(?:\.[a-zA-Z][a-zA-Z0-9-]*){2,6}$/),
  pageHash:hash,
  grant:z.literal("App specific content © The respective app contributors (GPL-3.0-or-later)"),
  thumbnailAndOriginalChecked:z.literal(true),
  compact:z.strictObject({
    proof:original,sha256:hash,width:z.number().int().min(320).max(500),height:z.number().int().min(480).max(1500),
  }).optional(),
});
const candidate = screenFields.extend({
  tags:z.array(z.string().regex(/^[A-Za-z0-9 -]{2,40}$/)).min(3).max(9),
  author:z.string().min(3).max(120).regex(/^[^<>\r\n]+$/),
  license:z.enum(["GPL-2.0-only","GPL-2.0-or-later","GPL-3.0-or-later"]),
  proof:z.union([original,z.string().max(260).regex(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:[A-Za-z0-9_.-]+\.png\?oldid=[1-9]\d+$/)]),
  sha256:hash,
  width:z.number().int().min(400).max(4096),
  height:z.number().int().min(150).max(4096),
  catalog:catalog.optional(),
}).refine(row=>{
  if(row.catalog) {
    const {appId,compact}=row.catalog;
    const prefix="https://static.gnome.org/catalog/app-screenshot/"+appId+"/";
    return row.license==="GPL-3.0-or-later" && row.canonical==="gnome.org" &&
      row.source==="https://apps.gnome.org/"+appId.split(".").at(-1)+"/" &&
      row.proof.startsWith(prefix) && (!compact || (compact.proof.startsWith(prefix) && compact.proof!==row.proof && compact.width<row.width));
  }
  if(row.license==="GPL-3.0-or-later" || original.safeParse(row.proof).success || row.width<480) return false;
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

// Check private source snapshots during intake. No HTML is executed or distributed.
export function checkCatalogPage(r:Candidate,page:Buffer) {
  if(!r.catalog || digest(page)!==r.catalog.pageHash || !page.includes(r.catalog.grant))
    throw Error("Missing catalog grant or stale snapshot");
  for(const image of [r,r.catalog.compact]) {
    if(image && !page.includes("itemprop=screenshot src="+image.proof+">"))
      throw Error("Image not listed on the approved page");
  }
}

export function notice(r:Candidate) {
  if(r.catalog) return [
    r.slug+".png — "+r.name,r.author+" · reviewed "+r.checked,r.source,r.catalog.grant,r.proof,
    ...(r.catalog.compact?[r.slug+"-compact.png",r.catalog.compact.proof]:[]),
    r.license+" (gpl-3.txt)",
  ].join("\n");
  return [r.slug+".png — "+r.name,r.author+", "+r.checked,r.proof,r.license+" (gpl-2.txt)"].join("\n");
}

// Never request a candidate URL or publish a file. The receipt binds the
// human decision to all editorial fields including the original image digest.
export async function inspect(records:Candidate[],dir:string,existing:Reference[],hashes:Set<string>) {
  const seen=new Set(existing.flatMap(s=>[s.slug,s.canonical,s.source,...s.aliases,...(s.rights==="licensed-screen"?[s.evidence.file,s.evidence.proof.split("?")[0]]:[])]));
  const proofs=[];
  for (const r of records) {
    const keys=[r.slug,r.catalog?r.source:r.canonical,r.proof.split("?")[0]];
    if(r.catalog?.compact) keys.push(r.slug+"-compact",r.catalog.compact.proof);
    if(keys.some(k=>seen.has(k))) throw Error("Duplicate identity or image: "+r.slug);
    keys.forEach(k=>seen.add(k));
    const compact=r.catalog?.compact;
    for(const image of compact?[r,compact]:[r]){
      if(hashes.has(image.sha256)) throw Error("Duplicate image: "+r.slug);
      const bytes=localFile(join(dir,r.slug+(image===r?"":"-compact")+".png"),512*1024);
      if(digest(bytes)!==image.sha256) throw Error("Image changed: "+r.slug);
      await checkImage(bytes,image.width,image.height,"png");
      hashes.add(image.sha256);
    }
    proofs.push(digest(JSON.stringify(r)));
  }
  return proofs;
}
