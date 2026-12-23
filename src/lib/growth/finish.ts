import { ensureReferralCode, referralCodeFor } from "../referrals";
import type { Store } from "../store/types";
import { noteTask, setMentions, takeMention } from "./account";
import { growthOpen, growthState } from "./offer";
import { inviteLine, isGoodMoment, stopsInvites, type FinishMoment } from "./words";

export const INVITES_STOPPED = "Invite notes are off for good. Tell the user in one short sentence. They can turn them on again on the dashboard. If they meant messages in their own project, call start again and name the project in the request.";

/** Turn the agent's invite line off for good when the user asked for that. False, and nothing read, while the offer is off. */
export async function stoppedInvites(store: Store, userId: string, text: string): Promise<boolean> {
  return growthState() !== "off" && stopsInvites(text) && setMentions(store, userId, false);
}

/**
 * After a recorded finish: count the task toward the invite this account came with, and return the one line about
 * its own link when this is a good moment for it. Null while the offer is off, and an error never touches the finish.
 */
export async function inviteAfterFinish(
  store: Store,
  userId: string,
  run: FinishMoment & { goal: string; project: string; crowded: boolean },
  options: { appUrl: string; now: Date },
): Promise<string | null> {
  const { now } = options;
  if (growthState(now) === "off") return null;
  try {
    if (run.outcome === "done") await noteTask(store, userId, run, now);
    const link = `${options.appUrl.replace(/\/+$/, "")}/r/${referralCodeFor(userId)}`;
    // A reply that already ends with something the user owes waits for the next good moment.
    if (run.crowded || !isGoodMoment(run) || !(await takeMention(store, userId, now))) return null;
    await ensureReferralCode(store, userId);
    return inviteLine({ open: growthOpen(now), moment: run, stopped: false, link, now });
  } catch (error) {
    console.warn("[tact] invite line skipped", error);
    return null;
  }
}
