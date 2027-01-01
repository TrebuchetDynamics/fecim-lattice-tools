// Standalone task 16 check; deliberately outside Playwright/Node discovery.
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, expect, firefox } from "@playwright/test";
import { preview } from "vite";
import { sha, withFixture } from "./fixture.mjs";

const port = Number(process.env.AUTOWORK_PORT_BASE || 20200);
assert(Number.isInteger(port) && port > 0 && port <= 65535, "Invalid AUTOWORK_PORT_BASE");
const origin = `http://127.0.0.1:${port}`;

async function journey(browser, checkpoint) {
  const context = await browser.newContext({ acceptDownloads: false, serviceWorkers: "block" });
  context.setDefaultTimeout(10_000);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("download", () => errors.push("unexpected download"));
  page.on("websocket", () => errors.push("unexpected WebSocket"));
  const staticRead =
    /^\/(projects|results|assets\/[\w-]+\.(js|css)|engine\/(manifest\.json|hysteresis-worker\.mjs|wasm_exec\.js|research\.wasm|docs\.wasm)|docs-manifest\.json|docs-content\/[\w-]+\.json)$/;
  context.on("request", (request) => {
    const url = new URL(request.url());
    if (
      url.origin !== origin ||
      request.method() !== "GET" ||
      request.postData() !== null ||
      (url.protocol !== "blob:" && (url.search || !staticRead.test(url.pathname)))
    )
      errors.push(`unexpected ${request.method()} ${url.pathname}`);
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const link = (name) => page.getByRole("link", { name, exact: true }).first();
  const progress = page.locator(".research dl dd");
  const state = page.getByTestId("experiment-state");
  const cancel = button("Cancel experiment");
  const open = async () => {
    await button("Open small example").press("Enter");
    await link("Experiment").press("Enter");
    await expect(state).toHaveText("No execution started");
    await expect(progress).toHaveCount(0);
    await expect(cancel).toBeDisabled();
  };
  const running = async () => {
    await expect(progress).toHaveText(["running", "8", "1", "0", "0", "0", "unavailable"]);
    await expect(cancel).toBeEnabled();
    await expect(button("Run study")).toBeDisabled();
    console.log("running 1/8, Cancel enabled");
  };
  const checkStorage = async () => {
    assert.deepEqual(await context.storageState({ indexedDB: true }), { cookies: [], origins: [] });
    // Playwright's storageState omits sessionStorage and Cache Storage.
    assert.deepEqual(
      await page.evaluate(async () => ({ session: Object.keys(sessionStorage), caches: await caches.keys() })),
      { session: [], caches: [] },
    );
  };
  const run = async () => {
    await button("Run study").press("Enter");
    if (checkpoint) {
      await running();
      await delay(1100); // span two 500 ms owner polls, not a deadline for pressing Cancel
      await running();
      await link("Documentation").press("Enter");
      await expect(page.getByRole("article", { name: "Document reader" })).toBeVisible();
      await page.goBack();
      await expect(page.getByRole("heading", { name: "Experiment", exact: true })).toBeVisible();
      await running();
      await cancel.press("Enter");
      await expect(progress).toHaveText(["cancelled", "8", "1", "0", "0", "7", "partial"]);
      await expect(state).toContainText(
        "Execution cancelled: 1 of 8 points committed; 0 reused, 0 failed, 7 cancelled. Results partial.",
      );
    } else {
      await expect(progress).toHaveText(["finished", "8", "8", "0", "0", "0", "complete"]);
    }
    await expect(cancel).toBeDisabled();
    console.log(await state.innerText());
    await link("View study results").press("Enter");
    await expect(page.locator("#runs tbody tr")).toHaveCount(checkpoint ? 1 : 8);
    console.log("retained rows:", await page.locator("#runs tbody tr").count());
    await checkStorage();
  };
  await page.goto(origin + "/projects");
  await open();
  await run();
  if (checkpoint) {
    await link("Projects").press("Enter");
    await button("Close project").press("Enter");
    await expect(page.getByTestId("research-status")).toContainText("Study closed");
    await open();
    await run();
  }
  await page.reload();
  await expect(page.getByText("No study is open.", { exact: true })).toBeVisible();
  await expect(page.locator("#runs")).toHaveCount(0);
  await checkStorage();
  assert.deepEqual(errors, []);
  console.log("reload empty; only same-origin static reads; no downloads or stored data observed");
  await context.close();
}

const serve = process.argv[2] === "--serve";
assert.equal(process.argv.length, serve ? 3 : 2, "Usage: node test/orca/hosted-cancel.mjs [--serve]");

async function check(outDir, expected, checkpoint) {
  const server = await preview({
    configLoader: "native",
    build: { outDir },
    preview: { host: "127.0.0.1", port, strictPort: true },
  });
  try {
    const read = async (name) => {
      const response = await fetch(`${origin}/engine/${name}`, {
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      assert.equal(response.status, 200);
      return Buffer.from(await response.arrayBuffer());
    };
    assert.deepEqual(JSON.parse(await read("manifest.json")), expected);
    const digest = sha(await read("research.wasm"));
    assert.equal(digest, expected.assets["research.wasm"]);
    console.log("served Research SHA-256", digest);
    if (serve) {
      console.log(`TEST ONLY — Orca task 16: ${origin}/projects (Ctrl+C to stop)`);
      await new Promise((resolve) => process.once("SIGINT", resolve));
      return;
    }
    for (const engine of [firefox, chromium]) {
      const executablePath = process.env[`PLAYWRIGHT_${engine.name().toUpperCase()}_EXECUTABLE`];
      const browser = await engine.launch({ executablePath, timeout: 30_000 });
      try {
        console.log(engine.name(), browser.version(), checkpoint ? "checkpoint required" : "normal");
        await journey(browser, checkpoint);
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
}

await withFixture(async ({ dist, original, copy, marked }) => {
  await check(copy, marked, true);
  if (!serve) await check(dist, original, false);
});
