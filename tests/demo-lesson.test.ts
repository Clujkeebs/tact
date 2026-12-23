import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import saved from "@/data/demo-lesson.generated.json";
import { LessonLoop, type LessonLoopData } from "../src/components/lesson-loop";
import { buildDemoLesson, DEMO_LESSON_FILE } from "../scripts/demo-lesson";

/**
 * The top of the home page says Tact hands a past mistake back on the next task
 * of that kind. The saved file must equal a fresh run of start and finish, the
 * lesson must come from the first run and nowhere else, and the page must print
 * it as returned.
 */

const REBUILD = "Run `npx tsx scripts/demo-lesson.ts` to rebuild the file.";
const demo = saved as LessonLoopData & Awaited<ReturnType<typeof buildDemoLesson>>;
const textOf = (html: string) =>
  html.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

describe("the lesson on the home page", () => {
  it("is what start and finish return today", async () => {
    const fresh = await buildDemoLesson();
    expect(saved, REBUILD).toEqual(fresh);
    expect(readFileSync(join(process.cwd(), DEMO_LESSON_FILE), "utf8"), REBUILD).toBe(`${JSON.stringify(fresh, null, 2)}\n`);
  });

  it("comes from the reported mistake, and only reaches work it fits", () => {
    const lesson = demo.finish.learned[0].text;
    const [problem] = demo.report.problems;
    for (const part of [problem.what, problem.cause, problem.fix]) expect(lesson).toContain(part);
    expect(demo.second.request).not.toBe(demo.first.request);
    expect(demo.second.know.lessons).toEqual([lesson]);
    // The same request without the first run, and an unrelated request after it, get nothing.
    expect(demo.first.know.lessons ?? []).toEqual([]);
    expect(demo.without.request).toBe(demo.second.request);
    expect(demo.without.know.lessons ?? []).toEqual([]);
    expect(demo.unrelated.know.lessons ?? []).toEqual([]);
  });

  it("prints both tasks and the returned lesson, with nothing to click", () => {
    const html = renderToStaticMarkup(React.createElement(LessonLoop));
    const text = textOf(html);
    expect(text).toContain(demo.first.request);
    expect(text).toContain(demo.second.request);
    expect(text).toContain(`${demo.days} days later`);
    expect(textOf(/<mark[^>]*>(.*?)<\/mark>/.exec(html)![1])).toBe(demo.second.know.lessons![0]);
    expect(html).not.toMatch(/<(button|a|input|details)\b/);
    expect(text).not.toMatch(/[\u2013\u2014]/);
  });

  it("draws nothing when start did not return what finish kept", () => {
    const forgot = { ...demo, second: { ...demo.second, know: {} } };
    expect(renderToStaticMarkup(React.createElement(LessonLoop, { demo: forgot }))).toBe("");
  });
});
