// Standalone task 16 setup check. Run from web/ after npm run build:hosted.
import assert from "node:assert/strict";
import { hash } from "node:crypto";
import {
  cpSync, lstatSync, mkdtempDisposableSync, readdirSync, readFileSync,
  realpathSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { chromium, expect, firefox } from "@playwright/test";
import { preview } from "vite";
import config from "../../playwright.config.mjs";

const port = Number(process.env.AUTOWORK_PORT_BASE || 20200);
assert(Number.isInteger(port) && port > 0 && port <= 65535, "Invalid AUTOWORK_PORT_BASE");
const origin = `http://127.0.0.1:${port}`;
const documents = (dir) => ["project.yaml", "design.yaml", "sweep.yaml"].map(name => join("..", dir, name));

const wasm = "engine/research.wasm";
const sha = bytes => hash("sha256", bytes);

// Include every file, not just the manifest's engine assets. Never follow links.
function inventory(root) {
  const files = {};
  function visit(path) {
    const file = join(root, path);
    const stat = lstatSync(file);
    if (stat.isDirectory()) {
      for (const name of readdirSync(file).sort()) visit(join(path, name));
    } else {
      assert(stat.isFile(), `Not a regular file: ${file}`);
      files[path] = sha(readFileSync(file));
    }
  }
  visit("");
  return files;
}

const candidate = inventory("dist");
const manifest = JSON.parse(readFileSync("dist/engine/manifest.json"));
assert.equal(manifest.modules.research.wasm, "research.wasm");
const bytes = readFileSync(join("dist", wasm));
assert.equal(sha(bytes), manifest.assets[manifest.modules.research.wasm]);
assert.equal(sha(bytes), candidate[wasm]);
const missing = { ...candidate };
delete missing[wasm];
console.log("SHA-256 candidate", sha(JSON.stringify(candidate)), "fixture", sha(JSON.stringify(missing)));
console.log("manifest", candidate["engine/manifest.json"], wasm, bytes.length, candidate[wasm]);

async function checkServed(expected) {
  const response = await fetch(`${origin}/${wasm}`, { redirect: "error", signal: AbortSignal.timeout(10_000) });
  const digest = sha(Buffer.from(await response.arrayBuffer()));
  console.log("GET", wasm, response.status, response.headers.get("content-type"), digest);
  assert.equal(response.status, 200);
  assert.equal(digest, candidate[expected]);
}

async function journey(browser, restore) {
  const context = await browser.newContext();
  context.setDefaultTimeout(10_000);
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  context.on("request", request => {
    const url = new URL(request.url());
    if (url.protocol === "blob:" && url.origin === origin) return;
    const path = url.pathname.slice(1);
    const allowed = ["projects", "results"].includes(path) || Object.hasOwn(candidate, path);
    if (url.origin !== origin || !allowed || url.search || request.method() !== "GET" || request.postData() !== null)
      errors.push(`${request.method()} ${url}`);
    requests.push(path);
  });
  const loads = () => requests.filter(path => path === wasm).length;
  page.on("websocket", socket => errors.push(socket.url()));
  page.on("console", message => {
    if (message.type() !== "error") return;
    const url = message.location().url;
    // Chromium automatically probes this absent icon, outside app requests.
    if (url === origin + "/favicon.ico" && message.text().includes("404"))
      console.log("Browser favicon.ico 404");
    else errors.push([url, message.text()]);
  });
  let workers = 0;
  page.on("worker", () => workers++);
  page.on("pageerror", error => errors.push(error.message));
  page.on("download", file => errors.push(file.suggestedFilename()));
  const main = page.getByRole("main");
  const button = name => main.getByRole("button", { name, exact: true });
  const link = name => page.getByRole("link", { name, exact: true }).first().press("Enter");
  const open = () => button("Open small example").press("Enter");
  const alert = main.getByRole("alert");
  const empty = async () => {
    await expect(button("Reset research Worker")).toBeEnabled();
    await expect(main.getByRole("heading", { name: "Current project" })).toHaveCount(0);
    await expect(main.getByRole("link", { name: "Continue to Configuration" })).toHaveCount(0);
    await expect(main.getByTestId("research-status")).not.toContainText(/opened|succeeded/);
  };
  const validate = async () => {
    await expect(main.getByTestId("research-status")).toHaveText("Project opened");
    await link("Continue to Configuration");
    await button("Validate configuration").press("Enter");
    await expect(main.getByTestId("validation")).toHaveText("Configuration valid: 8 points");
  };

  await page.goto(origin + "/projects");
  await empty();
  assert.equal(loads(), 0);
  await open();
  await expect(alert).toBeVisible();
  await expect(alert.locator("p")).toHaveText(
    "Browser Worker interrupted; execution outcome unknown. Discard the interrupted study to retry. Error: asset hash mismatch",
  );
  const failure = await alert.innerText();
  console.log(failure);
  await empty();
  await link("Documentation");
  await expect(main.getByRole("article", { name: "Document reader" })).toContainText("Ferroelectric CIM");
  await link("Projects");
  await empty();
  assert.equal(loads(), 1);
  const beforeRetry = workers;
  await restore();
  await open();
  await expect(alert).toHaveText(failure, { useInnerText: true });
  await empty();
  assert.equal(loads(), 1, "faulted retry must not refetch");
  assert.equal(workers, beforeRetry);
  await button("Reset research Worker").press("Enter");
  await expect(alert).toHaveCount(0);
  await open();
  await validate();
  assert.equal(loads(), 2);
  assert.equal(workers, beforeRetry + 1, "reset and open must start a new Worker");
  await link("Projects");
  await button("Close project").press("Enter");
  await empty();

  const input = main.getByLabel("Import study byte bundle", { exact: true });
  await input.setInputFiles(documents("examples/research-design-workbench"));
  await expect(alert).toBeVisible();
  await expect(alert.locator("p")).toHaveText("sweep.yaml: sweep exceeds admitted dimension");
  console.log(await alert.innerText());
  await empty();
  await input.setInputFiles(documents("workbench/moduleapi/research/example"));
  await validate();
  await link("Continue to Experiment");
  const state = main.getByTestId("experiment-state");
  await expect(state).toHaveText("No execution started");
  await button("Run study").press("Enter");
  await expect(state).toContainText("Execution succeeded: 8 of 8 points committed; 0 reused, 0 failed, 0 cancelled", { timeout: 60_000 });
  console.log(await state.innerText());
  await link("View study results");
  const rows = main.locator("#runs tbody tr");
  await expect(rows).toHaveCount(8);
  const noStorage = async () => {
    assert.deepEqual(await context.storageState({ indexedDB: true }), { cookies: [], origins: [] });
    assert.equal(await page.evaluate(() => sessionStorage.length), 0);
    assert.deepEqual(await page.evaluate(() => caches.keys()), []);
  };
  await noStorage();
  await page.reload();
  await expect(main.getByText("No study is open.", { exact: true })).toBeVisible();
  await expect(rows).toHaveCount(0);
  await noStorage();
  assert.equal(context.pages().length, 1);
  assert.deepEqual(errors, []);
  console.log(`PASS: fault, docs, retry, reset, 8 points, dimension rejection, 8 rows, empty reload; ${requests.length} static reads`);
}

async function fixture(engine) {
  const base = resolve(tmpdir());
  assert.equal(realpathSync(base), base, "Use a physical TMPDIR");
  assert(!base.startsWith(resolve("dist")), "TMPDIR must be outside dist");
  using temp = mkdtempDisposableSync(join(base, "research-"));
  const root = join(temp.path, "site");
  cpSync("dist", root, {
    recursive: true, force: false, errorOnExist: true,
    filter: file => file !== join("dist", wasm),
  });
  assert.deepEqual(inventory(root), missing);
  const server = await preview({
    build: { outDir: root },
    preview: { host: "127.0.0.1", port, strictPort: true },
  });
  async function restore() {
    assert.deepEqual(inventory(root), missing);
    writeFileSync(join(root, wasm), bytes, { flag: "wx" });
    assert.deepEqual(inventory(root), candidate);
    await checkServed(wasm);
  }
  try {
    await checkServed("index.html"); // Vite SPA fallback, not a 404.
    if (!engine) {
      console.log(`${origin}/projects — serving ${root}`);
      using terminal = createInterface({ input: process.stdin, output: process.stdout });
      const signal = AbortSignal.timeout(30 * 60_000);
      assert.equal(await terminal.question("Type restore after checking Documentation: ", { signal }), "restore");
      await restore();
      assert.equal(await terminal.question("Type quit to stop and clean up: ", { signal }), "quit");
    } else {
      const desktop = config.projects.find(p => p.name === `desktop-${engine.name()}`);
      const browser = await engine.launch(desktop.use.launchOptions ?? config.use.launchOptions);
      try {
        console.log(engine.name(), browser.version());
        await journey(browser, restore);
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
    assert.deepEqual(inventory("dist"), candidate);
  }
}

if (process.argv[2] === "--manual") await fixture();
else for (const engine of [firefox, chromium]) await fixture(engine);
