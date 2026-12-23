import type { Store } from "../store/types";
import { openAsks, settleAsks, type Ask } from "./asks";
import {
  allOwnerActions,
  applyOwnerReply,
  mayAnswer,
  openOwnerActions,
  ownerReply,
  remindOwner,
  syncOwnerActions,
  waitingOnUser,
  type OwnerAction,
  type WaitingOnUserInput,
  type WaitingAsk,
  type WaitingOnUserResult,
} from "./owner-actions";
import { activeMissions, type ActiveMission } from "./slash";

/**
 * Joins the two lists that know about waiting: the asks ledger (what the user asked for, some of it stuck on them)
 * and owner actions (the one line that is repeated until they act). An ask marked waiting becomes a reminder, linked
 * by the ask's id. A message that is only an answer moves the ask on. One that also says something else is handed to
 * the agent to judge, with the words untouched: a wrong guess here would send an email nobody approved, or lose work.
 * Callers hold the account lock.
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
  /** Items the message may answer, for the agent to judge. */
  maybe: OwnerAction[];
}

/** What start hands the agent when a message holds an answer beside other text. */
export interface MaybeAnswered {
  items: { id: string; what: string }[];
  next: string;
}

export function maybeView(items: OwnerAction[]): MaybeAnswered | undefined {
  const near = items.slice(0, 5);
  if (near.length === 0) return undefined;
  return {
    items: near.map((item) => ({ id: item.id, what: item.what })),
    next: "The user may have answered this. Read their message. If it says one is done, dropped or put off, call waiting_on_user with that id, the action (done, stop or snooze) and their words in said, and leave its reminder out of your reply. If it does not, change nothing.",
  };
}

/** What a stopped mission waits for, as an id. The run changes when it is resumed, so it is not part of it. */
export const missionNeed = (mission: Pick<ActiveMission, "project" | "started_at">) => `mission:${mission.project}:${mission.started_at}`;

/** Everything in a project that waits on the user: asks on the ledger, and a mission that stopped for them. */
async function waitingIn(store: Store, userId: string, project?: string): Promise<Map<string, WaitingAsk[]>> {
  const found = new Map<string, WaitingAsk[]>();
  const add = (scope: string, ask: WaitingAsk) => found.set(scope, [...(found.get(scope) ?? []), ask]);
  for (const ask of await openAsks(store, userId, project)) {
    if (ask.state === "waiting") add(ask.project, { id: ask.id, what: ask.note ?? ask.text, why: ask.text, changed_at: ask.changed_at ?? ask.last_said_at });
  }
  for (const mission of await activeMissions(store, userId)) {
    if (mission.needs_user && !mission.needs_user.unsaid && (project === undefined || mission.project === project)) {
      add(mission.project, { id: missionNeed(mission), what: mission.needs_user.what, changed_at: mission.needs_user.at });
    }
  }
  return found;
}

const NEXT: Record<OwnerAnswer["as"], string> = {
  done: "The user did their part. Check that it took, then carry on with what it held up.",
  stopped: "The user dropped it. Do not bring it up again.",
  later: "The user will do it later. Leave it out of this reply. Tact brings it back when the time is up.",
};

/**
 * One set of reads for one step: the lists are fetched together the first time, and a write is read back fresh.
 * Every start passes through here, and each read is a trip to the database.
 */
function readOnce(store: Store): Store {
  const seen = new Map<string, ReturnType<Store["cacheGet"]>>();
  return new Proxy(store, {
    get(target, name) {
      if (name === "cacheGet") {
        return async (key: string) => {
          if (!seen.has(key)) seen.set(key, target.cacheGet(key));
          return structuredClone(await seen.get(key)!);
        };
      }
      if (name === "cacheSet") {
        return (entry: Parameters<Store["cacheSet"]>[0]) => {
          seen.delete(entry.key);
          return target.cacheSet(entry);
        };
      }
      const value: unknown = Reflect.get(target, name, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

const fetchAll = (store: Store, userId: string, now: Date) => Promise.all([allOwnerActions(store, userId, now), openAsks(store, userId), activeMissions(store, userId)]);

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

/** Read the user's message for an answer to something that waits on them. Only a message that is nothing but the answer is acted on. */
export async function hearOwner(real: Store, userId: string, project: string, request: string, now: Date): Promise<Heard> {
  const store = readOnce(real);
  await fetchAll(store, userId, now);
  const within = shownIn(project);
  // An ask may have been marked waiting since the last reply, by open_asks or a mission step.
  const waiting = await waitingIn(store, userId, project === "global" ? undefined : project);
  // And one that was finished since must not take the answer meant for another.
  const linked = (await allOwnerActions(store, userId, now)).filter((item) => within(item) && item.asks).map((item) => item.project);
  for (const scope of new Set([...waiting.keys(), ...linked])) {
    if (scope !== "global" || waiting.has(scope)) await syncOwnerActions(store, userId, scope, waiting.get(scope) ?? [], { now });
  }
  const items = (await allOwnerActions(store, userId, now)).filter(within);
  const open = (await openOwnerActions(store, userId, project, now)).filter(within);
  const snoozed = items.filter((item) => item.state === "snoozed");
  // What was put off is still answered: "I approved it" before the reminder is back.
  const reply = ownerReply(request, open) ?? ownerReply(request, snoozed);
  if (!reply || reply.guess) return { answered: [], onlyAnswer: false, maybe: mayAnswer(request, [...open, ...snoozed]) };
  const changed = await applyOwnerReply(store, userId, reply, now, within);
  const answered: OwnerAnswer[] = [];
  for (const [ids, as] of [[changed.done, "done"], [changed.stopped, "stopped"], [changed.snoozed, "later"]] as const) {
    const hit = items.filter((item) => ids.includes(item.id));
    answered.push(...hit.map((item) => ({ what: item.what, as, next: NEXT[as] })));
    if (as !== "later") await settle(store, userId, hit, as, reply.said, now);
  }
  return { answered, onlyAnswer: answered.length > 0, maybe: [] };
}

/** Bring the reminders in line with what waits on the user, and return the line to end this reply with. `unkept` counts asks no reminder could hold. */
export async function followUp(real: Store, userId: string, project: string, now: Date, options: { run?: string } = {}): Promise<{ remind?: Remind; unkept: number; quiet: Quiet }> {
  const store = readOnce(real);
  await fetchAll(store, userId, now);
  const waiting = (await waitingIn(store, userId, project)).get(project) ?? [];
  const unkept = await syncOwnerActions(store, userId, project, waiting, { ...(options.run ? { run: options.run } : {}), now });
  const reminder = await remindOwner(store, userId, project, now, shownIn(project));
  return { ...(reminder ? { remind: { say: reminder.say, rule: reminder.rule } } : {}), unkept: unkept.length, quiet: await quietAsks(store, userId, now) };
}

/** Whether an ask is left out of what the user is shown. */
export type Quiet = (ask: Pick<Ask, "id" | "state">) => boolean;

/** The asks to leave out of every list for now: the user did it, said later, or said stop. */
export async function quietAsks(store: Store, userId: string, now: Date): Promise<Quiet> {
  const items = await allOwnerActions(store, userId, now);
  const loud = new Set(items.filter((item) => item.state === "open").flatMap((item) => item.asks ?? []));
  const quiet = new Set(items.filter((item) => item.state !== "open").flatMap((item) => item.asks ?? []));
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
