// Static only. Never stage this build or serve a grant from this directory.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { build, preview } from "vite";

export const port = Number(process.env.AUTOWORK_PORT_BASE) + 16;
export const origin = `http://127.0.0.1:${port}`;
export const sha = bytes => createHash("sha256").update(bytes).digest("hex");

export async function withStalePreview(exercise) {
  assert(Number.isInteger(port) && port > 1040 && port <= 65535);
  using temp = mkdtempDisposableSync(join(process.env.TMPDIR, "stale-"));
  const options = { mode: "local-app", build: { outDir: temp.path }, logLevel: "silent" };
  const { UI } = JSON.parse(readFileSync("node_modules/.fecim/manifest.json", "utf8"));
  const synthetic = sha("orca-stale:" + UI);
  assert.notEqual(synthetic, UI);
  await build({ ...options, define: { __FECIM_UI__: JSON.stringify(synthetic) } });
  console.log(`UI ${UI}; synthetic UI ${synthetic}`);
  const server = await preview({
    ...options,
    preview: { host: "127.0.0.1", port, strictPort: true, headers: { "Cache-Control": "no-store" } },
  });
  try {
    await exercise();
  } finally {
    await server.close();
  }
}

if (import.meta.main) {
  try {
    await withStalePreview(async () => {
      const terminal = createInterface({ input: process.stdin, output: process.stdout });
      try {
        await terminal.question(`Static only: ${origin}/projects. After navigating Home, press Enter to stop.\n`,
          { signal: AbortSignal.timeout(600_000) });
      } finally {
        terminal.close();
      }
    });
    console.log("Static preview stopped.");
  } catch {
    console.error("Preview failed or expired. Check the local build, TMPDIR and assigned ports; start over.");
    process.exitCode = 1;
  }
}
