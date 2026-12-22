/**
 * The /mission command.
 *
 * A request that opens with "/mission" is a command to Tact, not a sentence
 * to read: "/mission <goal>" always opens a mission, a bare "/mission"
 * picks the saved one back up, and "/mission status" and "/mission stop"
 * report on it or drop it.
 *
 * A mission token is stateless, so the newest one per project is kept here:
 * that is what lets a new session, or one whose context was compacted, carry
 * on from the right step with nothing but "/mission".
 */
import type { Store } from "../store/types";

export type MissionCommand =
  | { action: "start"; goal: string }
  | { action: "resume" | "status" | "stop" };

/**
 * "/mission", "/tact:mission" and "Tact, /mission", at the start of the request only.
 * "/goal" is the same command: a mission is a goal the agent works until it holds.
 */
const COMMAND = /^\s*(?:tact[,:]?\s+)?\/(?:tact:)?(?:mission|goal)\b[:\s]*([\s\S]*)$/i;
const STATUS = /^(?:status|progress|where(?: are we| is it)?|show|list|\?)$/;
const STOP = /^(?:stop|cancel|clear|drop|abort|end|quit|reset)$/;
const RESUME = /^(?:resume|continue|go|next|keep going|carry on)$/;

/** The command a request opens with, or null when it is an ordinary request. A "/mission" later in a sentence is only a name. */
export function missionCommand(request: string): MissionCommand | null {
  const match = COMMAND.exec(request);
  if (!match) return null;
  const rest = match[1].trim();
  const word = rest.toLowerCase().replace(/[.!]+$/, "");
  if (STATUS.test(word)) return { action: "status" };
  if (STOP.test(word)) return { action: "stop" };
  if (rest.length < 3 || RESUME.test(word)) return { action: "resume" };
  return { action: "start", goal: rest };
}

export interface ActiveMission {
  project: string;
  goal: string;
  kind: string;
  /** The current token: replaced each time next_step moves the mission. */
  token: string;
  /** The run that opened it, so the board and the mission can be matched. */
  run?: string;
  /** The asks of a mission with one step per job, in full: the token keeps a shortened copy. */
  jobs?: string[];
  started_at: string;
  updated_at: string;
}

const TTL_SECONDS = 60 * 60 * 24 * 30;
/** One mission per project, and no more projects than this. */
export const MAX_ACTIVE_MISSIONS = 12;
const key = (userId: string) => `mission:v1:${userId}`;

export async function activeMissions(store: Store, userId: string): Promise<ActiveMission[]> {
  const entry = await store.cacheGet(key(userId));
  return Array.isArray(entry?.output) ? [...(entry.output as ActiveMission[])] : [];
}

async function write(store: Store, userId: string, list: ActiveMission[]) {
  await store.cacheSet({ key: key(userId), tool: "mission", output: list.slice(0, MAX_ACTIVE_MISSIONS), ttlSeconds: TTL_SECONDS });
}

/** The mission "/mission" means: the one saved for this project, or with no project named, the newest anywhere. */
export function pickMission(list: ActiveMission[], project?: string): ActiveMission | undefined {
  return project && project !== "global" ? list.find((entry) => entry.project === project) : list[0];
}

/** Keep a newly opened mission as the one "/mission" resumes in its project. */
export async function trackMission(store: Store, userId: string, mission: Omit<ActiveMission, "started_at" | "updated_at">, now = new Date()) {
  const stamp = now.toISOString();
  const rest = (await activeMissions(store, userId)).filter((entry) => entry.project !== mission.project);
  await write(store, userId, [{ ...mission, started_at: stamp, updated_at: stamp }, ...rest]);
}

/** next_step moved a mission: swap the saved token for the new one, or drop the mission once it is complete. True when one was saved. */
export async function advanceMission(store: Store, userId: string, from: string, to: string, complete: boolean, now = new Date()): Promise<boolean> {
  if (from === to && !complete) return false;
  const list = await activeMissions(store, userId);
  const index = list.findIndex((entry) => entry.token === from);
  if (index === -1) return false;
  if (complete) list.splice(index, 1);
  else list[index] = { ...list[index], token: to, updated_at: now.toISOString() };
  await write(store, userId, list);
  return true;
}

/** A resumed mission carries on in a new run: the saved copy follows it, so its asks are settled against the run that is live. */
export async function rebindMission(store: Store, userId: string, token: string, run: string, now = new Date()): Promise<boolean> {
  const list = await activeMissions(store, userId);
  const index = list.findIndex((entry) => entry.token === token);
  if (index === -1 || list[index].run === run) return false;
  list[index] = { ...list[index], run, updated_at: now.toISOString() };
  await write(store, userId, list);
  return true;
}

/** "/mission stop": forget the saved mission. Returns the one dropped, if any. */
export async function dropMission(store: Store, userId: string, project?: string): Promise<ActiveMission | undefined> {
  const list = await activeMissions(store, userId);
  const found = pickMission(list, project);
  if (found) await write(store, userId, list.filter((entry) => entry !== found));
  return found;
}

/** Remove every saved mission for an account (called on account deletion). */
export async function clearMissions(store: Store, userId: string): Promise<number> {
  const list = await activeMissions(store, userId);
  if (list.length > 0) await store.cacheSet({ key: key(userId), tool: "mission", output: [], ttlSeconds: 1 });
  return list.length;
}
