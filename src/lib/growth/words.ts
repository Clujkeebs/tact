import { INVITE } from "./offer";

/** The words the offer uses, in one place, so the page, the dashboard, the agent and the owner's preview say the same. */
export const OFFER_LINE = `Give a friend ${INVITE.friendDays} days of Pro. When they really use it, you get ${INVITE.rewardDays} days too.`;
export const REALLY_USE = `${INVITE.tasks} different finished tasks on ${INVITE.days} different days, within ${INVITE.withinDays} days of joining`;

export interface ShareMessage {
  id: "x" | "discord" | "slack" | "email";
  label: string;
  subject?: string;
  text: string;
}

/** Ready messages, each saying that the sender gets something for it. The user edits and sends them. Tact never does. */
export function shareMessages(link: string): ShareMessage[] {
  const gift = `This link gives you ${INVITE.friendDays} days of Pro, no card.`;
  const told = `I get ${INVITE.rewardDays} free days if you use it.`;
  return [
    { id: "x", label: "X", text: `My coding agent kept repeating mistakes I had already corrected. Tact gives it my corrections before each task.\n\n${gift} ${told}\n\n${link}` },
    { id: "discord", label: "Discord", text: `If your coding agent keeps making a mistake you already corrected: I use Tact for that. It works with Claude Code, Cursor and other MCP clients. ${gift} (${told})\n${link}` },
    { id: "slack", label: "Slack", text: `For anyone using Claude Code or Cursor: Tact keeps your corrections and hands them to the agent before the next task. ${gift} ${told}\n${link}` },
    {
      id: "email",
      label: "Email",
      subject: `${INVITE.friendDays} days of Tact Pro`,
      text: `Hi,\n\nI use Tact with my coding agent. When I correct the agent, Tact keeps the correction and gives it back before the next task, so I do not have to say it twice.\n\n${gift} After that it goes back to the free plan by itself.\n\n${link}\n\n${told}`,
    },
  ];
}

/** A finish worth telling a friend about: checked work that had an earlier lesson in front of it, and nothing went wrong. */
export interface FinishMoment {
  outcome: string;
  verified: boolean;
  /** Lessons from earlier runs that start gave this one. */
  lessons: number;
  problems: number;
}
export const isGoodMoment = (moment: FinishMoment): boolean => moment.outcome === "done" && moment.verified && moment.lessons > 0 && moment.problems === 0;

/** What stops the line for good. Said back to the user in the line itself. */
export const STOP_WORDS = "no invite notes";

/** The one line for a finish reply, or null. `lastAt` is when it was last said. */
export function inviteLine(input: { open: boolean; moment: FinishMoment; stopped: boolean; lastAt?: string | null; link: string; now: Date }): string | null {
  const { open, moment, stopped, lastAt, link, now } = input;
  if (!open || stopped || !isGoodMoment(moment)) return null;
  if (lastAt && Date.parse(lastAt) + INVITE.mentionEveryDays * 86_400_000 > now.getTime()) return null;
  return `Tact had an earlier lesson ready for this one, and nothing went wrong. A friend gets ${INVITE.friendDays} days of Pro with your link, and you get ${INVITE.rewardDays} once they really use it: ${link} (say '${STOP_WORDS}' and this never comes back)`;
}

const STOPS = new RegExp(
  [
    /^\W*(?:please |(?:the )?user (?:said|says|asked for|asked to|asked|wants to|wants)\W+)?/,
    /(?:no more|no|stop|never|without|turn off|disable|do not|don['’]?t) /,
    /(?:(?:show|say|add|send|give|mention|want|put|see|get|showing|saying|adding|sending|giving|mentioning|me|us|the|any|more|those|these|your|tact(?:['’]s)?) )*/,
    /invite (?:note|line|message)s?/,
    /(?: (?:again|anymore|any more|ever|for good|from tact|now|please|thanks|in replies|in your replies)|,)*\W*$/,
  ]
    .map((part) => part.source)
    .join(""),
  "i",
);

/** The user asked for the line to stop. That has to be all they said: a rule or a task about somebody's own invite messages is left alone. */
export const stopsInvites = (text: string): boolean => STOPS.test(text.trim().replace(/\s+/g, " "));
