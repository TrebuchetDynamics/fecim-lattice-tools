// Dedicated module Worker for the fixed simulation only. Node exercises the
// same read-only boundary without loading the harness-served pin module.
const limit = 128 * 1024;
const decimal = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

function validate(result) {
  if (result?.version !== 'hzo-loop-v1') throw new Error('incompatible HZO version');
  if (Object.keys(result).length !== 3) throw new Error('unexpected HZO fields');
  const { trace, rows } = result;
  if (!Array.isArray(rows) || rows.length !== 401) throw new Error('invalid HZO rows');
  const lines = typeof trace === 'string' ? trace.split('\n') : [];
  if (lines.length !== 403 || lines[0] !== 'E_V_m\tP_C_m2' || lines[402] !== '') {
    throw new Error('invalid HZO trace');
  }
  const bits = new DataView(new ArrayBuffer(8));
  function channel(i, name, text, expected) {
    const value = typeof text === 'string' && decimal.test(text) ? Number(text) : NaN;
    if (!Number.isFinite(value)) {
      throw new Error(`sample ${i} ${name}: invalid decimal`);
    }
    bits.setFloat64(0, value);
    const actual = bits.getBigUint64(0).toString(16).padStart(16, '0');
    if (actual !== expected) throw new Error(`sample ${i} ${name}: expected ${expected}, got ${actual}`);
  }
  for (const [i, row] of rows.entries()) {
    const line = lines[i + 1];
    if (!/^[0-9a-f]{16}\t[0-9a-f]{16}$/.test(line)) throw new Error(`invalid trace sample ${i}`);
    if (!row || Object.keys(row).length !== 2) throw new Error(`invalid row ${i}`);
    channel(i, 'E_V_m', row.e, line.slice(0, 16));
    channel(i, 'P_C_m2', row.p, line.slice(17));
  }
}

export function readResult({ memory, hzo_v1_ptr, hzo_v1_len }) {
  // The first accessor runs Rust and may grow memory. Copy only afterwards.
  const ptr = hzo_v1_ptr();
  const len = hzo_v1_len();
  if (!Number.isInteger(len) || len <= 0 || len > limit) throw new Error('invalid output size');
  if (!Number.isInteger(ptr) || ptr < 0 || ptr > memory.buffer.byteLength - len) {
    throw new Error('output out of bounds');
  }
  const bytes = new Uint8Array(memory.buffer, ptr, len).slice();
  const result = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  validate(result);
  return result;
}

async function run() {
  const start = performance.now();
  const { default: pin } = await import('./rust-hzo-pin.mjs');
  const response = await fetch('/assets/rust-hzo-v1.wasm', {
    mode: 'same-origin', credentials: 'omit', redirect: 'error', cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`HZO asset HTTP ${response.status}`);
  const buffer = new Uint8Array(limit);
  let size = 0;
  for await (const chunk of response.body) {
    if (size + chunk.length > limit) throw new Error('invalid module size');
    buffer.set(chunk, size);
    size += chunk.length;
  }
  const bytes = buffer.subarray(0, size);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (hash.toHex() !== pin) throw new Error('HZO asset digest mismatch');
  const { instance } = await WebAssembly.instantiate(bytes);
  const ready = performance.now();
  const result = readResult(instance.exports);
  console.debug(`HZO Worker: startupMs=${ready - start} runMs=${performance.now() - ready} linearBytes=${instance.exports.memory.buffer.byteLength}`);
  return result;
}

if (typeof DedicatedWorkerGlobalScope !== 'undefined' && self instanceof DedicatedWorkerGlobalScope) {
  self.onmessage = async ({ data }) => {
    const id = Number.isSafeInteger(data?.id) || typeof data?.id === 'string' ? data.id : null;
    try {
      if (id === null || data.op !== 'run' || Object.keys(data).length !== 2) {
        throw new Error('invalid HZO request');
      }
      self.postMessage({ id, result: await run() });
    } catch (error) {
      self.postMessage({ id, error: error.message });
    }
  };
}
