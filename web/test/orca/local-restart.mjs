// Opt-in only: library contexts, no Playwright runner traces, video or screenshots.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempDisposableSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createInterface } from "node:readline";
import { join } from "node:path";
import { chromium, expect, firefox } from "@playwright/test";
import config from "../../playwright.config.mjs";
import { origin, port, sha, withStalePreview } from "./stale-preview.mjs";

const binary = process.argv[2];
const roots = origin + "/api/v1/roots";
const mismatch = "Local/UI fingerprint mismatch; rebuild and reload";
let step = "check build, private TMPDIR and assigned port range";

async function serve(grant, exercise) {
  const child = spawn(binary, ["serve", "--root", grant, "--port", String(port)], {
    stdio: ["ignore", "pipe", "ignore"],
  });
  const closed = new Promise(resolve => child.once("close", resolve));
  const stop = () => child.kill("SIGTERM");
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  try {
    step = "wait for embedded server on reserved loopback port";
    const link = await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", reject);
      createInterface({ input: child.stdout }).on("line", line => {
        if (line.startsWith(origin + "/#bootstrap=")) resolve(line);
      });
      AbortSignal.timeout(15_000).addEventListener("abort", reject);
    });
    await exercise(link);
  } finally {
    stop();
    const force = setTimeout(() => child.kill("SIGKILL"), 10_000);
    const code = await closed;
    clearTimeout(force);
    process.off("SIGTERM", stop);
    process.off("SIGINT", stop);
    assert.equal(code, 0);
  }
}

async function signIn(page, link) {
  step = "authenticate fresh link and reach Hysteresis";
  await page.goto(link);
  await expect(page.getByLabel("Material", { exact: true })).toBeEnabled({ timeout: 20_000 });
}

function enter(page, role, name) {
  return page.getByRole(role, { name, exact: true }).first().press("Enter");
}

async function observe(page, url, action, status) {
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url() === url && r.request().method() === "GET"),
    action(),
  ]);
  assert.equal(response.status(), status);
  return response;
}

function starts(request) {
  return request.method() === "POST" && /^\/api\/v1\/projects\/[^/]+\/experiments$/.test(new URL(request.url()).pathname);
}

async function run(page, reused) {
  step = `settle eight points with ${reused} reused`;
  await enter(page, "link", "Experiment");
  const [response] = await Promise.all([
    page.waitForResponse(r => starts(r.request())),
    enter(page, "button", "Run study"),
  ]);
  assert.equal(response.status(), 202);
  const { id } = await response.json();
  assert(id);
  await expect(page.getByTestId("experiment-state")).toContainText(
    `Execution succeeded: 8 of 8 points committed; ${reused} reused, 0 failed, 0 cancelled`,
    { timeout: 60_000 },
  );
  return id;
}

async function stored(page) {
  step = "read eight distinct stored run IDs";
  await enter(page, "link", "Results");
  const buttons = page.locator("#runs tbody th button");
  await expect(buttons).toHaveCount(8);
  const ids = (await buttons.allTextContents()).sort();
  assert(ids.every(id => /^[a-f0-9]{64}$/.test(id)));
  assert.equal(new Set(ids).size, 8);
  return ids;
}

async function restart(context, grant) {
  const a = await context.newPage();
  const button = a.getByRole("button", { name: "Reconnect authoritative state" });
  const reconnect = () => button.press("Enter");
  const focused = () => button.and(a.locator(":focus")).count();
  const status = a.getByTestId("research-status");
  let posts = 0;
  context.on("request", r => {
    if (starts(r)) posts++;
  });
  const name = "orca-restart";
  let execution, ids;
  await serve(grant, async link => {
    await signIn(a, link);
    step = "create disposable starter study";
    await enter(a, "link", "Projects");
    await a.getByLabel("Project name", { exact: true }).fill(name);
    await expect(a.getByRole("button", { name: "Create project" })).toBeEnabled();
    await enter(a, "button", "Create project");
    await expect(status).toHaveText("Project opened");
    execution = origin + "/api/v1/experiments/" + await run(a, 0);
    ids = await stored(a);
    console.log("Stored IDs", ids.join(" "));
    await enter(a, "link", "Experiment");
    await expect(button).toBeEnabled();
  });
  await serve(grant, async link => {
    step = "reconnect after restart: old execution GET must return 401";
    await observe(a, execution, reconnect, 401);
    await expect(status).toContainText("Connection interrupted.");
    await expect(status).toContainText("Authentication required; renew launch link in terminal");
    console.log("401: Reconnect focused =", Boolean(await focused()));
    const b = await context.newPage();
    await signIn(b, link);
    await a.bringToFront();
    step = "reconnect with fresh session: old execution GET must return 404";
    await observe(a, execution, reconnect, 404);
    await expect(status).toContainText("Execution is no longer known after restart or eviction. Reopen the project and inspect integrity-checked stored runs; no terminal outcome is assumed.");
    await expect(a.getByText("Unknown — execution no longer known", { exact: true })).toBeVisible();
    assert.equal(posts, 1);
    console.log("404: unknown, no new start; Reconnect focused =", Boolean(await focused()));
    const oldText = await a.getByTestId("experiment-state").innerText();
    const live = await a.locator("#root > [role=status]").allTextContents();
    console.log("Retained success text (not speech or a new outcome):",
      "experiment =", oldText.includes("Execution succeeded"),
      "live region =", live.some(t => t.includes("Execution succeeded")));
    step = "reopen same project in new tab";
    await b.bringToFront();
    await enter(b, "link", "Projects");
    await b.getByLabel("Relative project path", { exact: true }).fill(name);
    await expect(b.getByRole("button", { name: "Open project" })).toBeEnabled();
    await enter(b, "button", "Open project");
    await expect(b.getByTestId("research-status")).toHaveText("Project opened");
    assert.deepEqual(await stored(b), ids);
    step = "verify integrity before rerun";
    await enter(b, "button", "Verify stored runs");
    await expect(b.getByTestId("result-action")).toContainText("Verified stored runs using Go integrity review");
    assert.equal(posts, 1);
    await run(b, 8);
    assert.equal(posts, 2);
  });
  console.log("PASS same eight IDs, verified, eight reused");
}

async function stale(context, grant, manifest) {
  const a = await context.newPage();
  const alert = a.getByRole("alert");
  let writes = 0;
  context.on("request", request => {
    if (request.method() !== "GET" && request.url().startsWith(origin + "/api/v1/projects")) writes++;
  });
  step = "load static Projects without an API";
  let documents = 0;
  a.on("request", r => { if (r.isNavigationRequest()) documents++; });
  await withStalePreview(async () => {
    const html = await observe(a, roots, () => a.goto(origin + "/projects"), 200);
    assert.match(html.headers()["content-type"], /text\/html/);
    await expect(alert).toContainText("Action failed");
    await expect(alert).toContainText(/JSON/);
    await expect(alert).not.toContainText(mismatch);
    await enter(a, "link", "FeCIM Lattice Tools");
    await expect(a.getByRole("heading", { name: "Research workbench" })).toBeFocused();
  });
  await serve(grant, async link => {
    await signIn(await context.newPage(), link);
    await a.bringToFront();
    step = "retry Projects in the retained tab against authenticated roots";
    const response = await observe(a, roots, () => enter(a, "link", "Projects"), 200);
    const info = await response.json();
    assert.equal(info.UI, manifest.UI);
    assert.deepEqual(info.identity, manifest.identity);
    console.log("Static roots HTML, then authenticated roots 200 with matching server UI/core");
    step = `expect alert: ${mismatch}`;
    await expect(alert).toContainText(mismatch);
    await expect(alert).toBeFocused();
    await expect(a.getByRole("button", { name: "Create project" })).toBeDisabled();
    assert.equal(documents, 1);
    step = "reload matching Projects";
    await observe(a, roots, () => a.reload(), 200);
    await expect(a.getByRole("button", { name: "Create project" })).toBeEnabled();
    await expect(alert).toHaveCount(0);
  });
  assert.equal(writes, 0);
  assert.deepEqual(readdirSync(grant), []);
  console.log("PASS authenticated mismatch, reload, no project writes");
}

// Hash file names and contents, including additions/deletions, outside the private preview.
function normalAssets() {
  const hashes = {};
  for (const root of ["dist-local", "node_modules/.fecim", "../internal/browserui/assets"]) {
    for (const name of readdirSync(root, { recursive: true }).sort()) {
      const file = join(root, name);
      if (statSync(file).isFile()) hashes[file] = sha(readFileSync(file));
    }
  }
  return sha(JSON.stringify(hashes));
}

try {
  assert(binary && Number.isInteger(port) && port > 1040 && port <= 65535);
  assert(!process.env.DEBUG && !process.env.PWDEBUG, "Disable browser debugging before authentication");
  const manifest = JSON.parse(readFileSync("../internal/browserui/assets/local-manifest.json", "utf8"));
  const before = normalAssets();
  const digest = sha(readFileSync(binary));
  console.log("Source HEAD", execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", timeout: 5000 }).trim());
  console.log("Binary", digest, "core", manifest.identity.build, "normal assets", before);
  for (const engine of [firefox, chromium]) {
    step = `launch ${engine.name()}`;
    const project = config.projects.find(p => p.name === `desktop-${engine.name()}`);
    const browser = await engine.launch(project.use.launchOptions ?? config.use.launchOptions);
    try {
      console.log(engine.name(), browser.version());
      for (const scenario of [restart, stale]) {
        const context = await browser.newContext();
        context.setDefaultTimeout(15_000);
        let errors = 0;
        context.on("weberror", () => errors++);
        using grant = mkdtempDisposableSync(join(process.env.TMPDIR, "grant-"));
        try {
          await scenario(context, grant.path, manifest);
          assert.equal(errors, 0);
        } finally {
          await context.close();
        }
      }
    } finally {
      await browser.close();
    }
  }
  step = "check normal assets";
  assert.equal(normalAssets(), before);
  assert.equal(sha(readFileSync(binary)), digest);
  console.log("PASS binary and normal assets unchanged");
} catch (error) {
  // Raw Playwright exceptions may include launch URLs or private paths.
  const line = error?.stack?.match(/local-restart\.mjs:\d+/)?.[0] ?? "setup";
  console.error(`FAIL ${step} (${line})`);
  process.exitCode = 1;
}
