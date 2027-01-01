import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync, linkSync, mkdtempSync, readFileSync, readdirSync, renameSync,
  rmSync, statSync, symlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createOrcaConfig } from "./orca-config.mjs";

function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(), "orca-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function terminal(dir, input, ...args) {
  return spawnSync(process.execPath, [join(import.meta.dirname, "orca-config.mjs"), ...args], {
    input, encoding: "utf8", timeout: 5000, env: { ...process.env, TMPDIR: dir },
  });
}

test("terminal creates only private disposable studies, prints the byte baseline and runs fixed commands", t => {
  const dir = sandbox(t);
  const rejected = terminal(dir, "", dir);
  assert.notEqual(rejected.status, 0);
  assert.match(rejected.stderr, /no arguments/i);
  assert.deepEqual(readdirSync(dir), []);
  const commands = ["check-original", "check-original", "first", "check-first", "second", "check-second",
    "noop", "check-noop", "omit", "check-omitted", "restore", "check-restored"];
  const result = terminal(dir, [...commands, "quit", "omit", ""].join("\n"));
  assert.equal(result.status, 0, result.stderr);
  const [grant] = readdirSync(dir);
  const root = join(dir, grant);
  assert.ok(result.stdout.includes(`Grant: ${root}\n`));
  assert.equal(statSync(root).mode & 0o077, 0);
  assert.deepEqual(readdirSync(root).sort(), ["orca-missing", "orca-noop", "orca-save", "orca-stale"]);
  for (const study of readdirSync(root)) {
    assert.deepEqual(readdirSync(join(root, study)).sort(), ["design.yaml", "project.yaml", "sweep.yaml"]);
  }
  const project = study => readFileSync(join(root, study, "project.yaml"), "utf8");
  const original = project("orca-save");
  assert.match(original, /\r\nname:   'Orca original'   # keep this comment\r\n/);
  assert.match(original, /\r\nmodel_version: fecim-system-v1\r\n/);
  assert.doesNotMatch(original, /(?<!\r)\n|\r(?!\n)|[\r\n]$/);
  assert.ok(result.stdout.includes(`Baseline SHA-256: ${createHash("sha256").update(original).digest("hex")}`));
  assert.deepEqual([...result.stdout.matchAll(/OK ([\w-]+)/g)].map(m => m[1]), commands);
  assert.match(project("orca-stale"), /Disk two.*\r\nhypothesis: External two/);
  assert.match(project("orca-noop"), /Disk one/);
  assert.equal(project("orca-missing"), original);
});

test("wrong state and corruption fail closed, including the terminal and companion files", t => {
  const dir = sandbox(t);
  const result = terminal(dir, "second\n");
  assert.match(result.stdout, /Refused: .*project.yaml/);
  const { root, run } = createOrcaConfig(dir);
  const file = join(root, "orca-stale/project.yaml");
  const original = readFileSync(file);
  assert.throws(() => createOrcaConfig(dir), /EEXIST/);
  assert.throws(() => run("first ../real"), /Unknown command/);
  for (const action of ["second", "restore", "check-saved", "check-reapplied"]) {
    assert.throws(() => run(action), /project.yaml/);
  }
  appendFileSync(join(root, "orca-stale/sweep.yaml"), "# corruption");
  assert.throws(() => run("first"), /sweep.yaml/);
  assert.deepEqual(readFileSync(file), original);
  appendFileSync(join(root, "orca-save/project.yaml"), "\n");
  assert.throws(() => run("check-original"), /project.yaml/);
  run("omit");
  const missing = join(root, "orca-missing/project.yaml");
  assert.doesNotMatch(readFileSync(missing, "utf8"), /^name:/m);
  appendFileSync(missing, "# unrelated");
  assert.throws(() => run("restore"), /project.yaml/);
  assert.match(readFileSync(missing, "utf8"), /# unrelated$/);
});

test("changed save verifier detects lost comment or hidden model even with the right name", t => {
  const { root, run } = createOrcaConfig(sandbox(t));
  const path = join(root, "orca-save/project.yaml");
  const saved = readFileSync(path, "utf8").replaceAll("\r\n", "\n")
    .replace("   'Orca original'   ", " 'Orca changed' ") + "\n";
  writeFileSync(path, saved);
  run("check-saved");
  for (const fragment of [" # keep this comment", "model_version: fecim-system-v1\n"]) {
    writeFileSync(path, saved.replace(fragment, ""));
    assert.throws(() => run("check-saved"), /Unexpected bytes: orca-save\/project.yaml/);
  }
});

for (const replacement of ["symlink", "hard link", "identical copy"]) {
  test(`refuses project replacement by ${replacement} without writing through it`, t => {
    const { root, run } = createOrcaConfig(sandbox(t));
    const file = join(root, "orca-stale/project.yaml");
    const other = join(root, "other");
    const bytes = readFileSync(file);
    renameSync(file, other);
    if (replacement === "symlink") symlinkSync(other, file);
    if (replacement === "hard link") linkSync(other, file);
    if (replacement === "identical copy") writeFileSync(file, bytes);
    assert.throws(() => run("first"), /project.yaml/);
    assert.deepEqual(readFileSync(other), bytes);
    assert.deepEqual(readFileSync(file), bytes);
  });
}
