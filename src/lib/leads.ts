import { z } from "zod";
import { optionalEnv } from "./env";
import type { LeadRecord } from "./types";
import { OWNER_EMAIL } from "./support";

/**
 * Public-form leads: the paid-plan waitlist and the contact form. Validation,
 * the operator allow-list and the CSV export live here so the routes stay thin.
 */

export const LEAD_TOPICS = ["support", "sales", "partnership", "press", "security", "other"] as const;

const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(254);
const source = z.string().trim().max(200).optional();
/** Bots fill every field; people never see this one. */
const honeypot = z.string().max(200).optional();

export const LeadInput = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("waitlist"),
    email,
    plan: z.enum(["pro", "builder"]).optional(),
    source,
    website: honeypot,
  }),
  z.object({
    kind: z.literal("contact"),
    email,
    name: z.string().trim().min(1, "Tell us your name.").max(80),
    topic: z.enum(LEAD_TOPICS).default("support"),
    message: z.string().trim().min(10, "Write at least a sentence.").max(4000),
    source,
    website: honeypot,
  }),
]);
export type LeadInput = z.infer<typeof LeadInput>;

/**
 * Operator addresses, lowercased: the owner (always) plus ADMIN_EMAILS
 * (comma-separated). Admins see /admin and get the owner account limits.
 */
export function adminEmails(): string[] {
  const extra = (optionalEnv("ADMIN_EMAILS") ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set([OWNER_EMAIL, ...extra])];
}

export function isAdmin(userEmail: string | null | undefined): boolean {
  return Boolean(userEmail) && adminEmails().includes(String(userEmail).toLowerCase());
}

/** RFC 4180 CSV, with spreadsheet formula injection neutralised. */
export function leadsCsv(leads: LeadRecord[]): string {
  const columns = ["created_at", "kind", "status", "email", "name", "topic", "plan", "message", "source"] as const;
  const cell = (value: unknown) => {
    let text = value === null || value === undefined ? "" : String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [columns.join(","), ...leads.map((lead) => columns.map((column) => cell(lead[column])).join(","))].join("\r\n") + "\r\n";
}
