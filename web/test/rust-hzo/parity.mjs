// Opt-in only: node web/test/rust-hzo/parity.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { firefox } from '@playwright/test';

const root = resolve(import.meta.dirname, '../../..');
const rust = join(root, 'rust');
const target = 'wasm32-unknown-unknown';
const fixture = readFileSync(join(root, 'validation/rusthzo/testdata/hzo-loop-v1.tsv'));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const elapsed = start => +(performance.now() - start).toFixed(3);
const cargo = (...args) => execFileSync('cargo', args, { cwd: rust, timeout: 120_000 });

cargo('build', '--locked', '--release', '-p', 'fecim-hzo', '--bin', 'hzo-loop');
cargo('build', '--locked', '--release', '-p', 'fecim-hzo-wasm', '--target', target);
const { target_directory: dir } = JSON.parse(cargo('metadata', '--locked', '--no-deps', '--format-version', '1'));
const native = execFileSync(join(dir, 'release/hzo-loop'), { timeout: 10_000 });
const wasm = readFileSync(join(dir, target, 'release/fecim_hzo_wasm.wasm'));
const digest = sha256(wasm);
console.log({ node: process.version, wasmSHA256: digest, wasmBytes: wasm.length,
  traceSHA256: sha256(fixture), traceBytes: fixture.length });

function compare(bytes, label) {
  if (fixture.equals(bytes)) return;
  const expected = fixture.toString().split('\n');
  const actual = bytes.toString().split('\n');
  assert.equal(actual[0], expected[0], `${label}: header`);
  for (let i = 0; i < 401; i++) {
    for (const [j, channel] of ['E_V_m', 'P_C_m2'].entries()) {
      assert.equal(actual[i + 1]?.split('\t')[j], expected[i + 1].split('\t')[j], `${label}: sample ${i} ${channel}`);
    }
  }
  assert.fail(`${label}: trailing bytes or missing final LF`);
}
compare(native, 'native');
const altered = Buffer.from(native);
altered[altered.indexOf('\n') + 1 + 100 * 34 + 17] ^= 1;
assert.throws(() => compare(altered, 'test'), /sample 100 P_C_m2/);

const workerPath = '/rust-hzo-worker.mjs';
const workerSource = readFileSync(join(root, 'web/src/worker', workerPath));
const { readResult } = await import('../../src/worker/rust-hzo-worker.mjs');

// Test the same pre-publication boundary with a copy, never a Worker input.
function readCopy(copy, ptr = 0, len = copy.length) {
  return readResult({ memory: { buffer: Uint8Array.from(copy).buffer },
    hzo_v1_ptr: () => ptr, hzo_v1_len: () => len });
}

function check(result, label) {
  assert.equal(result.version, 'hzo-loop-v1');
  compare(Buffer.from(result.trace), label);
  assert.equal(result.rows.length, 401);
  const lines = result.trace.split('\n');
  const bits = Buffer.alloc(8);
  for (const [i, { e, p }] of result.rows.entries()) {
    const [field, polarization] = lines[i + 1].split('\t');
    for (const [text, expected, channel] of [[e, field, 'E_V_m'], [p, polarization, 'P_C_m2']]) {
      const where = `${label}: sample ${i} ${channel}`;
      assert.match(text, /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/, where);
      assert.ok(Number.isFinite(Number(text)), where);
      bits.writeDoubleBE(Number(text));
      assert.equal(bits.toString('hex'), expected, where);
    }
  }
  const copy = structuredClone(result);
  [copy.rows[100], copy.rows[300]] = [copy.rows[300], copy.rows[100]];
  assert.throws(() => readCopy(Buffer.from(JSON.stringify(copy))), /sample 100 P_C_m2/);
}

for (let i = 0; i < 2; i++) {
  const start = performance.now();
  const { module, instance } = await WebAssembly.instantiate(wasm);
  const startupMs = elapsed(start);
  assert.deepEqual(WebAssembly.Module.imports(module), []);
  const api = instance.exports;
  const before = performance.now();
  const result = readResult(api);
  console.log({ startupMs, runMs: elapsed(before), outputBytes: api.hzo_v1_len(),
    linearBytes: api.memory.buffer.byteLength, nodeRssBytes: process.memoryUsage.rss() });
  check(result, `Node ${i}`);
  const ptr = api.hzo_v1_ptr();
  assert.deepEqual(readResult(api), result);
  assert.equal(api.hzo_v1_ptr(), ptr);
  if (i === 0) checkInvalidOutput(result);
}

function checkInvalidOutput(result) {
  const bytes = Buffer.from(JSON.stringify(result));
  assert.throws(() => readCopy(bytes, 1), /bounds/);
  assert.throws(() => readCopy(bytes, -1), /bounds/);
  assert.throws(() => readCopy(bytes, 0, 131073), /size/);
  assert.throws(() => readCopy(bytes.subarray(0, -1)), SyntaxError);
  assert.throws(() => readCopy(Buffer.of(255)), TypeError);
  for (const [mutate, error] of [
    [r => r.version = 'hzo-loop-v2', /version/],
    [r => r.rows.pop(), /rows/],
    [r => r.rows[1].extra = '0', /row 1/],
    [r => r.trace = r.trace.trimEnd(), /trace/],
    [r => r.rows[100].e = '-0', /sample 100 E_V_m/],
    [r => r.rows[100].e = '0x0', /sample 100 E_V_m/],
    [r => r.rows[100].e = 0, /sample 100 E_V_m/],
    [r => r.rows[0].p = '1e999', /sample 0 P_C_m2/],
    [r => r.trace = r.trace.replace(/[0-9a-f]{16}/, '7ff0000000000000'), /sample 0 E_V_m/],
  ]) {
    const copy = structuredClone(result);
    mutate(copy);
    assert.throws(() => readCopy(Buffer.from(JSON.stringify(copy))), error);
  }
}

const asset = '/assets/rust-hzo-v1.wasm';
const pin = '/rust-hzo-pin.mjs';
const routes = new Map([
  ['/', ['text/html', '<!doctype html><link rel="icon" href="data:,">']],
  [workerPath, ['text/javascript', workerSource]],
  [pin, ['text/javascript', `export default '${digest}';`]],
  [asset, ['application/wasm']],
]);
const unexpected = [];
let body = wasm;
let fetches = 0;
const server = createServer((req, res) => {
  const route = routes.get(req.url);
  if (!route || req.method !== 'GET') {
    unexpected.push(req.url);
    return res.writeHead(404).end();
  }
  if (req.url === asset) {
    fetches++;
    if (body === null) return res.writeHead(404).end();
    if (body === 'stall') return;
  }
  res.writeHead(200, { 'Content-Type': route[0], 'Cache-Control': 'no-store' });
  res.end(req.url === asset ? body : route[1]);
});

let browser;
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  const start = performance.now();
  browser = await firefox.launch({ executablePath: process.env.PLAYWRIGHT_FIREFOX_EXECUTABLE });
  console.log({ firefox: browser.version(), launchMs: elapsed(start) });
  const page = await browser.newPage();
  page.on('pageerror', error => unexpected.push(error.message));
  page.on('console', msg => {
    if (msg.type() === 'debug') console.log(msg.text());
  });
  await page.context().route('**/*', route => {
    const url = route.request().url();
    if ([...routes.keys()].some(path => url === origin + path)) return route.continue();
    unexpected.push(url);
    return route.abort();
  });
  await page.goto(origin);
  const request = { id: 74, op: 'run' };
  async function run(message = request, timeout = 10_000) {
    const closed = page.waitForEvent('worker', { timeout: 10_000 })
      .then(worker => worker.waitForEvent('close', { timeout: 15_000 }));
    const pending = page.evaluate(async ({ workerPath, message, timeout }) => {
      const worker = new Worker(workerPath, { type: 'module' });
      let timer;
      try {
        return await new Promise((resolve, reject) => {
          timer = setTimeout(() => resolve(null), timeout);
          worker.onerror = e => reject(new Error(e.message));
          worker.onmessage = e => resolve(e.data);
          worker.postMessage(message);
        });
      } finally {
        clearTimeout(timer);
        worker.terminate();
      }
    }, { workerPath, message, timeout });
    const [reply] = await Promise.all([pending, closed]);
    assert.deepEqual(unexpected, []);
    return reply;
  }
  for (let i = 0; i < 2; i++) {
    const start = performance.now();
    const reply = await run();
    assert.ok(reply, 'Firefox Worker timeout');
    assert.equal(reply.id, request.id);
    assert.deepEqual(Object.keys(reply).sort(), ['id', 'result'], reply.error);
    console.log({ firefoxWorkerRoundTripMs: elapsed(start) });
    check(reply.result, `Firefox ${i}`);
  }
  assert.equal(fetches, 2);
  const invalid = await run({ ...request, url: asset, digest });
  assert.deepEqual(Object.keys(invalid).sort(), ['error', 'id']);
  assert.match(invalid.error, /request/);
  assert.equal(fetches, 2);
  for (const [bad, error] of [
    [null, /404/], [Buffer.from('not wasm'), /digest/], [wasm.subarray(0, -1), /digest/],
    [Buffer.alloc(wasm.length), /digest/], [Buffer.alloc(128 * 1024 + 1), /size/],
  ]) {
    body = bad;
    const reply = await run();
    assert.deepEqual(Object.keys(reply).sort(), ['error', 'id']);
    assert.equal(reply.id, request.id);
    assert.match(reply.error, error);
  }
  body = 'stall';
  const count = fetches;
  assert.equal(await run(request, 2000), null);
  assert.equal(fetches, count + 1);
  assert.deepEqual(unexpected, []);
  console.log('PASS: native + 2 Node + 2 Firefox Workers, 401 exact pairs and display rows each; rejection and timeout checks passed');
} finally {
  server.close();
  server.closeAllConnections();
  await browser?.close();
}
