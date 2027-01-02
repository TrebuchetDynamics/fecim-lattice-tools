# Fixed HZO Preisach loop

`fecim_hzo::hzo_loop()` returns 401 `Sample`s from a fresh simulation of
`DefaultHZO()` → `NewPreisachModel` → `GetHysteresisLoop(2*Ec, 100)`.
`sample.bits()` gives `[E, P]` as binary64 bit patterns; `sample.to_string()`
produces human-readable SI text. The library uses only Rust's standard library
and performs no I/O. `hzo-loop` writes the [hzo-loop-v1 TSV](../validation/rusthzo/README.md)
to stdout without reading any files. Only tests include reference data.

The Preisach stack starts at −5 Ec. The sweep starts at −2 Ec, rises to +2 Ec
at index 200, then returns to −2 Ec at index 400 (Ec = 1.2e8 V/m). Delta is
retuned by saturation and return to zero. Quasi-static NLS relaxation starts
from the previous equilibrium, not the last relaxed sample. This is not a
dynamic session, a material picker, a device measurement or a replacement for
Go. A match establishes only this trace, not production report parity.

## Verify from the repository root (Bash, Linux x86-64)

Use the Go version in `go.mod`. The directory-local Rust pin selects 1.100.1,
rustfmt and `wasm32-unknown-unknown` without changing the default toolchain.

```bash
set -eo pipefail
export PATH="$HOME/.cargo/bin:$PATH"
export GOCACHE="$PWD/rust/target/go-cache"
ref=validation/rusthzo/testdata/hzo-loop-v1.tsv
timeout 60 go run ./validation/rusthzo/cmd/export | cmp - "$ref"
sha256sum "$ref"
timeout 120 go test -count=1 ./validation/rusthzo/...
cd rust
export CARGO_TARGET_DIR="$PWD/target" CARGO_HOME="$PWD/target/cargo-home"
timeout 60 rustc -Vv
timeout 60 cargo fmt --all -- --check
timeout 120 cargo test --workspace --locked
timeout 120 cargo test --release --workspace --locked
timeout 120 cargo build --lib --release --locked --target wasm32-unknown-unknown
timeout 120 cargo run --locked --release -q -p fecim-hzo --bin hzo-loop | cmp - "../$ref"
```

`cmp` is silent on success. On differences, run
`timeout 120 cargo test --locked --test reference binary_matches_go`
for the first zero-based sample, channel, hex
values and total differing channels. Check the Go export and the port's
operation order; do not regenerate the fixture, round output or accept an RMS
pass instead. The separate [Go golden](../module1-hysteresis/pkg/ferroelectric/golden_regression_test.go)
check allows RMS errors of 2% of Emax and 2% of Ps.

## Native verification record

Go 1.26.12 reproduced the fixture (`cmp` exit 0); `validation/rusthzo` passed.
The fixture and standalone output both had SHA-256
`6e92f378bb3e5c5a44e7dd184e7d039c4b3cfb38cd80082e2f9952791ba94a48`.

```text
rustc 1.100.1 (20ddd0171 2026-11-25)
binary: rustc
commit-hash: 20ddd01716a87c0fcf06ae4752d85a4abc15bcdf
commit-date: 2026-11-25
host: x86_64-unknown-linux-gnu
release: 1.100.1
LLVM version: 23.1.5
```

- RED: `cargo test --locked --test reference` failed on empty stdout
  (`missing final LF`, exit 101). GREEN: 5 passed, 0 failed. Formatting,
  debug and release tests, WASM library build and release `cmp` passed.
- A release build of `rust/` alone without testdata took 0.42 s. One separate
  prebuilt run took 0.843 ms including launch and capture of 13,647 stdout
  bytes (`cmp` exit 0). This is a single observation, not a benchmark.
- Flipping one bit in a private fixture copy failed with
  `sample 100 P_C_m2: expected bfcf9771cf1e6f5d, got bfcf9771cf1e6f5c; differing channels: 1`.
  Restoring the copy passed.

The model follows this repository's [MIT-licensed](../LICENSE) Go implementation.
For the adapted Go, Sun and Cephes arithmetic, retain the
[notices and license](crates/fecim-hzo/src/math.rs) with redistributions,
including in materials accompanying binaries.

## Opt-in Node and Firefox Worker parity

From the repository root on Linux x86-64, use Node 24.19.0, npm 11.17.0
and the pinned Rust tools above. Use a private target directory, which can
start empty. The [harness](../web/test/rust-hzo/parity.mjs) is intentionally
outside `npm test` and the production asset builds.

```bash
set -e
export PATH="$HOME/.cargo/bin:$PATH"
export CARGO_TARGET_DIR="$PWD/rust/target" CARGO_HOME="$PWD/rust/target/cargo-home"
(cd web && timeout 180 npm ci && timeout 180 npx playwright install firefox)
timeout 300 node web/test/rust-hzo/parity.mjs
```

The harness runs both locked release builds from `rust/` and uses Cargo
metadata to find `release/hzo-loop` and the `wasm32-unknown-unknown` cdylib.
It checks native stdout, two fresh Node instances and two fresh Firefox
Workers against the same Go fixture. Missing Firefox is a failure: install
the matching Playwright Firefox as above, or correct
`PLAYWRIGHT_FIREFOX_EXECUTABLE` if set. No Go runtime or external server is needed.

The import-free module computes once on first access to `hzo_v1_ptr()` or
`hzo_v1_len()`. These return a byte offset and length valid until instance
disposal. The [Worker](../web/src/worker/rust-hzo-worker.mjs) copies and
validates the UTF-8 JSON before posting `{id,result}` or `{id,error}` for
`{id,op:"run"}`. `result` contains `version:"hzo-loop-v1"`, the exact `trace`
and 401 `rows` with decimal strings `e` (V/m) and `p` (C/m²). Each string
must round-trip to its trace bits, including signed zero. Both module and
output are limited to 128 KiB each. Only the ephemeral loopback harness
serves `/assets/rust-hzo-v1.wasm` and the sibling `rust-hzo-pin.mjs` with
the build's SHA-256. Neither path nor digest is a request parameter.

### Local verification record (2027-01-01)

- RED: `node web/test/rust-hzo/parity.mjs` exited 1, `fecim-hzo-wasm` did
  not match any packages. GREEN: same command exited 0 with an empty target,
  Firefox 150.0.2 and Playwright 1.60.0. All four WASM runs matched the
  13,647-byte native/Go trace (SHA-256 above), including every display pair.
- Swapping only display rows 100 and 300 in copies failed at `sample 100
  P_C_m2`. Check the Rust row order, not the fixture. Bounds, invalid output,
  stale/missing/oversize assets, disallowed inputs, network destinations
  and termination of a stalled Worker were checked. An intentionally missing
  Firefox executable failed launch (exit 1), not a skip.
- Release WASM: 61,758 bytes, SHA-256
  `0ade7558fa9e79b8f4fe19d34fa1c080a4fac988b98696956754f588c5ab9672`.
  JSON: 32,170 bytes. Linear memory after execution: 1,310,720 bytes per
  instance in both engines. Node process RSS: 147,742,720 / 148,135,936
  bytes (includes Playwright; not WASM memory). Firefox process RSS was not
  measured.
- Startup / run in ms: Node 3.236 / 16.530 and 3.623 / 1.763; Firefox Worker
  131 / 20 and 114 / 16. Startup includes instantiation and, in Firefox,
  fetching and hashing. Run includes copying and validation. Browser launch
  was separate (1,911 ms). These are observations, not performance gates.

Private raw evidence (SHA-256):

```text
00bdc61af5e24f81554642cfe0083a02f3f0fdf9365bc2ac638d871ff8e097af  .orbi/red.log
7060b80cd71c06d889cb6fc4ac6ff718ba346104d7470b03790cdcc972544fe3  .orbi/green.log
2ab8859cc6831b81bf5ee6a8b8830c5dcd1e6b283b5439bde0b6c21900d98d8c  .orbi/parity.log
40bd84b105c58e300d93b360721c634b740c33b51283b1d9a0fcb39190c9f8e0  .orbi/missing.log
```
