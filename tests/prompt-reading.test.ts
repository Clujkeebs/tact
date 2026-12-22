import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PromptPreview } from "../src/components/prompt-preview";
import { addedByTact, askSpans, type Optimized, PromptPaper, readingOf, VOICE_NOTE, wordCount } from "../src/components/prompt-reading";
import { MAX_JOBS } from "../src/lib/agent/dictation";
import { optimizePrompt } from "../src/lib/prompts/optimize";

/** The text a visitor reads, without tags and with the entities React writes turned back. */
function textOf(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

const paper = (request: string, copy?: string) =>
  renderToStaticMarkup(React.createElement(PromptPaper, { request, result: optimizePrompt(request), copy }));

describe("the voice note the hero opens on", () => {
  const result = optimizePrompt(VOICE_NOTE);
  const reading = readingOf(result);

  it("reads as five asks, one limit, one line on how to work and one correction", () => {
    expect(reading).toBeDefined();
    expect(reading!.jobs).toHaveLength(5);
    expect(reading!.limits).toHaveLength(1);
    expect(reading!.how).toHaveLength(1);
    expect(reading!.corrected).toHaveLength(1);
    expect(reading!.dropped).toBe(0);
    // Nothing the speaker asked for is left in the talk around the asks.
    expect(reading!.details).toEqual([]);
  });

  it("applies the correction made mid-sentence: the pricing page, not the blog", () => {
    expect(reading!.corrected[0]).toContain("the blog");
    expect(reading!.corrected[0]).toContain("the pricing page");
    expect(reading!.jobs.map(job => job.text).join(" ")).not.toMatch(/blog/i);
    expect(reading!.jobs[1].said).toMatch(/pricing page/);
  });

  it("finds every ask in the words as typed, in order, and marks nothing else", () => {
    const spans = askSpans(VOICE_NOTE, reading!.jobs);
    const marked = spans.map(([start, end]) => VOICE_NOTE.slice(start, end).toLowerCase());
    // Each ask has at least one clause that was said letter for letter.
    for (const job of reading!.jobs) {
      const clauses = job.text.replace(/^Fix: /, "").toLowerCase().split(/[,;]\s+/);
      expect(clauses.some(clause => marked.includes(clause))).toBe(true);
    }
    for (let index = 1; index < spans.length; index++) expect(spans[index][0]).toBeGreaterThanOrEqual(spans[index - 1][1]);
    expect(marked.join(" ")).not.toMatch(/um|you know|sorry|prices|keep going/);
  });
});

describe("marks on the words as typed", () => {
  it("leaves an ask unmarked when its words were rewritten", () => {
    expect(askSpans("The login page is slow, please look into it.", [{ text: "Fix: sign-in takes too long" }])).toEqual([]);
  });

  it("does not mark a single word, which could sit anywhere", () => {
    expect(askSpans("Tests, more tests, and deploy.", [{ text: "Deploy" }])).toEqual([]);
  });

  it("returns ranges that stay inside the text", () => {
    const typed = "First add a FAQ page. Then add a FAQ page again.";
    const spans = askSpans(typed, [{ text: "Add a FAQ page" }, { text: "Add a FAQ page again" }]);
    expect(spans).toEqual([
      [6, 20],
      [27, 47],
    ]);
  });
});

describe("the sheet a long message becomes", () => {
  it("prints every ask whole, numbered in the order said", () => {
    const text = textOf(paper(VOICE_NOTE, "Copy full prompt"));
    const reading = readingOf(optimizePrompt(VOICE_NOTE))!;
    let from = 0;
    reading.jobs.forEach((job, index) => {
      const at = text.indexOf(`${index + 1} ${job.text}`, from);
      expect(at, `job ${index + 1} is printed whole`).toBeGreaterThan(-1);
      from = at;
    });
    expect(text).toContain(`said just before ${reading.jobs[1].said}`);
    expect(text).toContain(reading.limits[0]);
    expect(text).toContain(reading.how[0]);
    expect(text).toContain(reading.corrected[0]);
  });

  it("counts the asks, the limits and the words from the message and the prompt", () => {
    for (const request of [
      VOICE_NOTE,
      "Right, three things for the bakery site today. Add our Saturday market stall to the map. Draft three posts about the cinnamon buns. Translate the home page into Spanish. Never change the logo.",
    ]) {
      const result = optimizePrompt(request);
      const reading = readingOf(result)!;
      const text = textOf(paper(request));
      expect(reading.jobs.length).toBeGreaterThan(1);
      expect(text).toContain(`${reading.jobs.length} asks kept`);
      expect(text).toContain(`${wordCount(request)} words in, ${wordCount(result.prompt)} out`);
      if (reading.limits.length) expect(text).toMatch(new RegExp(`${reading.jobs.length} asks kept, ${reading.limits.length} limits?\\b`));
    }
  });

  it("keeps the full prompt one click away, with a copy button only where it is asked for", () => {
    const result = optimizePrompt(VOICE_NOTE);
    const withCopy = paper(VOICE_NOTE, "Copy full prompt");
    expect(withCopy).toContain("<details");
    expect(textOf(withCopy)).toContain("Show full prompt");
    expect(textOf(withCopy)).toContain(result.prompt.replace(/\s+/g, " "));
    expect(withCopy).toContain(">Copy full prompt<");
    expect(paper(VOICE_NOTE)).not.toContain("<button");
  });

  it("prints the check only when the prompt carries it", () => {
    const brief = optimizePrompt(VOICE_NOTE, "brief");
    expect(brief.prompt).not.toContain(brief.check);
    const html = renderToStaticMarkup(React.createElement(PromptPaper, { request: VOICE_NOTE, result: brief }));
    expect(textOf(html)).not.toContain(brief.check);
    expect(textOf(paper(VOICE_NOTE))).toContain(optimizePrompt(VOICE_NOTE).check);
  });

  it("uses no dash that is not a hyphen", () => {
    expect(paper(VOICE_NOTE, "Copy full prompt")).not.toMatch(/[\u2013\u2014]/);
  });
});

describe("what was said around the asks", () => {
  // A reading written by hand, so this check does not move when the reader learns a new sentence.
  const check = "Compare the result with every numbered job.";
  const result: Optimized = {
    kind: "Task",
    goal: "Do all 3 asks: add a map; draft three posts; translate the home page",
    constraints: [],
    prompt: [
      "Goal: Do all 3 asks below.",
      "Jobs (3, do every one, in this order):",
      "1. Add a map",
      "2. Draft three posts",
      "3. Translate the home page",
      "Also said: The stall is new this year.",
      "Done when: each job has a check that was run.",
      "",
      check,
    ].join("\n"),
    vague: false,
    check,
    jobs: ["Add a map", "Draft three posts", "Translate the home page"],
    reading: {
      jobs: [{ text: "Add a map" }, { text: "Draft three posts" }, { text: "Translate the home page" }],
      limits: [],
      scope: [],
      how: [],
      details: ["The stall is new this year", "The menu page still shows the summer cakes"],
      corrected: [],
      words: [],
      dropped: 0,
      counted: { words: 40, chars: 240 },
    },
  };
  const text = textOf(renderToStaticMarkup(React.createElement(PromptPaper, { request: "a long message", result })));

  it("is shown as passed on only when the prompt carries it", () => {
    expect(text).toContain("Also said The stall is new this year");
    expect(text).not.toContain("Also said The menu page");
  });

  it("is shown as left out when the prompt does not carry it, after everything the agent does get", () => {
    expect(text).toContain("Left out The menu page still shows the summer cakes");
    expect(text.indexOf("Also said")).toBeLessThan(text.indexOf("Check Compare the result"));
    expect(text.indexOf("Check Compare the result")).toBeLessThan(text.indexOf("Left out"));
  });

  it("counts the asks that came after the last job on the list", () => {
    const over = { ...result, reading: { ...result.reading!, dropped: 2 } };
    expect(textOf(renderToStaticMarkup(React.createElement(PromptPaper, { request: "a long message", result: over })))).toContain("2 more asks came after these");
    expect(text).not.toContain("came after these");
  });
});

describe("a short message", () => {
  const SHORT = [
    ["Um, checkout fails when I tap twice on mobile. Keep the Stripe setup unchanged.", "one order per cart"],
    ["Should I use SQLite or Postgres for a local app?", "deciding tradeoff"],
    ["Draft a post for X about our new app. Under 200 characters. No hashtags.", "unpublished"],
  ];

  it("has no reading and shows what Tact adds, as before", () => {
    for (const [request, expected] of SHORT) {
      const result = optimizePrompt(request);
      expect(readingOf(result)).toBeUndefined();
      const text = textOf(paper(request, "Copy full prompt"));
      expect(text).toContain("What Tact adds");
      expect(text).toContain(expected);
      expect(text).toContain(`${result.kind} prompt: ${wordCount(request)} words in, ${wordCount(result.prompt)} out`);
      expect(text).not.toContain("asks kept");
    }
  });

  it("is never cut at the length of the goal when the prompt was rebuilt", () => {
    const short = optimizePrompt(SHORT[0][0]);
    expect(short.prompt.startsWith(short.goal)).toBe(true);
    expect(short.goal + "\n\n" + addedByTact(short)).toBe(short.prompt);
    // The long message is rebuilt: its prompt does not begin with the goal, so nothing is sliced off.
    const long = optimizePrompt(VOICE_NOTE);
    expect(long.prompt.startsWith(long.goal)).toBe(false);
    expect(addedByTact(long)).toBe(long.prompt);
  });

  it("is told where the numbered list starts and stops, with the limit read from the reader", () => {
    expect(MAX_JOBS).toBeGreaterThan(1);
    expect(textOf(paper(SHORT[0][0]))).toContain(`A longer message with several asks becomes a numbered list of up to ${MAX_JOBS} jobs.`);
    expect(textOf(paper(VOICE_NOTE))).not.toContain("A longer message");
  });

  it("an empty box invites the visitor instead of printing a prompt", () => {
    const text = textOf(paper(""));
    expect(text).toContain("Nothing to read yet");
    expect(paper("")).not.toContain("<details");
  });
});

describe("the hero card", () => {
  const html = renderToStaticMarkup(React.createElement(PromptPreview));

  it("opens on the voice note with its asks already listed", () => {
    expect(html).toMatch(/aria-pressed="true"[^>]*>Voice note</);
    expect(html).toContain('aria-label="Try the prompt optimizer"');
    expect(html).toContain('id="home-task"');
    expect(html).toMatch(/<label for="home-task"[^>]*>Your words<\/label>/);
    expect(textOf(html)).toContain("5 asks kept, 1 limit");
    expect(html).toContain(">Quick question<");
  });

  it("labels exactly one control with the words the tests look up", () => {
    // getByLabel matches part of an aria-label, so no other element may carry these words.
    expect(html.match(/aria-label="[^"]*(?:your words|your request)[^"]*"/gi)).toBeNull();
  });
});
