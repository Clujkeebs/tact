/**
 * Proof that looks like proof.
 *
 * A step, an ask or a run closes on evidence shaped like a check that ran:
 * what was run or looked at, and what came back. "It works fine now" is a
 * claim, "should be fixed" is a hope, "updated the pricing page" says what was
 * changed and not what was checked, and "no tests found" is a check that never
 * ran. None of them closes anything.
 *
 * A word-pattern check, so it is deterministic: the same line always gets the
 * same answer, and the refusal says which rule fired and how to fix the line.
 * It is deliberately narrow. A line that describes the state of the work
 * ("six drafts are in the shared folder and nothing was scheduled") passes:
 * the aim is to stop empty claims, not to demand a test suite from work that
 * has none.
 */

export type ProofFlaw = "empty" | "claim" | "hedged" | "work_report" | "did_not_run";

export interface ProofProblem {
  flaw: ProofFlaw;
  /** What is wrong with the line, as one short sentence. */
  why: string;
}

/** What to send instead. Callers add it once per reply, not once per refused line. */
export const PROOF_HOW =
  'Send the check you ran or what you looked at, and what came back: a count, pass or fail, a status code, or the exact words you saw in quotes. For example "npm test: 42 passed, 0 failed" or "opened /pricing: the heading reads \'Plans\'". If no check could run, say so instead of calling it done.';

/** What a check gives back: a number, pass or fail, a status, or the words that were seen. */
const RESULT =
  /\d|\b(?:pass(?:ed|es|ing)?|fail(?:ed|s|ing|ures?)?|succe(?:ss|eded|eds)|errors?|exit(?:ed)?|http|status|green|red|true|false|grade [a-f]|no (?:errors?|failures?|warnings?|output|diff|changes?|findings?|regressions?)|nothing (?:printed|returned|changed|failed)|printed nothing|clean)\b|"[^"]{2,}"|'[^']{3,}'|`[^`]{2,}`|\u201c[^\u201d]{2,}\u201d/i;

/** A result nobody can hope into being: a number, or the words that were seen. */
const HARD_RESULT = /\d|"[^"]{2,}"|'[^']{3,}'|`[^`]{2,}`|\u201c[^\u201d]{2,}\u201d/;

/** Verbs that report what came back or how things stand, as opposed to what was done or believed. */
const OBSERVED =
  /\b(?:return(?:s|ed)?|print(?:s|ed)?|show(?:s|ed|ing)?|display(?:s|ed)?|render(?:s|ed)?|reads?|says?|said|list(?:s|ed)?|contain(?:s|ed)?|include(?:s|d)?|match(?:es|ed)?|found|saw|seen|received|got|gave|answer(?:s|ed)?|respond(?:s|ed)?|repl(?:ies|ied)|approv(?:es|ed)|confirm(?:s|ed)|redirect(?:s|ed)?|exists?|resolv(?:es|ed)|sent|arrived|landed|accept(?:s|ed)|reject(?:s|ed)|refus(?:es|ed)|has|have|comes?|came|(?:is|are|was|were)(?! (?:now |all |fully |finally |also |still )?(?:working|fixed|done|fine|good|ok|okay|complete|completed|finished|resolved|solved|ready|correct|right|great|perfect|live|sorted|handled|addressed)\b))\b/i;

/** Words that hope rather than report. */
const HEDGE = /\b(?:should|probably|presumably|hopefully|likely|i think|i believe|i guess|i assume|seems?|seemed|appears? to|looks like it|might|may have|ought to|in theory|as far as i can tell)\b/i;

/** A check that never ran. */
const DID_NOT_RUN = new RegExp(
  [
    String.raw`\bcommand not found\b`,
    String.raw`\bno such file\b`,
    String.raw`\bno tests? (?:ran|found|run|collected|matched|were (?:run|found|collected))\b`,
    String.raw`\b(?:ran|found|collected|executed|matched) 0 (?:tests?|specs?|items?|checks?)\b`,
    String.raw`\b0 (?:tests?|specs?|items?) (?:ran|run|found|collected|executed|matched)\b`,
    String.raw`\b(?:did(?: not|n't)|could(?: not|n't)|cannot|can't|unable to|was(?: not|n't) able to) (?:run|execute|start|test|check|verify|build)\b`,
    String.raw`\bnot (?:tested|checked|verified)\b`,
    String.raw`\buntested\b`,
    String.raw`\bskipped (?:the )?(?:tests?|checks?|build)\b`,
    String.raw`\btimed out before\b`,
  ].join("|"),
  "i",
);

/** Verbs that say what was changed. On their own they report work, not a check. */
const WORK =
  /\b(?:implemented|added|updated|refactored|rewrote|rewritten|wrote|written|changed|created|built|fixed|removed|deleted|cleaned|moved|renamed|installed|configured|deployed|pushed|merged|shipped|made|edited|tweaked|adjusted|improved|optimi[sz]ed|migrated|upgraded|patched|wired|hooked|set up)\b/gi;

/** The phrases a claim is made with. Beside a result they are fine; alone they report no check. */
const CLAIM_PHRASE =
  /\b(?:works?(?: fine| now| again| correctly| properly| well| as expected)?|(?:is|are) (?:now |all |fully |finally )?(?:working|fixed|done|resolved|solved|sorted)|all good|all set|good to go|looks? (?:good|right|fine|correct|great))\b/i;

/** Words a claim is made of. A line with nothing else in it reports no check. */
const CLAIM_WORD =
  /^(?:it|its|it's|this|that|these|those|everything|all|the|a|an|is|are|was|were|be|been|has|have|had|now|just|so|and|also|then|too|really|very|pretty|quite|totally|fully|completely|done|works?|working|worked|fixed|ok|okay|yes|yep|complete|completed|finished|tested|verified|checked|confirmed|shipped|deployed|merged|pushed|live|passing|good|fine|great|perfect|correct|correctly|properly|right|well|ready|set|looks?|to|me|as|expected|should|probably|think|i|we|believe|seems?|again|here|there|job|step|task|change|changes|fix|feature|code|page|work|implemented|added|updated|built|created|made|resolved|solved|handled|addressed|sorted|in|on|of|for|with|up|out|no|problems?|issues?)$/i;

const squeeze = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * Why a line does not count as proof, or null when it does.
 * `min` is the fewest characters a real check and its result can take.
 */
export function proofProblem(raw: string | undefined | null, min = 8): ProofProblem | null {
  const text = squeeze(raw ?? "");
  if (text.length < min) {
    return { flaw: "empty", why: text ? `"${text}" is too short to name a check and its result.` : "No proof was sent." };
  }
  if (DID_NOT_RUN.test(text)) {
    return { flaw: "did_not_run", why: "That line says the check did not run, so it proves nothing." };
  }
  const result = RESULT.test(text);
  // "Should be passing" has a result word in it and is still a hope.
  if (HEDGE.test(text) && !HARD_RESULT.test(text)) {
    return { flaw: "hedged", why: "That line says what you expect, not what a check returned." };
  }
  // A number beside nothing but claim words ("100% done") is still a claim: a check has a name.
  const words = text.toLowerCase().split(/[^a-z0-9']+/).filter(Boolean);
  if (words.every((word) => /^\d+$/.test(word) || CLAIM_WORD.test(word.replace(/'+$/, "")))) {
    return { flaw: "claim", why: "That line is a claim, with no check and no result in it." };
  }
  if (result) return null;
  const seen = OBSERVED.test(text.replace(WORK, " "));
  // "Updated the pricing page copy" says what changed. Proof says what was seen afterwards.
  if (text.search(WORK) >= 0 && !seen) {
    return { flaw: "work_report", why: "That line says what you changed, not what you checked." };
  }
  // "The login flow works now" names the thing and still reports no check.
  if (CLAIM_PHRASE.test(text) && !seen) {
    return { flaw: "claim", why: "That line is a claim, with no check and no result in it." };
  }
  return null;
}
