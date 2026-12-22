import type { Store } from "../store/types";
import { openAsks, settleAsks, type Ask } from "./asks";
import { cleanText, cutText } from "./memory";
import { addOwnerActions, applyOwnerReply, openOwnerActions, ownerReply, remindOwner, type OwnerAction } from "./owner-actions";

/**
 * Joins the two lists that know about waiting: the asks ledger (what the user asked for, some of it stuck on them)
 * and owner actions (the one line that is repeated until they act). An ask marked waiting becomes a reminder. The
 * user's answer, read from their next message, moves the ask on. Callers hold the account lock.
 */

const WHAT_MAX = 160;
const what = (ask: Ask) => cutText(cleanText(ask.note ?? ask.text), WHAT_MAX);
const same = (ask: Ask, item: OwnerAction) => ask.project === item.project && what(ask).toLowerCase() === item.what.toLowerCase();

export interface OwnerAnswer {
  what: string;
  as: "done" | "stopped" | "later";
  next: string;
}

export interface Remind {
  /** The line to end the reply with. */
  say: string;
  rule: string;
}

const NEXT: Record<OwnerAnswer["as"], string> = {
  done: "The user did their part. Check that it took, then carry on with what it held up.",
  stopped: "The user dropped it. Do not bring it up again.",
  later: "The user will do it later. Leave it out of this reply. Tact brings it back when the time is up.",
};

/** Read the user's message for an answer to something that waits on them, and act on it. */
export async function hearOwner(store: Store, userId: string, project: string, request: string, now: Date): Promise<{ answered: OwnerAnswer[]; onlyAnswer: boolean }> {
  // "Done" in the blog is not about the shop's email: only what this project's replies showed can be answered here.
  const open = (await openOwnerActions(store, userId, project, now)).filter((item) => project === "global" || item.project === project || item.project === "global");
  const reply = ownerReply(request, open);
  if (!reply) return { answered: [], onlyAnswer: false };
  const changed = await applyOwnerReply(store, userId, reply, now);
  const answered: OwnerAnswer[] = [];
  const waiting = (await openAsks(store, userId)).filter((ask) => ask.state === "waiting");
  for (const [ids, as] of [[changed.done, "done"], [changed.stopped, "stopped"], [changed.snoozed, "later"]] as const) {
    for (const item of open.filter((entry) => ids.includes(entry.id))) {
      answered.push({ what: item.what, as, next: NEXT[as] });
      if (as === "later") continue;
      // Their part being done does not finish the ask: it is the agent's again. Told to stop, it is dropped in their words.
      const updates = waiting.filter((ask) => same(ask, item)).map((ask) => ({ id: ask.id, state: as === "done" ? ("open" as const) : ("dropped" as const), proof: `The user said: ${reply.said}` }));
      if (updates.length > 0) await settleAsks(store, userId, { updates, trusted: true }, now);
    }
  }
  return { answered, onlyAnswer: cleanText(reply.said).length >= cleanText(request).length * 0.7 };
}

/** Bring the reminders in line with the asks that wait on the user, and return the line to end this reply with. */
export async function followUp(store: Store, userId: string, project: string, now: Date, options: { run?: string; everywhere?: boolean } = {}): Promise<Remind | undefined> {
  const waiting = (await openAsks(store, userId, project)).filter((ask) => ask.state === "waiting");
  // An ask that was closed with proof, or now waits for something else, takes its old reminder with it.
  const settled = (await openOwnerActions(store, userId, project, now)).filter((item) => item.source === "finish" && item.project === project && !waiting.some((ask) => same(ask, item)));
  if (settled.length > 0) {
    await applyOwnerReply(store, userId, { done: settled.map((item) => item.id), snooze: [], stop: [], stop_all: false, said: "The ask it came from is no longer waiting." }, now);
  }
  if (waiting.length > 0) {
    await addOwnerActions(store, userId, project, waiting.map((ask) => ({ what: what(ask), why: cutText(cleanText(ask.text), WHAT_MAX) })), { source: "finish", ...(options.run ? { run: options.run } : {}), now });
  }
  // One project's reminder stays out of another's replies, unless the user asked how everything stands.
  const first = (await openOwnerActions(store, userId, project, now))[0];
  if (!first || (!options.everywhere && first.project !== project && first.project !== "global")) return undefined;
  const reminder = await remindOwner(store, userId, project, now);
  return reminder ? { say: reminder.say, rule: reminder.rule } : undefined;
}
