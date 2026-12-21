import { intakeChoice, type Delivery } from "./readiness";
import { namedProject } from "./intake";
import type { Memory } from "./memory";

const buildSite = /\b(?:build|make|create|design)\s+(?:(?:me|us|a|an|the|my|our|new|simple|small|business|responsive|modern|one-page)\s+)*\b(?:website|site|homepage)\b/i;
const audience = /\b(?:audience|customers?|clients?|visitors?|buyers?|serves?|designed for)\s*(?::|is|are)?\s+([^.;\n]+)/i;
const action = /\b(?:goal|cta|primary action)\s*(?::|is)\s*([^.;\n]+)/i;
const style = /\b(?:colour|color|palette|font|typeface|typography|contrast|tone|voice|layout|website|mobile|accessibility|branding|style|dark|light|theme|spacing)\b/i;
const business = /\b(?:business|offer|services?|products?|company|brand|location|hours|pricing|speciali[sz]es|sells?|provides?|booking|orders?)\b/i;

// Never choose a business by recency or by the number of saved projects.
export function siteContext(request: string, project: string, context: string | undefined, memories: Memory[], delivery?: Delivery) {
  if (!buildSite.test(request) || /^(?:how|why|what)\b/i.test(request.trim()) || /\b(?:rewrite this prompt|example prompt|design options|visual directions)\b/i.test(request)) return;
  const current = context?.match(/^(?:current )?project:\s*([a-z0-9][a-z0-9_./-]{0,59})(?:\s|$)/i)?.[1].toLowerCase();
  const target = request.match(/\b(?:website|site|homepage) for (.+?)(?:[.!?,;]|$)/i)?.[1]?.toLowerCase();
  const names = [...new Set(memories.map(m => m.scope))].filter(name => name !== "global");
  const matches = target ? names.filter(name =>
    namedProject(target, [name]) && [name, name.replace(/[-_./]+/g, " ")].some(key =>
      target === key || target.startsWith(key + " ") || target.includes(" and " + key))) : [];
  const candidates = new Set([project, current, ...matches].filter((s): s is string => !!s && s !== "global"));
  const generic = /^(?:my|our|the) (?:business|company|project)$/.test(target ?? "");
  const conflict = candidates.size > 1 || (!!target && !matches.length && candidates.size > 0 &&
    !generic && !namedProject(target, [...candidates]));
  const scope = conflict ? "global" : [...candidates][0] ?? "global";
  const selected = memories.filter(m => {
    if (m.kind === "rule" || m.kind === "permission") return m.scope === "global" || m.scope === scope;
    if (scope === "global" || m.scope !== scope || m.source !== "user") return false;
    if (m.kind === "preference" || m.kind === "design") return style.test(m.text) && !style.test(request.replace(buildSite, ""));
    if (m.kind !== "brand" && m.kind !== "fact") return false;
    if (audience.test(request) && audience.test(m.text)) return false;
    if (action.test(request) && action.test(m.text)) return false;
    return m.kind === "brand" || business.test(m.text) || audience.test(m.text) || action.test(m.text);
  });
  const saved = selected.filter(m => m.kind !== "rule" && m.kind !== "permission").slice(0, 6);
  const facts = saved.map(m => m.text).join("\n");
  const offer = saved.find(m => m.kind === "brand" || business.test(m.text))?.text
    ?? (conflict || matches.length || generic ? undefined : target);
  const who = audience.exec(request)?.[1] ?? audience.exec(facts)?.[1];
  const goal = action.exec(request)?.[1] ?? action.exec(facts)?.[1];
  const assumptions: string[] = [];
  const choose = !delivery?.site_goal && intakeChoice.test(request);
  if (!delivery && !choose) assumptions.push("Assume a private preview unless a target is specified. Use a static page for information alone. Separate production-like testing from live release.");
  if (!who) assumptions.push("Write for a first-time visitor deciding whether the offer fits.");
  if (!goal) assumptions.push(/\b(bookings?|appointments?|classes|reservations?)\b/i.test(offer ?? "")
    ? "Lead with availability and a booking enquiry." : /\b(shop|sells?|store|orders?)\b/i.test(offer ?? "")
    ? "Show products and a path to order." : "Explain the offer and propose one enquiry action.");
  const question = conflict ? "Which business is this website for?" : choose
    ? "Should visitors open an email draft or save an inquiry for private owner review?" : !offer
    ? "What do you offer, who is it for and what should visitors do first?" : undefined;
  return { scope, selected, brief: {
    known: saved.map(m => ({ id: m.id, text: m.text })),
    audience: who, goal, assumptions, question,
    direction: [
      offer ? `Lead with the offer — ${offer}` : "Keep the offer editable until confirmed.",
      who ? `Address ${who}.` : "",
      goal ? `Make “${goal}” the primary action.` : "",
      ...assumptions,
      "Show how it works and answer the main objection. Use only supported claims and approved public details.",
    ].filter(Boolean).join(" "),
  } };
}
