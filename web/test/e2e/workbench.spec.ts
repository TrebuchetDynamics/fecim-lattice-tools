import { expect, test, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createOrcaConfig } from "../orca-config.mjs";
import { useResearchServer } from "./research-server";

const local = process.env.FECIM_WEB_PROFILE === "local";
const server = useResearchServer();
let projectNumber = 0;
let currentProject = "";
let cookies: Awaited<ReturnType<import("@playwright/test").BrowserContext["cookies"]>> = [];
async function enter(page: Page) {
  if (local) {
    if (cookies.length) { await page.context().addCookies(cookies); await page.goto(`http://127.0.0.1:${server.port}/hysteresis`); }
    else await page.goto(server.launch);
    await expect(page.getByLabel("Material", { exact: true })).toBeEnabled();
    cookies = await page.context().cookies();
  }
  else await page.goto("/");
}
async function projects(page: Page) {
  await enter(page);
  await page.getByRole("link", { name: "Projects", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeFocused();
  await openStudy(page);
  await page.getByRole("link", { name: "Configuration", exact: true }).click();
}
async function openStudy(page: Page) {
  if (local) {
    currentProject = `research-${++projectNumber}`;
    await page.getByLabel("Project name", { exact: true }).fill(currentProject);
    await page.getByRole("button", { name: "Create project", exact: true }).click();
  } else await page.getByRole("button", { name: "Open small example", exact: true }).click();
}
const steps = ["Projects", "Configuration", "Experiment", "Results"];
async function expectStep(page: Page, step: number) {
  const navigation = page.getByRole("navigation", { name: "Study steps" });
  await expect(navigation.getByRole("listitem")).toHaveText(steps);
  await expect(navigation.locator('[aria-current="step"]')).toHaveText(steps[step - 1]);
  await expect(page.getByText(`Step ${step} of 4: ${steps[step - 1]}`, { exact: true })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/${steps[step - 1].toLowerCase()}$`));
  const heading = page.getByRole("main").getByRole("heading", { level: 1 });
  await expect(heading).toHaveText(steps[step - 1]);
  await expect(heading).toBeFocused();
}
test("four-view real Go study, fields, validation, stable selection and comparison", async ({ page }, info) => {
  const browserErrors: string[] = [];
  let starts = 0;
  page.on("pageerror", error => browserErrors.push(error.message));
  page.on("request", request => {
    if (request.method() === "POST" && /^\/api\/v1\/projects\/[^/]+\/experiments$/.test(new URL(request.url()).pathname)) starts++;
  });
  await enter(page);
  const main = page.getByRole("main");
  const repair = main.getByRole("link", { name: "Go to Projects", exact: true });
  for (const step of [2, 3, 4]) {
    await page.goto(new URL(`/${steps[step - 1].toLowerCase()}`, page.url()).href);
    await expectStep(page, step);
    await expect(main.getByText("No study is open.", { exact: true })).toBeVisible();
    await expect(main.getByRole("link")).toHaveCount(1);
    await expect(repair).toHaveAttribute("href", "/projects");
    await expect(main.getByRole("button", { name: "Run study", exact: true })).toHaveCount(0);
  }
  await page.screenshot({ path: info.outputPath("no-study.png"), fullPage: true });
  await repair.focus();
  await repair.press("Enter");
  await expectStep(page, 1);
  await openStudy(page);
  const continueToConfig = main.getByRole("link", { name: "Continue to Configuration", exact: true });
  await expect(continueToConfig).toBeVisible();
  await expect(main.getByText("HZO Device-Array-Circuit Study")).toHaveCount(1);
  const studySteps = main.getByRole("navigation", { name: "Study steps" });
  await studySteps.getByRole("link", { name: "Results", exact: true }).click();
  await main.getByRole("link", { name: "Go to Experiment", exact: true }).click();
  await expectStep(page, 3);
  await expect(page.getByTestId("experiment-state")).toHaveText("No execution started");
  await studySteps.getByRole("link", { name: "Projects", exact: true }).click();
  await expectStep(page, 1);
  await continueToConfig.click();
  await expectStep(page, 2);
  const rows = page.getByLabel("Array rows", { exact: true });
  await expect(rows).toBeVisible();
  if (local) {
    await rows.fill("not-a-number");
    await page.getByRole("button", { name: "Save design.yaml", exact: true }).click();
    await expect(page.getByRole("alert")).toBeFocused();
    await expect(rows).toHaveValue("not-a-number");
    await expect(page.getByRole("alert")).toContainText("1 error");
    await page.getByRole("alert").getByRole("link", {name:"Array rows",exact:true}).click();
    await expect(rows).toBeFocused();
    await rows.fill("16");
    await page.getByRole("button", { name: "Save design.yaml", exact: true }).click();
    await expect(page.getByTestId("research-status")).toContainText("Saved");
  }
  await page.getByRole("button", { name: "Validate configuration", exact: true }).click();
  await expect(page.getByTestId("validation")).toContainText("valid");
  await main.getByRole("link", { name: "Continue to Experiment", exact: true }).click();
  await expectStep(page, 3);
  await page.getByRole("button", { name: "Run study", exact: true }).click();
  await expect(page.getByTestId("experiment-state")).toContainText(/Execution succeeded|finished/, { timeout: 60_000 });
  const finished = await page.getByTestId("experiment-state").textContent();
  await main.getByRole("link", { name: "View study results", exact: true }).click();
  await expectStep(page, 4);
  await expect(page.locator("#runs tbody tr")).toHaveCount(8);
  await expect(page.getByRole("figure", {name:"Result plot"})).toBeVisible();
  await expect(page.locator("#results-plot svg")).toHaveAttribute("viewBox", "0 0 1000 600");
  await expect(page.locator("#results-plot circle")).toHaveCount(8);
  await expect(page.locator("#results-plot [tabindex], #results-plot button, #results-plot a")).toHaveCount(0);
  await page.locator("#runs input[type=checkbox]").nth(0).check();
  await page.locator("#runs input[type=checkbox]").nth(1).check();
  const ids = await page.locator("#selected-runs code").allTextContents();
  await page.goBack();
  await expectStep(page, 3);
  await expect(page.getByTestId("experiment-state")).toHaveText(finished!);
  await page.goBack();
  await expectStep(page, 2);
  await page.goForward();
  await expectStep(page, 3);
  await page.goForward();
  await expectStep(page, 4);
  await expect(page.locator("#runs tbody tr")).toHaveCount(8);
  await expect(page.locator("#selected-runs code")).toHaveText(ids);
  if (local) expect(starts).toBe(1);
  await expect(page.locator('#results-plot circle[data-selected="true"]')).toHaveCount(2);
  await page.locator("#runs tbody th button").first().click();
  await expect(page.getByRole("heading", {name:"Run details and provenance",exact:true})).toBeVisible();
  await page.getByRole("button", {name:"Close details",exact:true}).click();
  await page.getByLabel("Sort runs", { exact: true }).selectOption("energy_pj");
  await page.getByRole("button", { name: "Apply query", exact: true }).click();
  await expect(page.locator("#runs caption")).toBeFocused();
  await expect(page.locator("#selected-runs code")).toHaveText(ids);
  await page.getByRole("button", { name: "Compare metrics", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Compare metrics", exact: true })).toBeFocused();
  await expect(page.locator("#comparison tbody tr")).toHaveCount(4);
  await expect(page.locator("#comparison")).toContainText("picojoules");
  const resultsHeadings = await main.getByRole("heading", { level: 2 }).allTextContents();
  expect(resultsHeadings.slice(0, 3)).toEqual(["Selected runs", "Compare metrics", "Run results"]);
  await page.screenshot({ path: info.outputPath("study-results.png"), fullPage: true });
  const browse = main.getByRole("link", { name: "Browse runs", exact: true });
  await browse.focus();
  await browse.press("Enter");
  await expect(main.getByRole("heading", { name: "Run results", exact: true })).toBeFocused();
  if (local) {
    await page.getByRole("button", { name: "Verify stored runs", exact: true }).click();
    await expect(page.getByTestId("result-action")).toContainText("Verified");
    await page.getByRole("button", { name: "Generate reports", exact: true }).click();
    await expect(page.getByRole("link", { name: "Download results.json", exact: true })).toBeVisible();
    await page.locator("#selected-runs button").last().click();
    await page.getByRole("button",{name:"Export selected run",exact:true}).click();
    await expect(page.getByTestId("result-action")).toContainText("Export generated");
    const download=page.getByRole("link",{name:/Download .*\.spice$/}).first();
    await expect(download).toBeVisible();
    const downloaded=page.waitForEvent("download");await download.click();expect((await downloaded).suggestedFilename()).toMatch(/\.spice$/);
    await page.getByRole("link",{name:"Experiment",exact:true}).click();
    await page.getByRole("button",{name:"Reconnect authoritative state",exact:true}).click();
    await page.getByRole("button",{name:"Run study",exact:true}).click();
    await expect(page.getByTestId("experiment-state")).toContainText(/Execution succeeded|finished/,{timeout:60_000});
    await expect(page.getByTestId("experiment-state")).toContainText("8 reused");
    await page.getByRole("link",{name:"Projects",exact:true}).first().click();
    await page.getByRole("button",{name:"Close project",exact:true}).click();
    await page.getByLabel("Relative project path",{exact:true}).fill(currentProject);
    await page.getByRole("button",{name:"Open project",exact:true}).click();
    await expect(page.getByTestId("research-status")).toContainText("Project opened");
  }
  expect(browserErrors).toEqual([]);
});
test("cancel is authoritative, navigation keeps the owner and previous results", async ({ page }) => {
  await projects(page);
  await page.getByRole("link", { name: "Experiment", exact: true }).click();
  await page.getByRole("button", { name: "Run study", exact: true }).click();
  const cancel=page.getByRole("button",{name:"Cancel experiment",exact:true});
  await expect(cancel).toBeEnabled();
  const cancellation=local?page.waitForResponse(r=>r.url().endsWith("/cancel")&&r.request().method()==="POST"):undefined;
  await cancel.click();if(cancellation)expect((await cancellation).ok()).toBeTruthy();
  await page.getByRole("link", { name: "Documentation", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Documentation", exact: true })).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Experiment", exact: true })).toBeFocused();
  await expect(page.getByTestId("experiment-state")).toContainText(/succeeded|cancelled|Cancellation settled|Cancellation requested/, { timeout: 60_000 });
});

test("selection survives pages and refuses a fifth without moving focus or losing four", async ({page}) => {
  await projects(page);
  await page.getByRole("link",{name:"Experiment",exact:true}).click();
  await page.getByRole("button",{name:"Run study",exact:true}).click();
  await expect(page.getByTestId("experiment-state")).toContainText(/Execution succeeded|finished/,{timeout:60_000});
  await page.getByRole("link",{name:"Results",exact:true}).click();
  await expect(page.locator("#runs tbody tr")).toHaveCount(8);
  const boxes=page.locator("#runs input[type=checkbox]");
  for(let i=0;i<4;i++)await boxes.nth(i).check();
  await boxes.nth(4).click();
  await expect(boxes.nth(4)).not.toBeChecked();
  await expect(boxes.nth(4)).toBeFocused();
  await expect(page.locator("#selected-runs li")).toHaveCount(4);
  await expect(page.getByTestId("selection-status")).toContainText("fifth");
  await page.getByLabel("Page size",{exact:true}).selectOption("2");
  await page.getByRole("button",{name:"Apply query",exact:true}).click();
  await expect(page.locator("#runs tbody tr")).toHaveCount(2);
  await expect(page.locator("#runs caption")).toBeFocused();
  await page.getByRole("button",{name:"Next runs",exact:true}).click();
  await expect(page.locator("#runs caption")).toContainText("page 2");
  await expect(page.locator("#runs caption")).toBeFocused();
  await expect(page.locator("#selected-runs li")).toHaveCount(4);
  await page.getByRole("button",{name:"Compare metrics",exact:true}).click();
  await expect(page.locator("#comparison thead th")).toHaveCount(5);
});

test("native stale field save retains edits and explicitly reviews current disk text", async ({page}) => {
  test.skip(!local,"native filesystem conflict");
  await projects(page);
  const file=join(server.root,currentProject,"design.yaml");
  const before=readFileSync(file,"utf8");
  await page.getByLabel("Array rows",{exact:true}).fill("16");
  writeFileSync(file,before.replace("rows: 32","rows: 24"));
  await page.getByRole("button",{name:"Save design.yaml",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Configuration conflict",exact:true})).toBeVisible();
  await expect(page.getByRole("alert")).toBeFocused();
  await expect(page.getByRole("alert")).toContainText("on disk");
  await expect(page.getByLabel("Array rows",{exact:true})).toHaveValue("16");
  expect(readFileSync(file,"utf8")).toContain("rows: 24");
  await page.getByRole("button",{name:"Reapply reviewed edits",exact:true}).click();
  await expect(page.getByTestId("research-status")).toContainText("Saved");
  expect(readFileSync(file,"utf8")).toContain("rows: 16");
});


if (local) test("Orca 5–6: preserve YAML and review each external revision before saving", async ({ page }, info) => {
  const fixture = createOrcaConfig(server.root);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const name = page.getByLabel("Study name", { exact: true });
  const hypothesis = page.getByLabel("Hypothesis", { exact: true });
  const alert = page.getByRole("alert");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const save = "Save project.yaml", reapply = "Reapply reviewed edits", discard = "Reload and discard my edits";
  const draft = "Orca draft", original = "Orca original";
  let endpoint: string;

  async function open(study: string) {
    await page.getByRole("link", { name: "Projects", exact: true }).first().press("Enter");
    if (await button("Close project").count()) {
      await button("Close project").press("Enter");
      await expect(button("Close project")).toHaveCount(0);
    }
    await page.getByLabel("Relative project path", { exact: true }).fill(study);
    await expect(button("Open project")).toBeEnabled();
    const opened = page.waitForResponse(r => r.url().endsWith("/api/v1/projects/open") && r.request().method() === "POST");
    await button("Open project").press("Enter");
    const response = await opened;
    expect(response.status()).toBe(200);
    const config = await response.json();
    expect(config.revision).toMatch(/^"cfg-v1-[0-9a-f]{64}"$/);
    expect(await response.headerValue("etag")).toBe(config.revision);
    expect(config.model_version).toBe("fecim-system-v1");
    expect(config.fields).not.toContainEqual(expect.objectContaining({ path: "/model_version" }));
    endpoint = `/api/v1/projects/${config.id}/configuration`;
    await page.getByRole("link", { name: "Continue to Configuration", exact: true }).press("Enter");
    await expect(name).toHaveValue(original);
    return config.revision as string;
  }

  async function put(action: string, revision: string, status: 200 | 412, value?: string) {
    const pending = page.waitForResponse(r => r.url().endsWith(endpoint) && r.request().method() === "PUT");
    await expect(button(action)).toBeEnabled();
    await button(action).press("Enter");
    const response = await pending;
    const request = response.request();
    expect(await request.headerValue("if-match")).toBe(revision);
    expect(request.postDataJSON()).toEqual({
      document: "project.yaml", changes: value === undefined ? [] : [{ path: "/name", value }],
    });
    expect(response.status()).toBe(status);
    const body = await response.json();
    expect(body.revision).toMatch(/^"cfg-v1-[0-9a-f]{64}"$/);
    if (status === 200) {
      expect(await response.headerValue("etag")).toBe(body.revision);
      await expect(button(save)).toBeEnabled();
      await expect(page.getByTestId("research-status")).toHaveText("Saved project.yaml");
      await expect(alert).toHaveCount(0);
    } else {
      expect(body.revision).not.toBe(revision);
      await expect(alert.getByRole("heading")).toHaveText("Configuration conflict");
      await expect(name).toHaveValue(value ?? original);
    }
    return body;
  }

  async function reload(action: string, revision: string, expected: string) {
    const pending = page.waitForResponse(r => r.url().endsWith(endpoint) && r.request().method() === "GET");
    await button(action).press("Enter");
    const response = await pending;
    expect(response.status()).toBe(200);
    expect(await response.headerValue("etag")).toBe(revision);
    expect((await response.json()).fields).toContainEqual(expect.objectContaining({ path: "/name", value: expected }));
    await expect(alert).toHaveCount(0);
    await expect(name).toHaveValue(expected);
  }

  await enter(page);
  const baseline = await open("orca-save");
  expect((await put(save, baseline, 200)).revision).toBe(baseline);
  expect(fixture.run("check-original")).toBe(fixture.baseline);
  await name.fill("Temporary");
  await name.fill(original);
  expect((await put(save, baseline, 200, original)).revision).toBe(baseline);
  expect(fixture.run("check-original")).toBe(fixture.baseline);
  await name.fill("Orca changed");
  const changed = await put(save, baseline, 200, "Orca changed");
  expect(changed.revision).not.toBe(baseline);
  await reload("Reload configuration and discard edits", changed.revision, "Orca changed");
  fixture.run("check-saved");
  await page.screenshot({ path: info.outputPath("orca-saved.png"), fullPage: true });

  let reviewed = await open("orca-stale");
  await name.fill(draft);
  for (const [edit, action, disk] of [["first", save, "Disk one"], ["second", reapply, "Disk two"]]) {
    const before = fixture.run(edit);
    const conflict = await put(action, reviewed, 412, draft);
    expect(conflict.fields).toEqual([expect.objectContaining({
      path: "/name", yours: draft, on_disk: disk, on_disk_available: true,
    })]);
    await expect(alert.getByRole("link", { name: "Study name" })).toBeVisible();
    await expect(alert).toContainText(draft);
    await expect(alert).toContainText(disk);
    expect(fixture.run(`check-${edit}`)).toBe(before);
    reviewed = conflict.revision;
  }
  await page.screenshot({ path: info.outputPath("orca-second-conflict.png"), fullPage: true });
  const applied = await put(reapply, reviewed, 200, draft);
  expect(applied.revision).not.toBe(reviewed);
  await expect(name).toHaveValue(draft);
  await expect(hypothesis).toHaveValue("External two");
  fixture.run("check-reapplied");

  const untouched = await open("orca-noop");
  const noop = fixture.run("noop");
  const stale = await put(save, untouched, 412);
  expect(stale.fields ?? []).toEqual([]);
  expect(fixture.run("check-noop")).toBe(noop);
  await reload(discard, stale.revision, "Disk one");
  await expect(hypothesis).toHaveValue("External one");

  const valid = await open("orca-missing");
  await name.fill(draft);
  const omitted = fixture.run("omit");
  const missing = await put(save, valid, 412, draft);
  expect(missing.fields).toEqual([expect.objectContaining({
    path: "/name", yours: draft, on_disk_available: false,
    on_disk_presentation: expect.objectContaining({ Availability: "unavailable", Speakable: "On-disk field is unavailable" }),
  })]);
  expect(fixture.run("check-omitted")).toBe(omitted);
  await expect(alert).toContainText(draft);
  // Capture the current presentation gap separately from the API's unavailable evidence.
  await page.screenshot({ path: info.outputPath("orca-missing.png"), fullPage: true });
  expect(fixture.run("restore")).toBe(fixture.baseline);
  await reload(discard, valid, original);
  expect(fixture.run("check-restored")).toBe(fixture.baseline);
  expect(errors).toEqual([]);
});

test("late Go rejection cannot steal focus from a newer research view", async ({page}) => {
  test.skip(!local,"native response delay");
  await projects(page);
  await page.getByRole("link",{name:"Experiment",exact:true}).click();
  await page.getByRole("button",{name:"Run study",exact:true}).click();
  await expect(page.getByTestId("experiment-state")).toContainText(/Execution succeeded|finished/,{timeout:60_000});
  await page.getByRole("link",{name:"Results",exact:true}).click();
  await expect(page.locator("#runs tbody tr")).toHaveCount(8);
  await page.locator("#runs input[type=checkbox]").first().check();
  let release!:()=>void,received!:()=>void;
  const gate=new Promise<void>(r=>release=r),arrived=new Promise<void>(r=>received=r);
  await page.route("**/analysis?*",async route=>{if(!new URL(route.request().url()).searchParams.has("compare"))return route.continue();const response=await route.fetch();expect(response.status()).toBe(400);received();await gate;await route.fulfill({response});});
  await page.getByRole("button",{name:"Compare metrics",exact:true}).click();await arrived;
  await page.getByRole("link",{name:"Configuration",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Configuration",exact:true})).toBeFocused();
  const delivered=page.waitForResponse(r=>r.url().includes("compare="));release();await delivered;
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("heading",{name:"Configuration",exact:true})).toBeFocused();
});

test("pending native saves preserve newer drafts and cannot restore a closed project", async ({page}) => {
  test.skip(!local,"native save responses");await projects(page);
  const rows=page.getByLabel("Array rows",{exact:true});
  for(const changeProject of [false,true]) {
    let release!:()=>void,received!:()=>void;
    const gate=new Promise<void>(r=>release=r),arrived=new Promise<void>(r=>received=r);
    await page.route("**/configuration",async route=>{if(route.request().method()!=="PUT")return route.continue();const response=await route.fetch();expect(response.ok()).toBeTruthy();received();await gate;await route.fulfill({response});});
    await rows.fill(changeProject?"24":"16");await page.getByRole("button",{name:"Save design.yaml",exact:true}).click();await arrived;
    if(changeProject){await page.getByRole("link",{name:"Projects",exact:true}).first().click();await page.getByRole("button",{name:"Close project",exact:true}).click();}
    else await rows.fill("20");
    const delivered=page.waitForResponse(r=>r.request().method()==="PUT");release();await delivered;
    if(changeProject){await page.goBack();await expect(page.getByRole("heading",{name:"Configuration",exact:true})).toBeFocused();await expect(rows).toHaveCount(0);}
    else await expect(rows).toHaveValue("20");
    await page.unroute("**/configuration");
  }
});
