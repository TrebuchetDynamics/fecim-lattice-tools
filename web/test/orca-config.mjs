// Disposable Linux fixture for local Orca tasks 5–6. No project path on the CLI.
import { createHash } from "node:crypto";
import {
  closeSync, constants, fstatSync, ftruncateSync, lstatSync, mkdirSync, mkdtempSync,
  openSync, readFileSync, writeFileSync, writeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";

const example = resolve(import.meta.dirname, "../../examples/research-design-workbench");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const identity = stat => `${stat.dev}:${stat.ino}:${stat.birthtimeNs}`;
const stat = path => lstatSync(path, { bigint: true });

function source(name, digest) {
  const path = join(example, name);
  const file = stat(path);
  if (!file.isFile() || file.nlink !== 1n) throw Error(`Unexpected source: ${name}`);
  const bytes = readFileSync(path);
  if (sha(bytes) !== digest) throw Error(`Unexpected source bytes: ${name}`);
  return bytes.toString();
}

// Only tests supply a root (the private research server grant). Never reuse a study.
export function createOrcaConfig(root = mkdtempSync(join(tmpdir(), "orca-config-"))) {
  const grant = stat(root);
  if (!grant.isDirectory() || (grant.mode & 0o077n) || !stat(example).isDirectory()) {
    throw Error("Expected private grant and real example directory");
  }
  const project = source("project.yaml", "0a5a0279ca093252c7391e153ebd3edd1527008c6f3cdc073e096790c97cbe92");
  const design = source("design.yaml", "ccc1a38c863304a4d5e18639be7b29f2895757fdf00f5a9caa11ab90fbf95835");
  const sweep = source("sweep.yaml", "9402c96815714e4751bb84d134b9286be54e4f9e8cead3c49ac58ccd1d072490");
  const original = project.replace(/^name: .+$/m, "name:   'Orca original'   # keep this comment")
    .trimEnd().replaceAll("\n", "\r\n");
  const external = number => original.replace("Orca original", `Disk ${number}`)
    .replace(/^hypothesis: .+$/m, `hypothesis: External ${number}`);
  const first = external("one"), second = external("two");
  const missing = original.replace(/^name: .*\r\n/m, "");
  // The current Go encoder normalizes whitespace on real edits only.
  const saved = (text, name) => text.replace(/^name: .+$/m, `name: '${name}' # keep this comment`)
    .replaceAll("\r\n", "\n") + "\n";

  const owned = new Map();
  for (const study of ["orca-save", "orca-stale", "orca-noop", "orca-missing"]) {
    const dir = join(root, study);
    mkdirSync(dir, { mode: 0o700 });
    owned.set(dir, identity(stat(dir)));
    for (const [name, bytes] of [["project.yaml", original], ["design.yaml", design], ["sweep.yaml", sweep]]) {
      const path = join(dir, name);
      writeFileSync(path, bytes, { flag: "wx", mode: 0o600 });
      owned.set(path, identity(stat(path)));
    }
  }

  // Check both companions before opening the project for an edit. Only a completed
  // Go save may replace the inode, and that verification is strictly read-only.
  function check(study, expected, replacement, goSave = false) {
    const dir = join(root, study);
    if (identity(stat(root)) !== identity(grant) || identity(stat(dir)) !== owned.get(dir)) {
      throw Error(`Replaced directory: ${study}`);
    }
    function document(name, text, edit, allowNew = false) {
      const path = join(dir, name);
      const fd = openSync(path, constants.O_NOFOLLOW | constants.O_NONBLOCK | (edit ? constants.O_RDWR : constants.O_RDONLY));
      try {
        const file = fstatSync(fd, { bigint: true });
        if (!file.isFile() || file.nlink !== 1n || (!allowNew && identity(file) !== owned.get(path))) {
          throw Error(`Replaced or linked ${study}/${name}`);
        }
        if (file.size !== BigInt(text.length) || !readFileSync(fd).equals(Buffer.from(text))) {
          throw Error(`Unexpected bytes: ${study}/${name}`);
        }
        if (edit) {
          if (writeSync(fd, edit, 0) !== edit.length) throw Error(`Short write: ${study}/${name}`);
          ftruncateSync(fd, edit.length);
        }
      } finally {
        closeSync(fd);
      }
    }
    document("design.yaml", design);
    document("sweep.yaml", sweep);
    document("project.yaml", expected, replacement, goSave);
    if (replacement) document("project.yaml", replacement);
    return sha(replacement ?? expected);
  }

  const commands = {
    "check-original": () => check("orca-save", original),
    "check-saved": () => check("orca-save", saved(original, "Orca changed"), undefined, true),
    first: () => check("orca-stale", original, first),
    "check-first": () => check("orca-stale", first),
    second: () => check("orca-stale", first, second),
    "check-second": () => check("orca-stale", second),
    "check-reapplied": () => check("orca-stale", saved(second, "Orca draft"), undefined, true),
    noop: () => check("orca-noop", original, first),
    "check-noop": () => check("orca-noop", first),
    omit: () => check("orca-missing", original, missing),
    "check-omitted": () => check("orca-missing", missing),
    restore: () => check("orca-missing", missing, original),
    "check-restored": () => check("orca-missing", original),
  };
  function run(command) {
    if (!Object.hasOwn(commands, command)) throw Error("Unknown command");
    return commands[command]();
  }
  return { root, run, baseline: sha(original), commands: Object.keys(commands) };
}

if (import.meta.main) {
  if (process.argv.length !== 2) throw Error("Expected no arguments; never supply a project path");
  const fixture = createOrcaConfig();
  console.log(`Grant: ${fixture.root}\nBaseline SHA-256: ${fixture.baseline}`);
  console.log(`Wait for each browser action to finish. Commands: ${fixture.commands.join(", ")}, quit`);
  const lines = createInterface({ input: process.stdin });
  for await (const line of lines) {
    if (line === "quit") break;
    try {
      console.log(`OK ${line} SHA-256: ${fixture.run(line)}`);
    } catch (error) {
      console.log(`Refused: ${error.message}. Check the step or start a fresh fixture.`);
    }
  }
}
