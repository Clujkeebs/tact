import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const ORIGIN = "http://127.0.0.1:3101";

async function signIn(page: Page, email: string) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  const banner = page.getByRole("region", { name: "Analytics consent" });
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "No thanks" }).click();
  await expect(banner).toBeHidden();

  await page.locator('input[type="email"]').fill(email);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

test("the activation endpoint rejects a request without a session", async ({ request }) => {
  const response = await request.get(`${ORIGIN}/api/activation`);
  expect(response.status()).toBe(401);
  const body = (await response.json()) as { ok: boolean; error: { code: string } };
  expect(body.ok).toBe(false);
  expect(body.error.code).toBe("unauthenticated");
});

const chooserLabel = "Using ChatGPT or a chat without custom MCP?";

test("a new account can copy a manual task without recording a start", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 820, height: 1100 });
  await signIn(page, `manual-${Date.now()}@example.test`);
  const connect = page.getByRole("region", { name: "Connect your agent", exact: true });
  await expect(connect.getByRole("tab", { selected: true })).toHaveText("Claude app");
  const link = connect.getByRole("link", { name: chooserLabel });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "/go?client=chatgpt");
  await link.press("Enter");
  const setup = page.getByRole("region", { name: "Connect your app" });
  await expect(setup.getByRole("combobox")).toHaveValue("chatgpt");
  await setup.getByRole("button", { name: "Use manual handoff" }).press("Enter");
  await expect(setup.getByRole("combobox")).toBeFocused();
  await setup.getByRole("button", { name: "Copy standalone task" }).press("Enter");
  await expect(setup.getByRole("button", { name: "Copied", exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Plan a 15-minute meeting/);
  const status = await page.request.get("/api/activation");
  expect(await status.json()).toMatchObject({ ok: true, activated: false, latest: null });
});

test("a new account goes from connecting a client to its first run without a reload", async ({ page, request }) => {
  const email = `activate-${Date.now()}@example.com`;
  await signIn(page, email);

  await expect(page.getByRole("heading", { name: "Connect your agent" })).toBeVisible();
  // A client that signs in needs no key, so the live check runs from the first
  // paint and the key waits behind a disclosure.
  await expect(page.getByText("Waiting for your agent's first start call…")).toBeVisible();
  await expect(page.getByText(/checks every 4 seconds/)).toBeVisible();
  await expect(page.getByText("No active key yet.")).toBeHidden();
  await expect(page.getByText("First prompt", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy prompt" }).first()).toBeVisible();

  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator("summary").filter({ hasText: "API key for Freebuff, raw requests and other apps without sign-in" }).click();
  await expect(page.getByText("No active key yet.")).toBeVisible();
  await page.getByRole("button", { name: "Create API key" }).click();
  // Wait for the key itself: reading the text of a node that is not there yet would return nothing.
  await expect(page.locator("p.break-all").first()).toHaveText(/^tct_live_[A-Za-z0-9_-]+$/);
  const key = (await page.locator("p.break-all").first().textContent())?.trim() ?? "";
  expect(key).toMatch(/^tct_live_[A-Za-z0-9_-]+$/);
  // The key appears without a navigation, so focus lands on its copy action.
  await expect(page.getByRole("button", { name: "Copy key" })).toBeFocused();
  const createdOverflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(createdOverflow.scrollWidth).toBeLessThanOrEqual(createdOverflow.innerWidth + 1);
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.getByRole("tab", { name: "Codex" }).click();
  const codex = page.getByRole("tabpanel");
  await expect(codex).toContainText(`codex mcp add tact --url ${ORIGIN}/mcp`);
  await expect(codex).toContainText("codex mcp login tact");
  await expect(codex).toContainText('bearer_token_env_var = "TACT_API_KEY"');
  await expect(codex).not.toContainText(key);

  // The Claude Code command also stays keyless.
  await page.getByRole("tab", { name: "Claude Code" }).click();
  const keyless = page.locator("pre").filter({ hasText: "claude mcp add" });
  await expect(keyless).toContainText("/mcp");
  await expect(keyless).not.toContainText("/api/mcp");
  await expect(keyless).not.toContainText(key);
  await page.getByRole("tab", { name: "Cursor (Grok Build)" }).click();
  const config = page.locator("pre").filter({ hasText: "Authorization" });
  await expect(config).toContainText(key);
  await expect(config).toContainText("/mcp");
  await expect(page.getByText("The key you just created is already in it.")).toBeVisible();
  await page.getByRole("tab", { name: "curl" }).click();
  const curl = page.locator("pre").filter({ hasText: "tools/call" });
  await expect(curl).toContainText(key);
  await expect(curl).toContainText("Content-Type: application/json");
  await expect(curl).toContainText("Accept: application/json, text/event-stream");

  await expect(page.getByText("Waiting for your agent's first start call…")).toBeVisible();

  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    axe.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => node.target.join(" ")),
    })),
  ).toEqual([]);

  // The proof is the first start call: the one request the curl tab shows, sent
  // to the endpoint every snippet names. A run is always one billable call.
  const task = "fix the login bug";
  const started = await request.post(`${ORIGIN}/mcp`, {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json, text/event-stream" },
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "start", arguments: { request: task } },
    },
  });
  expect(started.status()).toBe(200);
  const reply = (await started.json()) as { result: { isError?: boolean; content: { text?: string }[] } };
  expect(reply.result.isError).toBeFalsy();
  expect(reply.result.content.map((block) => block.text ?? "").join("")).toContain("run_id");

  // The panel polls in place: no navigation, then refreshes the agent section and the meter by itself.
  await expect(page.getByRole("heading", { name: "Tact received a start." })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText(/Tact received the start call at/)).toBeVisible();
  await expect(page.getByText(/does not confirm a specific client/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Connect your agent" })).toBeHidden();
  await expect(page.getByRole("link", { name: chooserLabel })).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/dashboard");

  // What to do next, and the run itself under "Your agent".
  await expect(page.getByRole("heading", { name: "State a rule" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Run a second task" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Your agent", exact: true }).getByText(task)).toBeVisible({
    timeout: 20_000,
  });

  await expect(page.getByText(/1\s*\/\s*50/).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("cell", { name: "start", exact: true }).first()).toBeVisible();
  await expect(page.getByText("No completed calls")).toBeHidden();
  await expect(page.getByText("Quota used this month")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent completed calls" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "This month by tool" })).toBeVisible();

  await expect(page.getByText(/Waiting for finish/)).toBeVisible();
  const receipt = page.getByRole("group", { name: "Run receipt" });
  await expect(receipt).toContainText("Execution unknown");
  await expect(receipt).toContainText("Evidence required");
  await expect(receipt).not.toContainText("Client report accepted");
  await receipt.locator("summary").press("Enter");
  await expect(receipt.getByRole("button", { name: "Copy status prompt" })).toBeVisible();
  await expect(receipt).toContainText('{"request":"Status update only","project":"global"}');
  const { run } = JSON.parse(reply.result.content[0].text!);
  const finished = await request.post(`${ORIGIN}/mcp`, {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json, text/event-stream" },
    data: {
      jsonrpc: "2.0", id: 2, method: "tools/call",
      params: { name: "finish", arguments: {
        run, outcome: "done", summary: "Checked the synthetic login example",
        evidence: { tests: "passed", proof: "Regression fixture accepts a valid login and rejects a wrong password." },
      } },
    },
  });
  expect(JSON.parse((await finished.json()).result.content[0].text)).toMatchObject({ verified: true });
  await page.getByRole("button", { name: "Check finish" }).click();
  await expect(page.getByText(/Finish recorded with agent-reported evidence/)).toBeVisible();

  // The one-time key survives the post-activation refresh, and the poll must
  // not steal focus a second time.
  await expect(page.locator("p.break-all").first()).toHaveText(key);
  await expect(page.getByRole("button", { name: "Copy key" })).not.toBeFocused();

  await page.setViewportSize({ width: 375, height: 812 });
  const compactOverflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(compactOverflow.scrollWidth).toBeLessThanOrEqual(compactOverflow.innerWidth + 1);
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.getByRole("link", { name: "View latest receipt" }).click();
  await expect(receipt).toContainText("Client report accepted");
  await expect(receipt).toContainText("Confirm external results");
  for (const [width, height] of [[375, 812], [820, 1180], [1280, 900]]) {
    await page.setViewportSize({ width, height });
    await expect(receipt).toBeVisible();
    expect(await receipt.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth)).toBe(true);
  }

  const activatedAxe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    activatedAxe.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => node.target.join(" ")),
    })),
  ).toEqual([]);

  const newer = await request.post(`${ORIGIN}/mcp`, {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json, text/event-stream" },
    data: { jsonrpc: "2.0", id: 3, method: "tools/call",
      params: { name: "start", arguments: { request: "Explain why ice floats in water" } } },
  });
  expect((await newer.json()).result.isError).toBeFalsy();
  await page.reload();
  await expect(page.getByText(/Waiting for finish/)).toBeVisible();
  await page.getByRole("link", { name: "View latest receipt" }).click();
  await expect(receipt.first()).toContainText("Execution unknown");
});

test("GitHub connection is protected and stays disabled without provider setup", async ({ page, request }) => {
  const path = "/api/connections/github";
  expect((await request.post(path, { form: { revoke: "yes" } })).status()).toBe(403);
  const gate = await request.get("/dashboard/connections", { maxRedirects: 0 });
  expect(gate.status()).toBe(307);
  expect(new URL(gate.headers().location, ORIGIN).searchParams.get("next")).toBe("/dashboard/connections");
  await page.goto("/dashboard/connections");
  await expect(page).toHaveURL(/\/login\?next=/);
  await signIn(page, `connections-${Date.now()}@example.com`);
  await page.setViewportSize({ width: 820, height: 1180 });
  // Nothing to set up without a provider, so the dashboard does not offer it.
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Connected apps" })).toBeVisible();
  await expect(page.getByRole("link", { name: /GitHub branch check/ })).toHaveCount(0);
  await page.goto("/dashboard/connections");
  await expect(page.getByRole("heading", { name: "Connections", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "GitHub · Public branch" }).click();
  await expect(page.getByText("Who can use it")).toBeVisible();
  await expect(page.getByRole("button", { name: "Test public branch" })).toHaveCount(0);
  const attempt = await page.request.post(path, { headers: { origin: ORIGIN }, form: { test: "public_head" } });
  expect(await attempt.json()).toEqual({ status: "disabled" });
  expect(attempt.headers()["cache-control"]).toContain("no-store");
  const help = page.locator("summary").filter({ hasText: "doesn’t support MCP" });
  await help.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/That app cannot use this connection/)).toBeVisible();
  for (const [width, height] of [[375, 812], [820, 1180], [1180, 820], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await expect(page.getByRole("heading", { name: "Disabled on this deployment" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Continue to GitHub/ })).toHaveCount(0);
  expect((await page.request.post(path, { headers: { origin: "https://other.test" }, form: { revoke: "yes" } })).status()).toBe(403);
});

test("review one redacted Studio outline on a tablet and bring the result back on a phone", async ({ page, context, request }) => {
  expect((await request.post("/api/handoff", { data: {} })).status()).toBe(403);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 820, height: 1180 });
  await signIn(page, `outline-${Date.now()}@example.com`);
  const res = await page.request.post("/api/projects", { data: { kind: "waitlist", name: "Private sample" } });
  expect(res.status()).toBe(201);
  await page.goto("/studio");
  await page.getByRole("link", { name: "Copy for any chat" }).click();
  const copy = page.getByRole("button", { name: "Copy for any chat" });
  await expect(copy).toBeDisabled();
  await page.getByLabel("features", { exact: true }).check();
  await copy.click();
  await expect(page.getByText(/Copied\. Paste/)).toBeVisible();
  const outgoing = await page.evaluate(() => navigator.clipboard.readText());
  expect(outgoing).not.toMatch(/Private sample|hero_form|footer/);
  const response = JSON.parse(outgoing.split("\n").at(-1)!);
  const second = await context.newPage();
  await second.setViewportSize({ width: 375, height: 812 });
  await second.goto(page.url());
  await second.getByLabel("features", { exact: true }).check();
  const box = second.getByLabel("JSON reply");
  await box.fill(JSON.stringify({ ...response, command: "invalid" }));
  await expect(second.getByText(/Check the selected section/)).toBeVisible();
  await box.fill(JSON.stringify(response));
  const save = second.getByRole("button", { name: "Save selected items" });
  await expect(save).toBeDisabled();
  await second.getByLabel(/Chat suggestion/).check();
  await save.click();
  await expect(second.getByText(/Private checkpoint saved/)).toBeVisible();
  expect(await second.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await box.fill(JSON.stringify(response));
  await second.getByLabel(/Chat suggestion/).check();
  await save.click();
  await expect(second.getByText(/already has a review checkpoint/)).toBeVisible();
});

test("the QA preview drops stale checks and resets the disposable fixture", async ({ page }) => {
  await page.goto("/studio/qa");
  await expect(page).toHaveURL(/\/login\?next=/);
  await signIn(page, `sandbox-${Date.now()}@example.com`);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/studio");
  await page.getByRole("link", { name: "QA sandbox preview" }).click();
  await expect(page.getByText(/VM runner unavailable/)).toBeVisible();
  const run = page.getByRole("button", { name: "Run two checks" });
  await run.click();
  await expect(page.getByText(/original · 0 of 2 passed/)).toBeVisible();
  await page.getByRole("button", { name: "Preview a fix" }).click();
  await expect(page.getByText(/0 of 2 passed/)).toHaveCount(0);
  await run.click();
  await expect(page.getByText(/candidate · 2 of 2 passed/)).toBeVisible();
  await page.getByRole("button", { name: "Discard changes" }).click();
  await expect(page.getByText("No checks run.")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("Studio owner approves and revokes a project brief between fresh MCP requests", async ({ page, request }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await signIn(page, `brief-${Date.now()}@example.com`);
  await page.locator("summary").filter({ hasText: "API key for Freebuff" }).click();
  await page.getByRole("button", { name: "Create API key" }).click();
  const output = page.locator("p.break-all").first();
  await expect(output).toHaveText(/^tct_live_[A-Za-z0-9_-]+$/);
  const key = (await output.textContent())!.trim();
  async function invoke(tool: string, input: object) {
    const response = await request.post(ORIGIN + "/mcp?tools=lean", {
      headers: { Authorization: "Bearer " + key, Accept: "application/json, text/event-stream" },
      data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "use", arguments: { tool, input } } },
    });
    expect(response.status()).toBe(200);
    const { result } = await response.json();
    expect(result.isError).toBeFalsy();
    return JSON.parse(result.content[0].text);
  }
  const project_id = (await invoke("create_project", { kind: "waitlist" })).project.id;
  const read = () => invoke("get_project", { project_id, brief_only: true });
  expect(await invoke("update_project", { project_id, brief_proposal: {
    version: 1, source: "planner", idea: "Offer a trial", audience: "Piano students",
    goal: "Book a lesson", constraint: "Keep it free", proof: "Check the booking",
  } })).toMatchObject({ status: "pending_owner" });
  expect(await read()).not.toHaveProperty("brief");
  await page.goto("/studio");
  await page.getByRole("link", { name: "Project brief" }).click();
  await expect(page.getByText("Book a lesson")).toBeVisible();
  await page.getByRole("button", { name: "Approve and share" }).click();
  await expect(page.getByRole("heading", { name: /Shared goal/ })).toBeVisible();
  expect(await read()).toMatchObject({ brief: { goal: "Book a lesson" } });
  await page.goto("/references/railway");
  await page.getByRole("link",{name:"Use in redesign"}).click();
  const picked = page.getByRole("complementary",{name:"Selected references"});
  await expect(picked).toContainText("OpenDesignMD");
  await picked.getByRole("link",{name:"Choose a Studio project"}).click();
  await page.getByRole("link",{name:"Project brief"}).click();
  expect(await read()).not.toHaveProperty("references");
  await page.getByRole("button",{name:"Save references"}).click();
  await expect(page.getByText(/Shared with this brief/)).toBeVisible();
  await page.reload();
  expect(await read()).toMatchObject({brief:{goal:"Book a lesson"},references:{ids:"railway",
    examples:[{source:"https://railway.com/",provenance:expect.stringContaining("OpenDesignMD")}]}});
  await page.getByRole("button",{name:"Remove references"}).click();
  await expect(page.getByText(/Shared with this brief/)).toHaveCount(0);
  expect(await read()).not.toHaveProperty("references");
  await page.locator("summary").filter({hasText:"Continue in another connected client"}).click();
  await expect(page.getByText(/save a Studio handoff for version 3, revision 3/)).toBeVisible();
  await expect(page.getByRole("link",{name:"See the example and removal steps"})).toHaveAttribute("href","/docs#studio-handoff");
  const receipt = await invoke("save_checkpoint", {
    project:project_id, goal:"Studio handoff", handoff:{version:3,revision:3},
    done:["Desktop booking reached confirmation","Sample record survived refresh"],next:["Check the phone form"],
  });
  expect(receipt.saved).toBe(true);
  const resume = () => invoke("get_project",receipt.read_with_get_project);
  expect(await resume()).toMatchObject({status:"handoff", reported:{evidence:"Sample record survived refresh"}});
  const editor = page.getByRole("region", { name: "Review pipeline" });
  await expect(editor.getByLabel("Research Input")).toHaveValue("Book a lesson");
  await editor.getByLabel("Research Evidence needed").fill("Two schedule sources");
  for (const [width, height] of [[820, 1180], [1366, 900], [375, 812]]) {
    await page.setViewportSize({ width, height });
    await editor.getByLabel("Simulation scenario").selectOption("missing");
    await editor.getByRole("button", { name: "Run simulation" }).click();
    await expect(editor.getByRole("status")).toContainText("Missing evidence — Two schedule sources");
    const timeline = editor.getByRole("list", { name: "Simulation steps" });
    await expect(timeline.getByRole("listitem")).toHaveCount(3);
    await expect(timeline.getByRole("listitem").last()).toContainText("Skipped");
    await expect(timeline.getByRole("listitem").last()).toContainText("Check the booking");
    await expect(editor.getByRole("status")).toContainText("no actual execution");
    const audit = await new AxeBuilder({ page }).include('[aria-labelledby="pipeline-title"]')
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(audit.violations.map(v => v.id)).toEqual([]);
    await editor.getByLabel("Simulation scenario").selectOption("complete");
    await expect(editor.getByRole("status")).toBeEmpty();
    await editor.getByRole("button", { name: "Run simulation" }).click();
    await expect(editor.getByRole("status")).toContainText("Simulation passed");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await editor.getByRole("button", { name: "Save private draft" }).click();
  await expect(editor.getByText("Saved draft · v4")).toBeVisible();
  expect(await resume()).toMatchObject({status:"current_approved_brief_required"});
  await page.reload();
  await expect(editor.getByLabel("Research Evidence needed")).toHaveValue("Two schedule sources");
  await expect(editor.getByRole("status")).toBeEmpty();
  expect(JSON.stringify(await read())).not.toContain("Two schedule sources");
  await page.getByRole("button", { name: "Stop sharing" }).click();
  await expect(page.getByText(/Sharing stopped/)).toBeVisible();
  expect(await read()).toMatchObject({ status: "revoked" });
});

test("Codex selection survives same-site signup and signed-in setup without creating a key", async ({ page, request }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/#install");
  await page.getByRole("button", { name: "No thanks" }).click();
  const codex = page.getByRole("tab", { name: "Codex" });
  await codex.click();
  await expect(codex).toHaveAttribute("aria-selected", "true");
  const target = "/dashboard?client=codex";
  const next = encodeURIComponent(target);
  await expect(page.getByRole("link", { name: "Continue setup in Tact" })).toHaveAttribute("href", target);
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login?next=" + next);
  await expect(page.getByRole("banner").getByRole("link", { name: "Start free" })).toHaveAttribute("href", "/go?client=codex#connect");
  await page.getByRole("link", { name: "Create free account" }).first().click();
  await expect(page).toHaveURL(ORIGIN + "/login?mode=signup&next=" + next);
  await page.locator('input[type="email"]').fill(`codex-${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(ORIGIN + target);
  await expect(codex).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Waiting for your agent's first start call…")).toBeVisible();
  await page.locator("summary").filter({ hasText: "API key for Freebuff" }).click();
  await expect(page.getByText("No active key yet.")).toBeVisible();

  await page.goto("/dashboard?client=unknown");
  await expect(page.getByRole("tab", { name: "Claude app" })).toHaveAttribute("aria-selected", "true");
  await page.goto("/docs#mcp");
  await codex.click();
  await page.getByRole("link", { name: "Continue setup in Tact" }).click();
  await expect(page).toHaveURL(ORIGIN + target);
  await expect(codex).toHaveAttribute("aria-selected", "true");
  for (const query of ["client=codex", "client=codex&client=curl", "client=https%3A%2F%2Fexample.test", "client=%2F%2Fexample.test"]) {
    const response = await request.get(ORIGIN + "/dashboard?" + query, { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    const location = new URL(response.headers().location, ORIGIN);
    expect(location.origin).toBe(ORIGIN);
    expect(location.searchParams.get("next")).toBe(query === "client=codex" ? target : "/dashboard");
  }
});

test("deletion receipts distinguish an incomplete skill clear from legacy success", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  const email = `receipt-${Date.now()}@example.com`;
  await signIn(page, email);
  let calls = 0;
  // Intercept every submission. No deletion reaches the application.
  await page.route("**/api/account/delete", route => {
    calls++;
    const receipt = { deleted: true, revoked_keys: 1, subscription_canceled: false };
    return calls === 1
      ? route.fulfill({ status: 409, json: { ...receipt, ok: false, error: { code: "saved_skill_cleanup_incomplete" } } })
      : route.fulfill({ status: 200, json: { ...receipt, ok: true } });
  });
  const submit = async () => {
    await page.getByRole("button", { name: "Delete my account" }).click();
    await page.locator("#delete-account-confirmation").fill(email);
    await page.getByRole("button", { name: "Permanently delete account" }).click();
  };
  await submit();
  await expect(page.getByRole("alert").filter({ hasText: "Do not retry deletion" })).toContainText("Your account was deleted");
  await expect(page.getByRole("button", { name: "Permanently delete account" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Find the privacy contact for cleanup" })).toHaveAttribute("href", "/privacy");
  expect(calls).toBe(1);
  await page.reload();
  await submit();
  await expect(page.getByRole("heading", { name: "Account deleted" })).toBeVisible();
  await expect(page.getByText(/and its data have been removed/)).toHaveCount(0);
  expect(calls).toBe(2);
});

test("the signed-in entry header returns to the account without exposing its identity", async ({ page }) => {
  const email = `entry-${Date.now()}@example.com`;
  await signIn(page, email);
  await page.setViewportSize({ width: 820, height: 1180 });
  for (const path of ["/", "/agents", "/docs", "/demos"]) {
    await page.goto(path);
    const banner = page.getByRole("banner");
    await expect(banner.getByRole("link", { name: "Account", exact: true })).toHaveAttribute("href", "/dashboard");
    await expect(banner).not.toContainText("Sign in");
    await expect(banner).not.toContainText(email);
  }
  await page.getByRole("banner").getByRole("link", { name: "Account", exact: true }).click();
  await expect(page).toHaveURL(ORIGIN + "/dashboard");
});

test("signed-out redesign carries only reviewed IDs through login to Studio", async ({page, context, baseURL}) => {
  await context.addCookies([{name:"tact_analytics_consent",value:"denied",url:baseURL!}]);
  await page.setViewportSize({width:390,height:844});
  await page.goto("/redesign?refs=railway,ikea&next=https://example.org&extra=ignored");
  const choose = page.getByRole("link",{name:"Choose a Studio project"});
  const target = "/studio?refs=railway,ikea";
  await expect(choose).toHaveAttribute("href","/login?next="+encodeURIComponent(target));
  await choose.click();
  await expect(page).toHaveURL(ORIGIN+"/login?next="+encodeURIComponent(target));
  await page.locator('input[type="email"]').fill(`picks-${Date.now()}@example.com`);
  await page.getByRole("button",{name:"Sign in"}).click();
  await expect(page).toHaveURL(ORIGIN+target);
  await expect(page.getByText(/Choose a project brief to review railway.com and IKEA US/)).toBeVisible();
  await page.goto("/redesign?refs=ikea,https://example.org");
  await expect(choose).toHaveCount(0);
});

test("a new user can finish the dashboard example without saving a preference", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 820, height: 1100 });
  await signIn(page, `agenda-${Date.now()}@example.test`);
  const panel = page.getByRole("region", { name: "Connect your agent", exact: true });
  await panel.getByRole("button", { name: "Copy prompt" }).first().press("Enter");
  await expect(panel.getByRole("button", { name: "Copied", exact: true })).toBeVisible();
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  expect(prompt).toContain("check that the agenda totals 15 minutes");
  expect(prompt).not.toMatch(/ask me|remember|save my answer|tct_live_|[<>]/i);
  expect(await (await page.request.get("/api/activation")).json()).toMatchObject({ activated: false, latest: null });

  // Exercise the real protocol with a synthetic caller. No external chat or calendar.
  const { key } = await (await page.request.post("/api/keys", { data: {} })).json();
  async function call(name: string, args: object) {
    const response = await page.request.post("/mcp", {
      headers: { Authorization: "Bearer " + key.plain, Accept: "application/json, text/event-stream" },
      data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
    });
    const { result } = await response.json();
    expect(result.isError).toBeFalsy();
    return JSON.parse(result.content[0].text);
  }
  const { run } = await call("start", { request: prompt });
  await expect(page.getByRole("heading", { name: "Tact received a start." })).toBeVisible({ timeout: 20_000 });
  const agenda = [2, 8, 5];
  expect(agenda.reduce((sum, minutes) => sum + minutes)).toBe(15);
  const finish = await call("finish", {
    run, outcome: "done",
    summary: "2 min constraints, 8 compare dates, 5 decide. Choose full attendance, then earliest date.",
    evidence: { tests: "passed", proof: "The agenda totals 2 + 8 + 5 = 15 minutes and includes a tie-break." },
  });
  expect(finish.verified).toBe(true);
  await page.reload();
  await expect(page.getByText(/Finish recorded with agent-reported evidence/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "State a rule" })).toBeVisible();
});
