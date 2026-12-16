import { isTrap, lessonRate, type Memory } from "./memory";
import { keyNumbers, userVocab } from "./intake";

/**
 * "Tune Tact for this place": what Tact has learned about how this user works,
 * for one place. A place is the user as a whole, one project, or one client
 * (the app the agent runs in, such as claude-code or a scheduled Duet task).
 *
 * Everything here is read from the user's own runs and memories: nothing is
 * guessed. Every line that came from a memory carries its id, so the user can
 * correct it (remember: the newer wording wins) or drop it (forget with the id).
 */

interface RunLike {
  id: string;
  goal: string;
  kind: string;
  scope: string;
  client?: string;
  started_at: string;
  finished_at?: string;
  outcome?: string;
  skills: string[];
}

export interface ProfileLine {
  id: string;
  text: string;
}

export interface Profile {
  place: { level: "you" | "project" | "client"; name: string };
  runs: { total: number; finished: number; done: number; open: number; last_active?: string };
  /** The kinds of work done here, most first, with their share of runs. */
  work: { kind: string; share: string }[];
  /** Skills reported on finished runs here: the ones on done runs, and the ones on failed runs. */
  skills: { worked: string[]; failed: string[] };
  rules: ProfileLine[];
  preferences: ProfileLine[];
  vocabulary: { phrase: string; means: string }[];
  key_numbers: { name: string; value?: string }[];
  traps: ProfileLine[];
  /** Lessons that came before verified runs, best first. */
  lessons_that_helped: ProfileLine[];
  /** At most five lines: what was saved here in the last seven days. */
  learned_this_week: string[];
  /** Rules or preferences that have not come up in a request or been saved again for 30 days. */
  maybe_stale: ProfileLine[];
  edit: string;
}

const WEEK = 7 * 24 * 60 * 60 * 1000;
const STALE = 30 * 24 * 60 * 60 * 1000;
const line = (memory: Memory): ProfileLine => ({ id: memory.id, text: memory.text });
const pct = (part: number, whole: number) => `${Math.round((part / Math.max(1, whole)) * 100)}%`;

/** Which place a start request asks to tune, from its words: "tune Tact for acme", "work better in tact". */
const TUNE = /\b(?:tune|personali[sz]e|calibrate)\b[^.?!]*\b(?:tact|yourself|it|this)\b|\bwork better (?:in|on|for|with)\b|\btune\b.*\b(?:for|to)\b.*\b(?:this )?(?:place|project|client|me)\b|\bwhat (?:do you|does tact) know about (?:me|this)\b|\bmy profile\b/i;

export function isTune(request: string): boolean {
  return TUNE.test(request);
}

export function buildProfile(
  runs: RunLike[],
  memories: Memory[],
  place: { level: "you" | "project" | "client"; name: string },
  now: Date,
): Profile {
  const here = runs.filter((run) =>
    place.level === "you" ? true : place.level === "project" ? run.scope === place.name : run.client === place.name,
  );
  const mine = memories.filter((memory) =>
    place.level === "project" ? memory.scope === place.name || (memory.scope === "global" && memory.kind !== "lesson") : true,
  );
  const finished = here.filter((run) => run.finished_at);
  const done = finished.filter((run) => run.outcome === "done");

  const kinds = new Map<string, number>();
  for (const run of here) kinds.set(run.kind, (kinds.get(run.kind) ?? 0) + 1);
  const work = [...kinds.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([kind, count]) => ({ kind, share: pct(count, here.length) }));

  const tally = (outcome: string) => {
    const counts = new Map<string, number>();
    for (const run of finished.filter((entry) => entry.outcome === outcome)) for (const skill of run.skills) counts.set(skill, (counts.get(skill) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([skill]) => skill);
  };

  // A rule is stale when nothing has touched its words for two months: no request, no newer memory.
  const recent = here.filter((run) => now.getTime() - Date.parse(run.started_at) < STALE).map((run) => run.goal.toLowerCase());
  const stale = mine.filter((memory) => {
    if (memory.kind !== "rule" && memory.kind !== "preference") return false;
    const age = now.getTime() - Date.parse(memory.updated_at ?? memory.created_at);
    if (age < STALE) return false;
    const words = memory.text.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 4);
    return !recent.some((goal) => words.some((word) => goal.includes(word)));
  });

  const week = mine
    .filter((memory) => now.getTime() - Date.parse(memory.updated_at ?? memory.created_at) < WEEK)
    .slice(0, 5)
    .map((memory) => `${memory.kind}: ${memory.text}`);

  return {
    place,
    runs: {
      total: here.length,
      finished: finished.length,
      done: done.length,
      open: here.length - finished.length,
      ...(here[0] ? { last_active: here.reduce((last, run) => (run.started_at > last ? run.started_at : last), here[0].started_at) } : {}),
    },
    work,
    skills: { worked: tally("done"), failed: tally("failed") },
    rules: mine.filter((memory) => memory.kind === "rule").map(line),
    preferences: mine.filter((memory) => memory.kind === "preference").slice(0, 12).map(line),
    vocabulary: userVocab(mine),
    key_numbers: place.level === "project" ? keyNumbers(memories, place.name) : [],
    traps: mine.filter(isTrap).map(line),
    lessons_that_helped: mine
      .filter((memory) => memory.kind === "lesson" && (memory.helped ?? 0) > 0)
      .sort((a, b) => lessonRate(b) - lessonRate(a))
      .slice(0, 5)
      .map(line),
    learned_this_week: week,
    maybe_stale: stale.map(line),
    edit: "Show this to the user. To correct a line, call remember with the new wording (the newer one replaces the old). To drop one, call forget with its id. To add a word of theirs, remember '\"<phrase>\" means <what they mean>'.",
  };
}

/** One sentence for a report: what Tact knows about this place, with real counts only. */
export function profileSummary(profile: Profile): string {
  const parts = [
    `${profile.runs.total} runs here (${profile.runs.done} done, ${profile.runs.open} open)`,
    profile.work[0] ? `mostly ${profile.work[0].kind} (${profile.work[0].share})` : "",
    `${profile.rules.length} rules, ${profile.preferences.length} preferences`,
    profile.vocabulary.length > 0 ? `${profile.vocabulary.length} words of their own` : "",
    profile.traps.length > 0 ? `${profile.traps.length} known traps` : "",
    profile.maybe_stale.length > 0 ? `${profile.maybe_stale.length} rules to check are still wanted` : "",
  ].filter(Boolean);
  return `${parts.join("; ")}.`;
}
