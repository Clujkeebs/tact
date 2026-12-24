import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import sharp from "sharp";
import { expect, it } from "vitest";
import rows from "../src/data/reviewed-screens.json";
import { appScreens, approvedScreens } from "../src/lib/app-screens";
import { sites } from "../src/lib/design-references";
import { screens } from "../src/lib/reference-screens";
import { visuals } from "../src/lib/visual-library";
import { approval, batch, checkCatalogPage, inspect, notice } from "../scripts/screen-review";

const dir="public/app-screens";
const first=approvedScreens[0];
const sha=(bytes:Buffer)=>createHash("sha256").update(bytes).digest("hex");

it("replays approval against the files, editorial data, legacy inventory and notices",async()=>{
  const approvals=rows.map(row=>approval.parse(row));
  expect(approvals).toEqual(rows);
  const legacy=appScreens.slice(0,appScreens.length-rows.length);
  const existing=[...sites,...screens,...legacy];
  const hashes=new Set(visuals.filter(v=>existing.includes(v.site)).flatMap(v=>
    [v.capture.desktop,...(v.capture.phone?[v.capture.phone]:[])].map(path=>sha(readFileSync("public"+path)))));
  const records=approvals.map(a=>a.record);
  expect(await inspect(records,dir,existing,hashes)).toEqual(approvals.map(a=>a.fingerprint));
  const credits=readFileSync(dir+"/NOTICE.txt","utf8");
  for(const a of approvals) {
    expect(a.reviewed>=a.record.checked).toBe(true);
    expect(credits).toContain(notice(a.record));
  }
  const [changed]=await inspect([{...first,license:"GPL-2.0-only"}],dir,[],new Set());
  expect(changed).not.toBe(rows[0].fingerprint);
});

it("rejects missing review, unsafe metadata, identity collisions and stale media",async()=>{
  expect(approval.safeParse(first).success).toBe(false);
  expect(approval.safeParse({...rows[0],visualPrivacyAndRightsChecked:false}).success).toBe(false);
  for(const edit of [{slug:"../escape"},{source:"http://localhost/"},{source:"https://elsewhere.org/"},
    {proof:first.proof.split("?")[0]},{license:"unknown"},{html:"script"},{tags:["<svg>"]}])
    expect(batch.safeParse([{...first,...edit}]).success).toBe(false);
  expect(batch.safeParse(Array(11).fill(first)).success).toBe(false);
  await expect(inspect([first],dir,appScreens,new Set())).rejects.toThrow(/Duplicate/);
  await expect(inspect([first],dir,[],new Set([first.sha256]))).rejects.toThrow(/Duplicate/);
  await expect(inspect([first,first],dir,[],new Set())).rejects.toThrow(/Duplicate/);
  await expect(inspect([{...first,sha256:"0".repeat(64)}],dir,[],new Set())).rejects.toThrow(/changed/);
  await expect(inspect([{...first,width:900}],dir,[],new Set())).rejects.toThrow(/format/);
});

it("rejects corrupt or empty PNGs even with matching hashes",async()=>{
  const folder=mkdtempSync(tmpdir()+"/screen-");
  try {
    const blank=await sharp({create:{width:first.width,height:first.height,channels:3,background:"white"}}).png().toBuffer();
    for(const bytes of [blank,blank.subarray(0,85)]) {
      writeFileSync(folder+"/"+first.slug+".png",bytes);
      await expect(inspect([{...first,sha256:sha(bytes)}],folder,[],new Set())).rejects.toThrow();
    }
  } finally {rmSync(folder,{recursive:true});}
});

it("binds each approved catalog record to one product and its own narrow view",async()=>{
  const r=approvedScreens.find(a=>a.catalog?.compact)!;
  const page=Buffer.from(r.catalog!.grant+"<img itemprop=screenshot src="+r.proof+">");
  const stale={...r,catalog:{...r.catalog!,pageHash:sha(page)}};
  expect(()=>checkCatalogPage(stale,page)).toThrow(/not listed/);
  expect(()=>checkCatalogPage(stale,Buffer.from("edited"))).toThrow(/stale/);
  const other=approvedScreens.find(a=>a.catalog && a!==r)!;
  for(const edit of [{proof:other.proof},{source:other.source},{license:"GPL-2.0-only"},
      {catalog:{...r.catalog,thumbnailAndOriginalChecked:false}},
      {catalog:{...r.catalog,compact:{...r.catalog?.compact,proof:other.proof}}}])
    expect(batch.safeParse([{...r,...edit}]).success).toBe(false);
  await expect(inspect([r],dir,[],new Set([r.catalog!.compact!.sha256]))).rejects.toThrow(/Duplicate/);
  await expect(inspect([r],dir,[appScreens.find(a=>a.slug===r.slug)!],new Set())).rejects.toThrow(/Duplicate/);
});
