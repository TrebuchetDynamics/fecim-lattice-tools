# ADR 0006: Incremental Rust scientific core

**Status:** Accepted target architecture; not implemented or qualified by this decision. The [HZO migration coordination issue](https://github.com/TrebuchetDynamics/fecim-lattice-tools/issues/69) tracks the first experiment and the conditions for proceeding.

## Decision and rationale

Grow a modular Cargo workspace incrementally, starting with one ferroelectric model case. Use a portable CPU `f64` baseline with one scientific code path for native execution and WebAssembly in a dedicated browser Worker. Native and Worker adapters handle transport and runtime concerns, not separate equations. The engine owns scientific defaults, validation, unit conversions, results, identities and numeric display/speech values. React handles interaction, focus and presentation only.

Choose Rust for control over allocation and for portability across the two execution targets, not for a presumed speedup. Keep the public directories `module1-hysteresis` through `module7-docs` stable under [ADR 0004](0004-root-layout-and-public-module-directories.md).

## Alternatives

- **Full rewrite:** rejected. It would change too much at once to attribute discrepancies or roll back a single path.
- **Permanent Go-only destination:** rejected. Go remains authoritative for current behavior and is the migration reference, not the final engine choice.
- **Separate browser kernels or accelerator-first migration:** rejected. First establish a shared CPU reference. SIMD/parallelism, GPU and reduced precision are optional later candidates; measure and validate each against the CPU `f64` baseline, identify backend and precision in the evidence, and never silently substitute them for `f64`.

## Consequences and qualification

1. **Go HZO reference:** freeze one deterministic 401-sample HZO Preisach polarization–field loop with recorded inputs, units, revision and expected outputs. It is a simulation reference, not device calibration.
2. **Rust experiment:** port only that fixed loop. Compare native Rust and the same implementation compiled to WASM in Node and a real Firefox Worker against the reference. Record exact sample agreement separately from any explicitly justified numerical tolerance.
3. **Opt-in browser comparison:** expose the experimental comparison in both React profiles. Keep Go as the default and make differences, missing results and limits visible. An exact match for this one case does not qualify any production replacement.
4. **Per-path qualification:** before each replacement, measure end-to-end performance and peak memory against the Go baseline on documented workloads and environments. Require behavior and scientific regression evidence, keyboard and real assistive-technology acceptance for affected UI paths, compatibility for existing commands/contracts/formats/identities, and a tested rollback to the Go path. If any result differs outside the agreed contract, is missing or exceeds a limit, keep Go and record the first difference, missing evidence and next experiment. Retire replaced Go components only after qualification and rollback proof, not as a permanent duplicate physics stack.

## Boundary with ADR 0005

[ADR 0005](0005-unified-react-hosted-and-local.md) retains authority for every existing Go path. This decision supersedes keeping Go as the **permanent** scientific engine and the Go-specific engine/Worker choice **only as each replacement qualifies**. Preserve the existing Go core, CLI and Fyne entry points in the meantime. The earlier Rust/Tauri decline proposed for the record in [PR #60](https://github.com/TrebuchetDynamics/fecim-lattice-tools/pull/60) is historical, not the current direction; this decision does not depend on that PR landing. Tauri remains deferred under [ADR 0007](0007-browser-first-delivery.md).

Keep the [exact Go gates](../../../validation/wasm/README.md): the original eight-point `results.json` report, the production Hysteresis trace and applicable module parity checks compare original bytes across native Go, Node/WASM and a real Firefox Worker, with matched inputs, seeds, model/schema/build identities and revision. Do not round, reserialize, strip fields or replace a byte gate with the Rust loop's numerical tolerance. Go Worker lifecycle, budget and build-coherence checks still apply. ADR 0005's one React UI, engine-owned science, hosted isolation, access boundaries, accessibility and separate Fyne retirement gates remain in force.
