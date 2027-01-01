import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { build } from 'vite';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const source = name => readFileSync(join(import.meta.dirname, name), 'utf8');
const branch = 'if (reply.error) throw new Error(reply.error);';
const replacement = `if (reply.error) {
  if (operation === "compare" && input.compare?.length === 1 &&
      reply.error === "comparison requires 2 to 4 distinct runs") {
    const pending = hold(promise);
    if (pending) await pending;
  }
  throw new Error(reply.error);
}`;

export function hashes(dir) {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true });
  return Object.fromEntries(files.filter(file => file.isFile()).map(file => {
    const path = join(file.parentPath, file.name);
    return [path, sha(readFileSync(path))];
  }));
}

export async function buildFixture(outDir) {
  const manifest = 'engine/manifest.json';
  const candidate = JSON.parse(readFileSync(join('dist', manifest)));
  const control = source('control.html');
  // Hash the templates, not the random per-preview channel name.
  const UI = sha(JSON.stringify([candidate.UI, replacement, source('gate.mjs'), control]));
  const channel = JSON.stringify(basename(outDir));
  let transformed = 0;
  await build({
    mode: 'hosted', logLevel: 'warn', build: { outDir },
    define: { __FECIM_UI__: JSON.stringify(UI), __ORCA_CHANNEL__: channel },
    plugins: [{
      name: 'orca-late-comparison', enforce: 'pre',
      transform(code, id) {
        if (id !== resolve('src/api/hosted.ts')) return;
        assert.equal(sha(code), '9a0669951e1d77b56d05940a24b8b1dedff6664a9ac47a9b37fc4d89ee27b4fd',
          'Hosted adapter drift: recheck the validated Worker reply boundary');
        assert.equal(code.split(branch).length, 2);
        transformed++;
        return `import { hold } from '../../test/orca/gate.mjs';\n` + code.replace(branch, replacement);
      },
    }],
  });
  assert.equal(transformed, 1);
  const path = join(outDir, manifest);
  assert.deepEqual(JSON.parse(readFileSync(path)), candidate);
  for (const [name, digest] of Object.entries(candidate.assets)) {
    for (const dir of ['dist', outDir])
      assert.equal(sha(readFileSync(join(dir, 'engine', name))), digest, name);
  }
  writeFileSync(path, JSON.stringify({ ...candidate, UI }));
  writeFileSync(join(outDir, 'control.html'), control.replace('__ORCA_CHANNEL__', channel));
  console.log('Candidate UI', candidate.UI, '\nFixture UI', UI,
    '\nCore', candidate.modules.research.identity.build, '\nResearch WASM', candidate.assets['research.wasm']);
}
