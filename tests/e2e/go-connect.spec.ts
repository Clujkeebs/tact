import { expect, test } from "@playwright/test";

test("goal setup offers key-free client steps, keeps the goal and returns through login", async ({page,context,baseURL}) => {
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  await page.goto("/go?client=https://example.invalid");
  await page.getByRole("button",{name:"No thanks"}).click();
  const panel = page.getByRole("region",{name:"Connect your app"});
  const select = panel.getByRole("combobox");
  await expect(select).toHaveValue("");
  // A newcomer can add Tact from here, and is not asked to sign in to check something they have not done.
  await expect(panel.getByRole("link",{name:/^Claude app/})).toHaveAttribute("href",/^https:\/\/claude\.ai\//);
  await expect(panel.getByRole("link",{name:/^Cursor/})).toHaveAttribute("href",/^cursor:/);
  await expect(panel.getByRole("link",{name:/^VS Code/})).toHaveAttribute("href",/^vscode:/);
  await expect(panel.getByRole("link",{name:/Sign in to check/})).toHaveCount(0);
  await panel.getByRole("button",{name:/^Claude Code/}).click();
  await expect(select).toHaveValue("claude-code");
  await expect(panel.getByRole("button",{name:"Copy command"})).toBeVisible();
  const goal = page.getByLabel("What do you want done?");
  await goal.fill("Plan the test day");
  for (const [client, text] of Object.entries({
    claude: "", chatgpt: "", "claude-code":"claude mcp add --transport http tact ",
    gemini:"gemini mcp add --transport http tact ", other:"", codex:"codex mcp add tact --url ",
  })) {
    await select.selectOption(client);
    await panel.getByRole("button",{name:text ? "Copy command" : "Copy server URL"}).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text+baseURL+"/mcp");
    await expect(panel).not.toContainText("tct_live_");
    await expect(goal).toHaveValue("Plan the test day");
  }
  await page.setViewportSize({width:390,height:844});
  await select.selectOption("chatgpt");
  await expect(panel).toContainText("Business or Enterprise/Edu");
  await expect(panel).toContainText("mobile app can’t create one");
  await expect(panel).toContainText("skip to step 2");
  await panel.getByRole("button",{name:"Use manual handoff"}).press("Enter");
  await expect(select).toBeFocused();
  await expect(select).toHaveValue("manual");
  await expect(panel.getByRole("button",{name:"Copy standalone task"})).toBeVisible();
  await expect(goal).toHaveValue("Plan the test day");
  await expect(panel).toContainText("manual handoff");
  await expect(panel.getByText(/Sign in to check/)).toHaveCount(0);
  await select.selectOption("codex");
  await panel.getByRole("link",{name:/Sign in to check/}).click();
  expect(new URL(page.url()).searchParams.get("next")).toBe("/go?client=codex");
  await page.locator('input[type="email"]').fill(`go-${Date.now()}@example.invalid`);
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await page.waitForURL("**/go?client=codex");
  await expect(select).toHaveValue("codex");
  await expect(panel).toContainText("No completed start");
  await panel.getByRole("button",{name:"Copy first task"}).click();
  const task = await page.evaluate(() => navigator.clipboard.readText());
  expect(task).toContain("15-minute");
  const keyResponse = await page.request.post("/api/keys",{data:{}});
  expect(keyResponse.ok()).toBe(true);
  const {key} = await keyResponse.json();
  const start = await page.request.post("/mcp",{
    headers:{Authorization:"Bearer "+key.plain,Accept:"application/json, text/event-stream"},
    data:{jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"start",arguments:{request:task}}},
  });
  const started = (await start.json()).result;
  expect(started.isError).toBeFalsy();
  const {run} = JSON.parse(started.content[0].text);
  const finish = await page.request.post("/mcp", {
    headers: { Authorization: "Bearer " + key.plain, Accept: "application/json, text/event-stream" },
    data: { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "finish", arguments: {
      run, outcome: "done", summary: "Choose by attendance. Break ties with the earlier date.",
      evidence: { proof: "Checked agenda: 5 minutes for options + 7 for availability + 3 for decision = 15 minutes." },
    } } },
  });
  expect(JSON.parse((await finish.json()).result.content[0].text)).toMatchObject({ recorded: true, verified: true });
  await panel.getByRole("button",{name:"Check for start"}).click();
  await expect(panel).toContainText("Most recent start on this account");
  await panel.getByRole("link", { name: "Review the run" }).click();
  const receipt = page.locator("#connect");
  await expect(receipt).toContainText("Finish recorded with agent-reported evidence");
  const plans = receipt.getByRole("link", { name: "Compare plans" });
  await expect(plans).toHaveAttribute("href", "/pricing");
  await plans.click();
  await expect(page).toHaveURL(baseURL + "/pricing");
  await expect(page.locator("main").getByText("Pro", {exact: true}).first()).toBeVisible();
  // A previous start stays account-scoped when a different app is selected.
  await page.goto("/go?client=chatgpt");
  await expect(panel).toContainText("Most recent start on this account");
  await expect(panel).toContainText("doesn’t prove the selected app called Tact or that a task finished");
  await expect(panel).not.toContainText("Tact received a start");
  await expect(panel).not.toContainText("tct_live_");
  await page.route("**/api/activation", route=>route.fulfill({json:{ok:true,activated:true,latest:null}}));
  await panel.getByRole("button",{name:"Check for start"}).click();
  await expect(panel).toContainText("Couldn’t check");
  await context.clearCookies();
  await page.unroute("**/api/activation");
  await panel.getByRole("button",{name:"Check for start"}).click();
  await expect(panel).toContainText("Sign in to check");
  await expect(panel).not.toContainText("Most recent start on this account");
});

test("Start free opens the connect buttons on a phone, with the email form one press away", async ({page}) => {
  await page.setViewportSize({width:390,height:664});
  await page.goto("/pricing");
  await page.getByRole("button",{name:/^No/}).click();
  await page.getByRole("banner").getByRole("link",{name:"Start free"}).click();
  await page.waitForURL("**/go#connect");
  const panel = page.getByRole("region",{name:"Connect your app"});
  await expect(panel.getByRole("link",{name:/^Claude app/})).toBeInViewport({ratio:1});
  await panel.getByRole("link",{name:"Create one"}).click();
  await page.waitForURL("**/login?mode=signup&next=/dashboard");
});

test("copy the calendar handoff, keep the docs client and verify a first task", async ({page,context}) => {
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  await page.setViewportSize({width:390,height:844});
  await page.goto("/blog/share-memory-between-claude-code-codex-cursor");
  await page.getByRole("button",{name:"No thanks"}).click();
  async function copy(name:string) {
    const button=page.getByRole("button",{name,exact:true});
    await button.click();
    await expect(page.locator("figure").filter({has: page.locator("figcaption",{hasText:name.slice(5)})}).locator("button").first()).toHaveAttribute("data-state","copied");
    return page.evaluate(() => navigator.clipboard.readText());
  }
  const save=JSON.parse(await copy("Copy save_checkpoint"));
  const load=JSON.parse(await copy("Copy load_checkpoint"));
  expect(load.name).toBe(save.name);
  await page.getByRole("link",{name:"Connect both clients",exact:true}).click();
  await page.locator("#mcp").getByRole("tab",{name:"Codex",exact:true}).click();
  await page.getByRole("link",{name:"Try a first task with Codex",exact:true}).click();
  await expect(page.getByLabel("Another app, or the steps for one above")).toHaveValue("codex");
  await page.getByRole("link",{name:/Sign in to check/}).click();
  await page.locator('input[type=email]').fill(`calendar-${Date.now()}@example.invalid`);
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await page.waitForURL("**/go?client=codex");
  const {key}=await (await page.request.post("/api/keys",{data:{}})).json();
  async function call(name:string,args:object) {
    const response=await page.request.post("/mcp",{
      headers:{Authorization:"Bearer "+key.plain,Accept:"application/json, text/event-stream"},
      data:{jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}},
    });
    const {result}=await response.json();
    expect(result.isError).toBeFalsy();
    return JSON.parse(result.content[0].text);
  }
  const {run}=await call("start",{request:"Check whether the calendar handoff preserves an open keyboard test."});
  expect((await call("save_checkpoint",save)).saved).toBe(true);
  const read=await call("load_checkpoint",load);
  expect(read.checkpoint.next).toEqual(["Verify focus returns to the date button"]);
  const end=await call("finish",{run,outcome:"done",summary:"Confirmed checkpoint transfer only.",
    evidence:{tests:"passed",proof:"Read back the named checkpoint. Focus return remained in next."}});
  expect(end.recorded).toBe(true);
  await page.getByRole("button",{name:"Check for start"}).click();
  await page.getByRole("link",{name:"Review the run"}).click();
  await expect(page.getByText(/Finish recorded with agent-reported evidence/)).toBeVisible();
});

test("a lean checkout review can be checked by its own label from a fresh full client", async ({page,context}) => {
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  await page.setViewportSize({width:820,height:1180});
  const path = "/go?client=claude-code&tools=lean";
  await page.goto(path);
  await page.getByRole("button",{name:"No thanks"}).click();
  const panel = page.getByRole("region",{name:"Connect your app"});
  await panel.getByRole("link",{name:/Sign in to check/}).click();
  await page.locator('input[type=email]').fill(`go-checkout-${Date.now()}@example.invalid`);
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await page.waitForURL("**"+path);
  await expect(panel).toContainText("/mcp/lean");
  await panel.getByRole("button",{name:"Try a checkout review"}).press("Enter");
  async function copy(name: string) {
    const button = panel.getByRole("button",{name,exact:true});
    await button.click();
    await expect(button).toBeHidden();
    return page.evaluate(()=>navigator.clipboard.readText());
  }
  const task = await copy("Copy checkout task");
  const check = await copy("Copy fresh chat check");
  const first = JSON.parse(task.split("start ")[1].split(". Call Tact use")[0]);
  const lookup = JSON.parse(task.split("Call Tact use ")[1].split(". Use the Bootstrap")[0]);
  const review = JSON.parse(check.split("once with ")[1].split(". Summarize")[0]);
  expect(first.project).toMatch(/^checkout-[a-f0-9-]+$/);
  expect(review).toEqual({request:"Status update only",project:first.project});
  await expect(panel).toContainText("No completed start");
  const {key}=await (await page.request.post("/api/keys",{data:{}})).json();
  async function call(endpoint:string,name:string,args:object) {
    const response=await page.request.post(endpoint,{
      headers:{Authorization:"Bearer "+key.plain,Accept:"application/json, text/event-stream"},
      data:{jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}},
    });
    const {result}=await response.json();
    expect(result.isError).toBeFalsy();
    return JSON.parse(result.content[0].text);
  }
  const {run}=await call("/mcp/lean","start",first);
  const {library}=await call("/mcp/lean","use",lookup);
  expect(library.items[0].image).toContain("/commerce/errors-820.webp");
  expect(library.items[0].views).toHaveLength(3);
  expect((await call("/mcp/lean","finish",{run,outcome:"done",
    summary:"Suggest linking errors to fields. Test focus separately.",
    evidence:{proof:"Reference lookup returned 3 states including errors-820.webp."}})).recorded).toBe(true);
  await call("/mcp","start",{request:"Plan a meeting",project:"unrelated"});
  const receipt=await call("/mcp","start",review);
  expect(receipt.items).toMatchObject([{goal:first.request,state:"reported"}]);
  await panel.getByRole("combobox").selectOption("manual");
  await expect(panel.getByText("Try a checkout review")).toHaveCount(0);
});
