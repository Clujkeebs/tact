import type { Store } from "../store/types";
import { openAsks, settleAsks, type Ask } from "./asks";
import {
  allOwnerActions,
  applyOwnerReply,
  openOwnerActions,
  ownerReply,
  remindOwner,
  syncOwnerActions,
  waitingOnUser,
  type OwnerAction,
  type WaitingOnUserInput,
  type WaitingOnUserResult,
} from "./owner-actions";

/**
 * Joins the two lists that know about waiting: the asks ledger (what the user asked for, some of it stuck on them)
 * and owner actions (the one line that is repeated until they act). An ask marked waiting becomes a reminder, linked
 * by the ask's id. The user's answer, read from their next message, moves the ask on. Callers hold the account lock.
 */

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

export interface Heard {
  answered: OwnerAnswer[];
  /** The whole message was the answer: it asks for nothing new. */
  onlyAnswer: boolean;
  /** The message without the answer, when it also carries work. */
  rest?: string;
}

const NEXT: Record<OwnerAnswer["as"], string> = {
  done: "The user did their part. Check that it took, then carry on with what it held up.",
  stopped: "The user dropped it. Do not bring it up again.",
  later: "The user will do it later. Leave it out of this reply. Tact brings it back when the time is up.",
};

/** A project's replies carry its own items and the account-wide ones. With no project named, everything. */
const shownIn = (project: string) => (item: OwnerAction) => project === "global" || item.project === project || item.project === "global";

/** Their part being done does not finish the ask: it is the agent's again. Told to stop, it is dropped in their words. */
async function settle(store: Store, userId: string, items: OwnerAction[], as: "done" | "stopped", said: string, now: Date) {
  const ids = items.flatMap((item) => item.asks ?? []);
  if (ids.length === 0) return;
  const waiting = new Set((await openAsks(store, userId)).filter((ask) => ask.state === "waiting").map((ask) => ask.id));
  const updates = [...new Set(ids)].filter((id) => waiting.has(id)).map((id) => ({ id, state: as === "done" ? ("open" as const) : ("dropped" as const), proof: `The user said: ${said}` }));
  if (updates.length > 0) await settleAsks(store, userId, { updates, trusted: true }, now);
}

/** Read the user's message for an answer to something that waits on them, and act on it. */
export async function hearOwner(store: Store, userId: string, project: string, request: string, now: Date): Promise<Heard> {
  const within = shownIn(project);
  const items = (await allOwnerActions(store, userId, now)).filter(within);
  const open = (await openOwnerActions(store, userId, project, now)).filter(within);
  // What was put off is still answered: "I approved it" before the reminder is back.
  const reply = ownerReply(request, open) ?? ownerReply(request, items.filter((item) => item.state === "snoozed"));
  if (!reply) return { answered: [], onlyAnswer: false };
  const changed = await applyOwnerReply(store, userId, reply, now, within);
  const answered: OwnerAnswer[] = [];
  for (const [ids, as] of [[changed.done, "done"], [changed.stopped, "stopped"], [changed.snoozed, "later"]] as const) {
    const hit = items.filter((item) => ids.includes(item.id));
    answered.push(...hit.map((item) => ({ what: item.what, as, next: NEXT[as] })));
    if (as !== "later") await settle(store, userId, hit, as, reply.said, now);
  }
  return { answered, onlyAnswer: answered.length > 0 && reply.rest === undefined, ...(answered.length > 0 && reply.rest ? { rest: reply.rest } : {}) };
}

/** Bring the reminders in line with the asks that wait on the user, and return the line to end this reply with. `unkept` counts asks no reminder could hold. */
export async function followUp(store: Store, userId: string, project: string, now: Date, options: { run?: string } = {}): Promise<{ remind?: Remind; unkept: number }> {
  const waiting = (await openAsks(store, userId, project)).filter((ask) => ask.state === "waiting");
  const unkept = await syncOwnerActions(
    store,
    userId,
    project,
    waiting.map((ask) => ({ id: ask.id, what: ask.note ?? ask.text, why: ask.text, changed_at: ask.changed_at ?? ask.last_said_at })),
    { ...(options.run ? { run: options.run } : {}), now },
  );
  const reminder = await remindOwner(store, userId, project, now, shownIn(project));
  return { ...(reminder ? { remind: { say: reminder.say, rule: reminder.rule } } : {}), unkept: unkept.length };
}

/** The asks to leave out of every list for now: the user said later, or stop. */
export async function quietAsks(store: Store, userId: string, now: Date): Promise<(ask: Pick<Ask, "id" | "state">) => boolean> {
  const items = await allOwnerActions(store, userId, now);
  const loud = new Set(items.filter((item) => item.state === "open").flatMap((item) => item.asks ?? []));
  const quiet = new Set(items.filter((item) => item.state === "snoozed" || item.state === "stopped").flatMap((item) => item.asks ?? []));
  return (ask) => ask.state === "waiting" && quiet.has(ask.id) && !loud.has(ask.id);
}

/** The waiting_on_user tool, with the asks behind an item moved on together with it. */
export async function waitingOnUserTool(store: Store, userId: string, input: WaitingOnUserInput, options: { now: Date; project?: string }): Promise<WaitingOnUserResult> {
  const result = await waitingOnUser(store, userId, input, options);
  const items = await allOwnerActions(store, userId, options.now);
  for (const [ids, as] of [[result.changed.done, "done"], [result.changed.stopped, "stopped"]] as const) {
    await settle(store, userId, items.filter((item) => ids.includes(item.id)), as, input.said ?? "", options.now);
  }
  return result;
}
