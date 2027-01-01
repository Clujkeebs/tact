import { createHash, randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";

/** A new person connects an app with no email, runs a task, then keeps the account from another browser. */
test("connect without an email, then add one with the link from the agent", async ({ page, browser, baseURL }) => {
  const callback = "http://127.0.0.1:9/callback";
  const client = await (await page.request.post("/api/oauth/register", {
    data: { client_name: "Guest test", redirect_uris: [callback], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" },
  })).json();
  const verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({
    response_type: "code", client_id: client.client_id, redirect_uri: callback, state: "s", code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"), resource: `${baseURL}/mcp`,
  });
  let back = "";
  page.on("request", (request) => { if (request.url().startsWith(callback)) back = request.url(); });

  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto(`/oauth/authorize?${query}`);
  // On a phone it is on the first screen, before the email form.
  await expect(page.getByRole("button", { name: "Continue without an email" })).toBeInViewport({ ratio: 1 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/g1.png`, fullPage: true });
  await page.getByRole("button", { name: "Continue without an email" }).click();
  await expect(page.getByText("A guest account with no email")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/g2.png`, fullPage: true });
  await page.getByRole("button", { name: /allow access/i }).click();
  await expect.poll(() => back).toContain("code=");

  const token = (await (await page.request.post("/api/oauth/token", {
    form: { grant_type: "authorization_code", code: new URL(back).searchParams.get("code")!, redirect_uri: callback, client_id: client.client_id, code_verifier: verifier },
  })).json()).access_token as string;
  const call = async (name: string, args: object) => {
    const response = await page.request.post("/mcp", {
      headers: { authorization: `Bearer ${token}`, accept: "application/json, text/event-stream" },
      data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
    });
    const text = await response.text();
    return JSON.parse(JSON.parse(text.startsWith("{") ? text : text.slice(text.indexOf("data: ") + 6)).result.content[0].text);
  };
  const begun = await call("start", { request: "fix the footer link, always keep the header as it is", project: "guest" });
  const ended = await call("finish", { run: begun.run, outcome: "done", summary: "Fixed the link", evidence: { proof: "curl /about: 200" } });
  const signedIn = await browser.newPage({ baseURL });
  await signedIn.goto("/login");
  await signedIn.getByLabel("Email").fill(`has-one-${Date.now()}@example.com`);
  await signedIn.getByRole("button", { name: "Sign in", exact: true }).click();
  await signedIn.waitForURL(/\/dashboard/);
  const link = /http\S+\/login\?keep=1#keep=\S+/.exec(ended.guest.say)![0];

  await page.goto("/dashboard");
  await expect(page.getByText("Only this browser can open this account.")).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Leave guest account" }).click();
  await expect(page.getByText("Only this browser can open this account.")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/g3.png` });

  await signedIn.goto(link);
  await expect(signedIn.getByText("This browser is signed in as")).toBeVisible();
  await signedIn.close();

  const other = await browser.newPage({ baseURL });
  await other.goto(link);
  await expect(other.getByRole("button", { name: "Continue without an email" })).toHaveCount(0);
  await expect(other.getByRole("heading", { name: "Keep your Tact account" })).toBeVisible();
  await expect.poll(() => other.url()).not.toContain("#");
  await other.reload();
  if (process.env.SHOTS) await other.screenshot({ path: `${process.env.SHOTS}/g4.png`, fullPage: true });
  const email = `kept-${Date.now()}@example.com`;
  await other.getByLabel("Email").fill(email);
  await other.getByRole("button", { name: "Continue", exact: true }).or(other.getByRole("button", { name: "Sign in", exact: true })).click();
  await other.waitForURL(/\/dashboard/);
  await expect(other.getByText(email).first()).toBeVisible();
  await expect(other.getByText("Only this browser can open this account.")).toHaveCount(0);
  // Same account: the app connected as a guest still works, and its run is there.
  await expect(other.getByText(/1 run/).first()).toBeVisible();
  expect((await call("start", { request: "check the footer link again", project: "guest" })).ok).toBe(true);
  // The browser that made the guest is out: whoever hands on a link cannot stay in the account.
  await page.goto("/dashboard");
  await page.waitForURL(/\/login/);
  await other.close();
});

test("a guest who picks a paid plan is asked for an email, not sent round in circles", async ({ page }) => {
  await page.goto("/login?next=/dashboard");
  await page.getByRole("button", { name: "Continue without an email" }).click();
  await expect(page.getByText("Only this browser can open this account.")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.goto("/login?next=%2Fpricing%3Fbuy%3Dpro");
  await expect(page.getByRole("heading", { name: "Keep your Tact account" })).toBeVisible();
  await expect(page.getByText("A paid plan needs an email for receipts.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue without an email" })).toHaveCount(0);
});
