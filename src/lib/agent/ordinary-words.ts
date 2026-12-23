import { SKILLS } from "./skills";

let WORDS: Map<string, number> | undefined;
/** Words said as themselves in Tact's own library, which is the plain text at hand. */
function known(): Map<string, number> {
  if (WORDS) return WORDS;
  WORDS = new Map();
  for (const skill of SKILLS) {
    // Lower case only: "Vercel" is a name, "strip" is a word.
    for (const word of new Set(`${skill.when} ${skill.steps.join(" ")}`.match(/(?<![\p{L}\p{N}])\p{Ll}[\p{Ll}']+(?![\p{L}\p{N}])/gu) ?? [])) WORDS.set(word, (WORDS.get(word) ?? 0) + 1);
  }
  return WORDS;
}

/** Whether words are likely to be meant as written: one everyday word, or a phrase people do say. */
export function isOrdinary(text: string): boolean {
  const words = text.toLowerCase().split(/\s+/);
  if (words.length === 1) return (known().get(words[0]) ?? 0) >= 2;
  if (!words.every((word) => (known().get(word) ?? 0) >= 2)) return false;
  const phrase = new RegExp(`(?<![\\p{L}\\p{N}])${words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+")}(?![\\p{L}\\p{N}])`, "iu");
  return SKILLS.some((skill) => phrase.test(`${skill.when} ${skill.steps.join(" ")}`));
}
