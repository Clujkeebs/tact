import { z } from "zod";
import records from "../data/product-flows.json";

const label = z.string().trim().min(2).max(80).regex(/^[^<>\r\n]+$/);
const description = z.string().trim().min(45).max(240).regex(/^[^<>\r\n]+$/);
const row = z.strictObject({
  slug:z.string().regex(/^(tact|tcg)-[a-z-]{2,40}$/), parent:z.enum(["tact","tcg"]),
  source:z.url(), date:z.iso.date(), screen:label, tags:z.array(label).min(3).max(12),
  observed:z.strictObject({layout:description,mobile:description,type:description}),
  proposal:z.strictObject({adapt:description,cost:description,flow:z.tuple([label,label,label])}),
});
export const flows = z.array(row).parse(records);
