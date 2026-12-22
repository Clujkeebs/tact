import { z } from "zod";
import { sites } from "./design-references";
import approved from "../data/explore-sites.json";

// This small opt-in list has no discovery feed. Only an editorial change can add a link.
const directory = z.array(z.strictObject({
  root: z.string().regex(/^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.[a-z]{2,63}$/),
  name: z.string().min(2).max(80),
  purpose: z.string().min(15).max(140),
  checked: z.iso.date(),
})).max(25);

export function currentLinks(now: number, records: unknown = approved) {
  const reserved = new Set(sites.flatMap(s => [s.canonical, ...s.aliases]));
  return directory.parse(records).filter(({root, checked}) => {
    const age = now - Date.parse(checked);
    if (reserved.has(root) || age < 0 || age >= 30 * 86400000) return false;
    reserved.add(root);
    return true;
  });
}
