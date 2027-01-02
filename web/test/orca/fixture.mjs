import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";

// Keep even the intermediate Go linker output private inside the fresh 0700 root.
process.umask(0o077);
const repo = resolve(import.meta.dirname, "../../..");
const hosted = join(repo, "web/dist");
const bridge = join(repo, "workbench/moduleapi/research/bridge.go");
const manifest = "engine/manifest.json";
const wasm = "engine/research.wasm";
export const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

function instrument(source) {
  const start = "\tyield := func(ctx context.Context) error {";
  const wait = "\t\tb.mu.Unlock()\n\t\ttimer := time.NewTimer(time.Millisecond)";
  for (const anchor of [start, wait])
    assert.equal(source.split(anchor).length, 2, "Missing or ambiguous PointYield anchor");
  assert.equal(
    sha(source),
    "23805b15eed77aa2deb25db9b8cf84901083d92619c134fa46fee83cec50397a",
    "Research bridge drift; recheck the checkpoint before use",
  );
  return source.replace(start, "\tyields := 0\n" + start).replace(
    wait,
    `\t\tb.mu.Unlock()
		yields++
		if yields == 2 {
			guard := time.NewTimer(5 * time.Minute)
			defer guard.Stop()
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-guard.C:
				return errors.New("Orca task 16 fixture timed out")
			}
		}
		timer := time.NewTimer(time.Millisecond)`,
  );
}

function regular(file) {
  const stat = lstatSync(file);
  assert(
    stat.isFile() && stat.nlink === 1 && realpathSync(file) === file,
    `Expected a regular file without links: ${file}`,
  );
  return readFileSync(file);
}

// Snapshot only the flat, public Vite output. No manifest string selects a
// destination, and no original file (including the two replacements) is opened for writing.
function snapshot(dist) {
  const files = new Map();
  const allowed = {
    "": /^(index\.html|_redirects|docs-manifest\.json)$/,
    assets: /^[\w-]+-[\w-]{8}\.(js|css)$/,
    "docs-content": /^[a-z-]+\.json$/,
    engine: /^(manifest\.json|hysteresis-worker\.mjs|wasm_exec\.js|[a-z-]+\.wasm)$/,
  };
  for (const [dir, pattern] of Object.entries(allowed)) {
    const root = join(dist, dir);
    assert(
      lstatSync(root).isDirectory() && realpathSync(root) === root,
      `Unexpected directory: ${root}`,
    );
    for (const file of readdirSync(root).sort()) {
      if (!dir && Object.hasOwn(allowed, file)) continue;
      const name = join(dir, file);
      assert(pattern.test(file), `Unexpected hosted path: ${name}`);
      files.set(name, regular(join(dist, name)));
    }
  }
  // A plausible file name alone doesn't make a leftover file public. Follow
  // Vite's chunk references from index.html and use the generated docs index.
  const publicFiles = new Set(["index.html", "_redirects", "docs-manifest.json"]);
  for (const { id } of JSON.parse(files.get("docs-manifest.json")).source_index)
    publicFiles.add(`docs-content/${id}.json`);
  for (const name of publicFiles) {
    assert(files.has(name), `Missing hosted path: ${name}`);
    if (name !== "index.html" && !name.endsWith(".js")) continue;
    const refs = /["'`](?:\/?assets\/|\.\/)([\w-]+-[\w-]{8}\.(?:js|css))["'`]/g;
    for (const [, file] of files.get(name).toString().matchAll(refs)) publicFiles.add(`assets/${file}`);
  }
  for (const name of files.keys())
    if (!name.startsWith("engine/")) assert(publicFiles.has(name), `Unexpected hosted path: ${name}`);
  return files;
}

function hashes(files) {
  return Object.fromEntries(Array.from(files, ([name, bytes]) => [name, sha(bytes)]));
}

function validate(m, fingerprint, go, files) {
  const entry = m.modules.research;
  assert.deepEqual(
    { UI: m.UI, API: m.API, build: m.identity.build },
    fingerprint,
    "Stale hosted build; rerun npm run build:hosted",
  );
  assert.equal(entry.wasm, "research.wasm", "Unexpected Research path");
  assert.deepEqual(
    entry.identity,
    { protocol: "fecim-module/1", model: "research-memory/1", build: fingerprint.build, go },
    "Stale Research identity",
  );
  for (const [name, digest] of Object.entries(m.assets))
    assert.equal(sha(files.get("engine/" + name)), digest, `Digest mismatch: ${name}`);
  for (const name of files.keys())
    if (name.startsWith("engine/") && name !== manifest)
      assert(Object.hasOwn(m.assets, name.slice("engine/".length)), `Unexpected asset: ${name}`);
  assert(files.get(wasm).includes(fingerprint.build), "Missing original BuildID");
  assert(
    regular(join(repo, "web/node_modules/.fecim/manifest.json")).equals(files.get(manifest)),
    "Stale hosted manifest",
  );
}

function cancellationOverlay() {
  const source = regular(bridge).toString();
  const overlay = instrument(source);
  assert.throws(() => instrument(source + "\n"), /bridge drift/);
  assert.throws(() => instrument(source + source), /ambiguous/);
  return { prefix: "orca-task16-test-", sources: { [bridge]: overlay } };
}

export function privateRoot() {
  const temp = tmpdir();
  assert(
    realpathSync(temp) === temp && !temp.startsWith(repo + "/") && temp !== repo,
    "Use a private TMPDIR outside the checkout",
  );
  const root = mkdtempSync(join(temp, "orca-research-"));
  assert(realpathSync(root) === root && (lstatSync(root).mode & 0o777) === 0o700);
  return root;
}

export async function withFixture(check, makeOverlay = cancellationOverlay, dist = hosted) {
  const files = snapshot(dist);
  const before = hashes(files);
  const original = JSON.parse(files.get(manifest));
  const root = privateRoot();
  const cleanup = () => rmSync(root, { recursive: true, force: true });
  process.once("exit", cleanup);
  try {
    const go = "go" + regular(join(repo, "go.mod")).toString().match(/^go (\S+)/m)[1];
    const env = { ...process.env, GOTOOLCHAIN: go, TMPDIR: root, GOTMPDIR: root };
    const options = { cwd: repo, env, timeout: 120_000 };
    const fingerprint = JSON.parse(execFileSync(process.execPath, ["src/build/build.mjs", "--fingerprint"], {
      ...options, cwd: join(repo, "web"),
    }));
    validate(original, fingerprint, go, files);
    for (const key of ["UI", "API", "build"]) {
      const stale = { ...fingerprint, [key]: "stale" };
      assert.throws(() => validate(original, stale, go, files), /Stale hosted build/);
    }
    const stale = structuredClone(original);
    stale.modules.research.identity.build = "stale";
    assert.throws(() => validate(stale, fingerprint, go, files), /Stale Research identity/);
    stale.modules.research = { ...original.modules.research, wasm: "../research.wasm" };
    assert.throws(() => validate(stale, fingerprint, go, files), /Unexpected Research path/);
    const corrupt = new Map(files).set(wasm, Buffer.from("wrong"));
    assert.throws(() => validate(original, fingerprint, go, corrupt), /Digest mismatch: research\.wasm/);

    const { prefix, sources } = makeOverlay(repo, regular);
    const overlay = Object.values(sources).join("\n");
    const build = prefix + sha(fingerprint.build + "\n" + overlay);
    const write = (name, bytes) => writeFileSync(join(root, name), bytes, { flag: "wx", mode: 0o600 });
    const Replace = {};
    for (const [path, source] of Object.entries(sources)) {
      write(basename(path), source);
      Replace[path] = join(root, basename(path));
    }
    write("overlay.json", JSON.stringify({ Replace }));
    execFileSync(
      "go",
      [
        "build",
        "-buildvcs=false",
        "-trimpath",
        "-overlay=" + join(root, "overlay.json"),
        "-ldflags=-s -w -X fecim-lattice-tools/workbench/hysteresis.BuildID=" + build,
        "-o",
        join(root, "research.wasm"),
        "./web/src/modules/research/wasm",
      ],
      {
        ...options,
        env: { ...env, GOOS: "js", GOARCH: "wasm", CGO_ENABLED: "0" },
        stdio: "inherit",
      },
    );
    const bytes = regular(join(root, "research.wasm"));
    assert(bytes.includes(build) && build !== fingerprint.build, "Missing test BuildID");
    assert.notEqual(sha(bytes), before[wasm]);
    const marked = structuredClone(original);
    marked.modules.research.identity.build = build;
    marked.assets["research.wasm"] = sha(bytes);
    files.set(wasm, bytes);
    files.set(manifest, Buffer.from(JSON.stringify(marked)));
    for (const dir of ["dist", "dist/assets", "dist/docs-content", "dist/engine"])
      mkdirSync(join(root, dir), { mode: 0o700 });
    for (const [name, data] of files) write("dist/" + name, data);
    console.log(
      "candidate",
      execFileSync("git", ["rev-parse", "HEAD"], options).toString().trim(),
      fingerprint,
    );
    console.log(
      "normal",
      original.modules.research.identity,
      "manifest",
      before[manifest],
      "wasm",
      before[wasm],
    );
    console.log(
      "TEST ONLY",
      build,
      "overlay",
      sha(overlay),
      "manifest",
      sha(files.get(manifest)),
      "wasm",
      sha(bytes),
    );
    await check({ dist, original, copy: join(root, "dist"), marked });
  } finally {
    cleanup();
    process.off("exit", cleanup);
    assert.deepEqual(hashes(snapshot(dist)), before, "Original hosted assets changed");
    console.log(dist === hosted ? "Original asset hashes unchanged:" : "Rejected copy unchanged:", sha(JSON.stringify(before)));
  }
}
