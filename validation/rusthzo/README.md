# hzo-loop-v1: Go reference loop

This is a simulation-only regression fixture, not a device measurement or a calibration. The source is `module1-hysteresis/pkg/ferroelectric` at `285c388e734181adc46481d4a4e2869fa1301948`, with Go 1.26.11 on Linux x86-64 (`linux/amd64`). It uses `DefaultHZO()` directly, not a YAML selection or a dynamic session.

A fresh `NewPreisachModel` calls `GetHysteresisLoop(2*Ec, 100)` with `Ec = 1.2e8 V/m`. The loop starts saturated at −2.4e8 V/m. Samples 0–200 rise to +2.4e8 V/m; 201–400 return to −2.4e8 V/m without repeating the positive turning point. The step magnitude is 2.4e6 V/m.

`testdata/hzo-loop-v1.tsv` is ASCII with LF after every line, including the last. The header names field `E_V_m` (V/m) and polarization `P_C_m2` (C/m²). Each of the 401 rows contains two IEEE-754 binary64 bit patterns separated by one tab. Read each as 16 lowercase hexadecimal digits, most significant first, and reinterpret the bits, preserving signed zero.

To verify without updating the fixture, use the Go version pinned by `go.mod` (1.26.12 at verification) from the repository root on Linux:

```bash
set -eo pipefail
timeout 60 go run ./validation/rusthzo/cmd/export | cmp - validation/rusthzo/testdata/hzo-loop-v1.tsv
sha256sum validation/rusthzo/testdata/hzo-loop-v1.tsv
timeout 120 go test -count=1 ./validation/rusthzo/...
```

SHA-256: `6e92f378bb3e5c5a44e7dd184e7d039c4b3cfb38cd80082e2f9952791ba94a48`.

Tests compare bytes and report zero-based sample indices. Investigate differences rather than replacing the fixture. The module's existing RMS regression checks remain separate.
