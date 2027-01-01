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
