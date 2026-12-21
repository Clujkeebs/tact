/** Review prompts only. Never treat a match, a citation or a suggested test as evidence. */
const academic = {
  tutoring: "Find the learner's sticking point. Model one step, then give a similar practice question and a way to check it.",
  synthesis: "Build a claim-to-source table. Compare methods, agreements and conflicts. Separate findings from your interpretation.",
  writing: "Outline the thesis, support and counterargument. Preserve the writer's voice and distinguish quotation, paraphrase and original analysis.",
  rubric: "Map each supplied criterion to a passage, a gap and a concrete revision. Use only supplied weights. Flag missing criteria instead of guessing a grade.",
};

export function taskReviews(request: string) {
  const reviews: { focus: string; do: string; check: string }[] = [];
  if (/\b(science|scientific|physics|chemistry|biology|astronomy|photosynthesis|oxygen|gravity|ice floats?|mass density|buoyancy|solar eclipse|evaporation|thermodynamics|hypothesis|scientific claims?|lab report|boiling point|sky blue|light scatter\w*)\b/i.test(request)) {
    reviews.push({
      focus: "science",
      do: "State the claim. Identify the evidence type (observation, experiment, model or review) and what it supports. Name a limitation or uncertainty.",
      check: "Check units and assumptions where relevant. Separate correlation from causation and flag claims without evidence.",
    });
  }
  if (/\b(?:one|single|1)[ -]slide (?:lesson|explanation)\b/i.test(request)) {
    reviews.push({
      focus: "lesson",
      do: "Use the topic from the current conversation. Give one slide with a title, one plain-language explanation and a familiar example for the requested age.",
      check: "Keep the original cause accurate. Define unfamiliar words, avoid unsupported details and fit one slide.",
    });
  }
  const modes = {
    tutoring: /\b(tutor(?:ing)?|teach me|homework|practice problems?|quiz me|study guide)\b/i,
    synthesis: /\b(literature review|systematic review|research synthesis|research report|synthesi[sz]e|compare (?:the )?(?:papers|studies|sources))\b/i,
    writing: /\b(academic writing|essays?|thesis|dissertation|term paper|lab report|research paper)\b/i,
    rubric: /\b(rubric|marking scheme|grading criteria)\b/i,
  };
  for (const focus of Object.keys(modes) as (keyof typeof modes)[]) {
    if (!modes[focus].test(request)) continue;
    if (focus === "writing" && modes.rubric.test(request) && !/\b(write|rewrite|draft|revise)\b/i.test(request)) continue;
    reviews.push({
      focus,
      do: academic[focus],
      check: "Trace sourced claims to a consulted work and page or section. Flag missing sources. Never invent citations.",
    });
  }
  if (/\b(engineering|mechanical design|failure modes?|interface constraints?|acceptance test plan|tolerances?|load cases?|sensor interface)\b/i.test(request)) {
    reviews.push({
      focus: "engineering",
      do: "List requirements, units and assumptions. Map interface constraints and operating limits. Consider failure and misuse cases.",
      check: "For each requirement pair an acceptance test with expected and observed results. Mark untested items unverified. Do not claim certification.",
    });
  }
  return reviews;
}
