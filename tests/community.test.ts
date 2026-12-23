import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { expect, it } from "vitest";

it.each(["workflow", "bug", "reference"])("keeps the %s issue form public and contributor-reviewed", slug => {
  const url = "https://github.com/Clujkeebs/tact/issues/new?template=" + slug + ".yml";
  expect(readFileSync("CONTRIBUTING.md", "utf8")).toContain(url);
  const form = parse(readFileSync(".github/ISSUE_TEMPLATE/" + slug + ".yml", "utf8"));
  expect(Object.keys(form).sort()).toEqual(["body", "description", "name"]);
  const [notice, ...fields] = form.body;
  expect(notice.attributes.value).toContain("Public issue");
  expect(notice.attributes.value).toContain("SECURITY.md");
  const review = fields.pop();
  expect(fields.map((field: { id: string }) => field.id)).toEqual(slug === "reference" ? ["source", "observation", "rights"] : ["outcome", "steps", "evidence", "permissions", "stop"]);
  for (const field of fields) {
    expect(["textarea", "input"]).toContain(field.type);
    expect(field.validations.required).toBe(true);
    expect(field.attributes).not.toHaveProperty("value");
  }
  expect(review).toMatchObject({ type: "checkboxes", attributes: { options: [{ required: true }] } });
  expect(review.attributes.options[0].label).toContain(slug === "reference" ? "original notes" : "synthetic examples");
});
