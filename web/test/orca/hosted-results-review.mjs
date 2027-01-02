// Standalone hosted tasks 4 and 11–13. Not a results import or an Orca verdict.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, watch, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect, firefox } from "@playwright/test";
import { preview } from "vite";
import { privateRoot, sha, withFixture } from "./fixture.mjs";
import { resultsOverlay } from "./results-fixture.mjs";

const serve = process.argv[2] === "--serve";
assert.equal(process.argv.length, serve ? 3 : 2, "Usage: node test/orca/hosted-results-review.mjs [--serve]");

const port = Number(process.env.AUTOWORK_PORT_BASE || 20200);
assert(Number.isInteger(port) && port > 0 && port <= 65535, "Invalid AUTOWORK_PORT_BASE");
const origin = `http://127.0.0.1:${port}`;
const oracle = JSON.parse(readFileSync("../workbench/server/testdata/orca/expected.json"));
const reference = oracle.scenarios["results-review"];
assert.equal(reference.revision, "results-review-v1");
assert.equal(reference.cells.length, 14);
assert.deepEqual(reference.records.map(r => r.index), [0, 1, 2, 3, 4, 5, 6, 7]);

// Independent schema-1 key order (experiment/identity.go). The local oracle's
// IDs use different versions and a different sweep; never use them here.
const keys = [];
for (const conductance_levels of [16, 30]) {
  for (const rows of [16, 32]) {
    for (const adc_bits of [4, 6]) {
      keys.push({
        schema_version: 1, model_version: "synthetic-orca-hosted-v1",
        design: {
          schema_version: 1,
          device: { material: "HZO", conductance_levels, g_min_s: 0.000001, g_max_s: 0.00003 },
          array: { rows, cols: 32, read_voltage_v: 0.2 },
          circuit: { adc_bits, dac_bits: 4, tia_gain_ohm: 10000, tech_node: "65nm" },
        },
        seed: 17 + keys.length, evaluator_version: "synthetic-results-review-v1", inputs: null,
      });
    }
  }
}
const ids = keys.map(key => sha(JSON.stringify(key)));
assert.equal(new Set(ids).size, 8);
const byIndex = indices => indices.map(i => ids[i]);
const zeros = [0, 1].sort((a, b) => ids[a].localeCompare(ids[b]));
const ascending = [...zeros, 2, 3, 4, 5, 6, 7];
const descending = [6, 5, 4, 3, 2, ...zeros, 7];

async function inspect(page, button) {
  const headers = await page.locator("#runs thead th").allTextContents();
  const detail = page.getByRole("heading", { name: "Run details and provenance" }).locator("+ pre");
  for (const expected of reference.records) {
    const { index, failure } = expected;
    const id = ids[index];
    const row = page.locator("#runs tbody tr").filter({ has: button(id) });
    const cell = name => {
      assert(headers.includes(name), `Missing column: ${name}`);
      return row.locator(":scope > *").nth(headers.indexOf(name));
    };
    await button(id).press("Enter");
    await expect(detail).toContainText(id);
    const { manifest, design, result } = JSON.parse(await detail.textContent());
    const key = keys[index];
    assert.equal(manifest.run_id, id);
    assert.equal(manifest.point_index, index);
    assert.equal(manifest.seed, key.seed);
    assert.equal(manifest.model_version, key.model_version);
    assert.equal(manifest.evaluator_version, key.evaluator_version);
    assert.deepEqual(design, key.design);
    assert.equal(result.status, failure ? "failed" : "success");
    assert.equal(manifest.status, result.status);
    await expect(cell("Status")).toHaveText(result.status);
    await expect(cell("Feasible")).toHaveText(expected.feasible ? "Yes" : "No");
    await expect(cell("Pareto")).toHaveText(expected.pareto ? "Yes" : "No");
    const metrics = result.metrics ?? [];
    if (failure) {
      assert.equal(result.failure.kind, failure);
      assert.deepEqual(metrics, []);
    } else {
      const names = ["area_um2", "energy_pj", "latency_ns", "latency_delta_ns", "marker", "polarization", "probe", "resistance"];
      if (index !== 2) names.unshift("current");
      assert.deepEqual(metrics.map(m => m.name).sort(), names.sort());
    }
    for (const metric of metrics) {
      const derived = metric.name === "latency_delta_ns";
      assert.equal(metric.model, oracle.model);
      assert.equal(metric.evidence, derived ? "derived" : oracle.evidence);
      assert.deepEqual(metric.assumptions, derived ? [...oracle.assumptions, reference.derived_assumption] : oracle.assumptions);
    }
    for (const [name, unit] of Object.entries(oracle.units)) {
      const metric = metrics.find(m => m.name === name);
      if (!failure) {
        assert.equal(metric.value, expected[name]);
        assert.equal(metric.unit, unit);
      }
      const display = failure ? "Not available" : `${expected[name]} ${unit === "um2" ? "µm²" : unit}`;
      await expect(cell(name).locator("[aria-hidden=true]")).toHaveText(display);
    }
    for (const c of reference.cells.filter(c => c.index === index)) {
      const metric = metrics.find(m => m.name === c.name);
      assert.equal(metric?.value, c.value);
      assert.equal(metric?.unit, c.unit);
      assert.equal(metric?.evidence, c.evidence);
      const value = cell(c.name);
      await expect(value.locator("[aria-hidden=true]")).toHaveText(c.display ?? "Not available");
      const spoken = c.speakable ?? `Not available: ${c.reason}`;
      await expect(value.locator(".sr-only")).toHaveText(spoken);
      await expect(value).toHaveAccessibleName(new RegExp(RegExp.escape(spoken)));
      await expect(value.locator("small").last()).toHaveText(`Evidence: ${c.evidence ?? "Not available"}`);
      if (metric) {
        await value.locator("summary").press("Enter");
        await expect(value.locator("li")).toHaveText(metric.assumptions);
      }
    }
    console.log("verified point", index, id, result.status);
  }
  await button("Close details").press("Enter");
}

async function choose(page, label, value) {
  const select = page.getByLabel(label);
  const options = await select.locator("option").allTextContents();
  assert(options.includes(value));
  await select.press("Home");
  for (let n = 0; n < options.indexOf(value); n++) await select.press("ArrowDown");
  await expect(select).toHaveValue(value);
}

async function results(page, button) {
  const apply = async (filter, desc = false) => {
    await choose(page, "Filter runs", filter);
    const checkbox = page.getByLabel("Descending");
    if (await checkbox.isChecked() !== desc) await checkbox.press("Space");
    await button("Apply query").press("Enter");
  };
  const next = () => button("Next runs").press("Enter");
  const checkPage = async (n, order, filter = "all") => {
    const direction = order === descending ? "descending" : "ascending";
    await expect(page.locator("#runs caption")).toHaveText(
      `Runs, page ${n} of ${Math.ceil(order.length / 2)}, sorted by energy_pj ${direction}, filter ${filter}, ${order.length} results`,
    );
    await expect(page.locator("#runs tbody button")).toHaveText(byIndex(order.slice(2 * n - 2, 2 * n)));
    const plot = page.getByRole("figure", { name: "Result plot" });
    const plotted = byIndex(order.filter(i => i !== reference.plot.omitted_index)).sort();
    await expect(plot).toContainText("Energy / Latency. all-filtered-runs");
    await expect(plot.locator("figcaption")).toContainText(
      `${plotted.length} of ${order.length} filtered runs plotted, ${order.length - plotted.length} omitted; filter ${filter}.`,
    );
    assert.deepEqual((await plot.locator("circle title").allTextContents()).sort(), plotted);
    if (!plotted.length) await expect(plot).toContainText("No filtered runs have comparable finite energy and latency");
  };
  await choose(page, "Sort runs", "energy_pj");
  await choose(page, "Page size", "2");
  for (const [filter, order] of [["all", ascending], ["all", descending], ["feasible", ascending.slice(0, 6)], ["failed", [7]]]) {
    await apply(filter, order === descending);
    for (let n = 1; n <= Math.ceil(order.length / 2); n++) {
      if (n > 1) await next();
      await checkPage(n, order, filter);
    }
  }
  const select = i => page.getByLabel(`Select run ${ids[i]}`).press("Space");
  const selected = indices => expect(page.locator("#selected-runs code")).toHaveText(byIndex(indices));
  const compare = async indices => {
    await selected(indices);
    await button("Compare metrics").press("Enter");
    await expect(page.locator("#comparison thead th.run-id")).toHaveText(byIndex(indices));
    const probe = page.locator("#comparison tr").filter({ hasText: "probe" });
    await expect(probe.locator("th")).toContainText(reference.comparison.probe);
    await expect(probe.locator(".sr-only")).toHaveText(indices.map(() => `Not available: ${reference.comparison.probe}`));
  };
  await apply("all");
  await checkPage(1, ascending);
  await select(0);
  await button("Compare metrics").press("Enter");
  await expect(page.getByRole("alert")).toContainText("comparison requires 2 to 4 distinct runs");
  await button("Dismiss error").press("Enter");
  await next();
  await select(2);
  await apply("pareto");
  await checkPage(1, [0], "pareto");
  await compare([0, 2]);
  await apply("all");
  await checkPage(1, ascending);
  await next();
  await checkPage(2, ascending);
  await next();
  await select(4);
  await compare([0, 2, 4]);
  await next();
  await select(7);
  await compare([0, 2, 4, 7]);
  const current = page.locator("#comparison tr").filter({ has: page.getByRole("rowheader", { name: /^current / }) });
  await expect(current.locator(".sr-only")).toHaveText([0, 2, 4, 7].map(i => {
    const cell = reference.cells.find(c => c.index === (i === 4 ? 0 : i) && c.name === "current");
    return cell.speakable ?? `Not available: ${cell.reason}`;
  }));
  await select(6);
  await expect(page.getByTestId("selection-status")).toContainText("A fifth run was refused; the first four remain selected.");
  await selected([0, 2, 4, 7]);
  await expect(page.getByLabel(`Select run ${ids[6]}`)).not.toBeChecked();
  const screenshots = mkdtempSync(join(tmpdir(), "orca-results-screens-"));
  await page.screenshot({ path: join(screenshots, `${page.context().browser().browserType().name()}.png`), fullPage: true });
  await button(`Remove ${ids[7]}`).press("Enter");
  await selected([0, 2, 4]);
  await button("Previous runs").press("Enter");
  await checkPage(3, ascending);
  console.log("both tie orders, filters, plot IDs, comparisons 2/3/4, refusal and removal verified");
}

async function journey(browser, synthetic) {
  const context = await browser.newContext({ acceptDownloads: false, serviceWorkers: "block" });
  context.setDefaultTimeout(15_000);
  const page = await context.newPage();
  const errors = [];
  const reads = new Set();
  context.on("request", request => {
    const url = new URL(request.url());
    const allowed = /^\/(projects|results|assets\/[\w-]+\.(js|css)|engine\/(manifest\.json|hysteresis-worker\.mjs|wasm_exec\.js|research\.wasm))$/;
    if (url.origin !== origin || request.method() !== "GET" || request.postData() !== null ||
        url.search || (url.protocol !== "blob:" && !allowed.test(url.pathname))) errors.push(request.url());
    reads.add(url.pathname);
  });
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("download", () => errors.push("unexpected download"));
  page.on("websocket", () => errors.push("unexpected socket"));
  const button = name => page.getByRole("button", { name, exact: true });
  const link = name => page.getByRole("link", { name, exact: true }).first().press("Enter");
  await page.goto(origin + "/projects");
  if (synthetic) {
    await page.getByLabel("Import study byte bundle").setInputFiles(
      ["project", "design", "sweep"].map(name => `../workbench/moduleapi/research/example/${name}.yaml`),
    );
    await expect(page.getByRole("alert")).toContainText("SYNTHETIC Results: only Open small example is allowed", { timeout: 20_000 });
    await expect(button("Close project")).toHaveCount(0);
    await button("Dismiss error").press("Enter");
  }
  await button("Open small example").press("Enter");
  await expect(page.getByTestId("research-status")).toHaveText("Project opened", { timeout: 20_000 });
  const label = synthetic ? "SYNTHETIC Orca Results. Evidence: SYNTHETIC test only; not measurements" : "HZO Device-Array-Circuit Study. Evidence: Simulation only";
  await expect(page.locator(".research")).toContainText(label);
  await link("Continue to Configuration");
  await button("Validate configuration").press("Enter");
  await expect(page.getByTestId("validation")).toHaveText("Configuration valid: 8 points");
  await link("Continue to Experiment");
  await button("Run study").press("Enter");
  await expect(page.locator(".research dl dd")).toHaveText(["finished", "8", "8", "0", synthetic ? "1" : "0", "0", "complete"]);
  await expect(page.getByTestId("experiment-state")).toContainText("Execution succeeded");
  if (synthetic) {
    const c = reference.counts;
    await expect(page.getByTestId("experiment-state")).toContainText(
      `Analysis: ${c.success} successful runs, ${c.failed} failed runs, ${c.feasible} feasible, ${c.infeasible} infeasible, ${c.unusable} unusable, ${c.pareto} Pareto.`,
    );
  }
  await link("View study results");
  await expect(page.locator("#runs tbody tr")).toHaveCount(8);
  await expect(page.locator(".research")).toContainText(label);
  if (synthetic) {
    await inspect(page, button);
    await results(page, button);
  } else {
    await expect(page.locator(".research")).not.toContainText(/synthetic/i);
    await expect(page.locator("#runs thead th")).toHaveText(["Select", "Run ID / inspect", "Status", "Feasible", "Pareto", "area_um2", "energy_pj", "latency_ns", "tia_snr_db"]);
    const normal = keys.map(key => sha(JSON.stringify({ ...key, model_version: "fecim-system-v1", evaluator_version: "fecim-system-v1" })));
    assert.deepEqual((await page.locator("#runs tbody button").allTextContents()).sort(), normal.sort());
    await choose(page, "Filter runs", "failed");
    await button("Apply query").press("Enter");
    await expect(page.locator("#runs caption")).toHaveText("Runs, page 1 of 1, sorted by run_id ascending, filter failed, 0 results");
    await expect(page.locator("#runs tbody tr")).toHaveCount(0);
  }
  assert.deepEqual(await context.storageState({ indexedDB: true }), { cookies: [], origins: [] });
  assert.deepEqual(await page.evaluate(async () => [...Object.keys(sessionStorage), ...await caches.keys()]), []);
  await page.reload();
  await expect(page.getByText("No study is open.", { exact: true })).toBeVisible();
  assert(reads.has("/engine/research.wasm"));
  assert.deepEqual(errors, []);
  console.log("eight points, static reads only, empty storage and reload");
  await context.close();
}

async function check(outDir, expected, synthetic) {
  const server = await preview({ configLoader: "native", build: { outDir }, preview: { host: "127.0.0.1", port, strictPort: true } });
  try {
    const read = async name => {
      const response = await fetch(`${origin}/engine/${name}`, { redirect: "error", signal: AbortSignal.timeout(10_000) });
      assert.equal(response.status, 200);
      return Buffer.from(await response.arrayBuffer());
    };
    assert.deepEqual(JSON.parse(await read("manifest.json")), expected);
    assert.equal(sha(await read("research.wasm")), expected.assets["research.wasm"]);
    if (serve) {
      console.log(`TEST ONLY — synthetic Results: ${origin}/projects (Ctrl+C to stop)`);
      await new Promise(resolve => {
        const timer = setTimeout(() => {
          console.log("30-minute preview ended");
          resolve();
        }, 30 * 60_000);
        process.once("SIGINT", () => { clearTimeout(timer); resolve(); });
      });
      return;
    }
    for (const engine of [firefox, chromium]) {
      const executablePath = process.env[`PLAYWRIGHT_${engine.name().toUpperCase()}_EXECUTABLE`];
      const browser = await engine.launch({ executablePath, timeout: 30_000 });
      try {
        console.log(engine.name(), browser.version(), synthetic ? "synthetic" : "normal");
        await journey(browser, synthetic);
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
}

async function exercise({ dist, original, copy, marked }) {
  // A prior marked copy is not a fresh normal candidate. Exercise the whole
  // rejection path, including its own fingerprint subprocess, under the watch.
  if (!serve) await assert.rejects(withFixture(assert.fail, resultsOverlay, copy), /Stale Research identity/);
  await check(copy, marked, true);
  if (!serve) await check(dist, original, false);
}

// Go removes its work directories before returning. Flush the Linux watcher
// through a sentinel after each synchronous subprocess, not a directory listing.
async function checkIsolation() {
  const sandbox = privateRoot();
  const inherited = mkdtempSync(join(sandbox, "inherited-"));
  const previous = process.env.GOTMPDIR;
  process.env.GOTMPDIR = inherited;
  const events = [];
  const watcher = watch(inherited, (_, name) => {
    if (name?.startsWith("go-build")) events.push(name);
  });
  const flush = marker => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Missing temporary directory watch event")), 5000);
    const seen = (_, name) => {
      if (name !== marker) return;
      clearTimeout(timer);
      watcher.off("change", seen);
      rmSync(join(inherited, marker));
      resolve();
    };
    watcher.on("change", seen);
    writeFileSync(join(inherited, marker), "");
  });
  try {
    execFileSync(process.execPath, ["src/build/build.mjs", "--fingerprint"], {
      env: { ...process.env, TMPDIR: sandbox }, timeout: 120_000,
    });
    await flush("control");
    assert(events.length > 0, "Observer missed unredirected Go build");
    events.length = 0;
    try {
      await withFixture(exercise, resultsOverlay);
    } finally {
      await flush("setup");
      assert.deepEqual(events, [], "Go escaped private setup directory");
      console.log("Go watch control positive; no inherited go-build events during setup");
    }
  } finally {
    watcher.close();
    if (previous === undefined) delete process.env.GOTMPDIR;
    else process.env.GOTMPDIR = previous;
    rmSync(sandbox, { recursive: true, force: true });
  }
}

if (serve) await withFixture(exercise, resultsOverlay);
else await checkIsolation();
