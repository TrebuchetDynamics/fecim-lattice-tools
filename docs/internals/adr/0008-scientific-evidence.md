# ADR 0008: Portable scientific evidence

**Status:** Accepted target architecture; this decision changes no run format, scientific claim or qualification status.

## Decision and rationale

Start with ferroelectric material/device evidence and carry it forward into array, circuit and accelerator co-design. A portable experiment identity must let readers determine what ran and under which conditions, independent of the UI or storage location. Preserve original inputs (or resolvable exact bytes and hashes), units, conditions, seed, precision, backend, engine and model revisions, references, assumptions and uncertainty (including when it is unknown). Keep that provenance attached to results and to their originating runs during import, export and migration. A change to behavior-affecting inputs, model or execution semantics must not masquerade as the old run.

Separate **origin** (for example literature, measurement, simulation default or derived result) from **review status**. An imported measurement or citation is not reviewed or validated just because it is present. Human evidence review must check the source, applicability, assumptions and uncertainty behind a claim. ResearchForge is optional external research support, not a runtime dependency, automatic reviewer or reason to transmit scientific data. The [honesty audit](../../research/honesty-audit.md) continues to govern what may be claimed.

## Alternatives

- **Treat ported or imported results as fresh evidence:** rejected; computation, provenance and independent evidence review answer different questions.
- **Assign new identities in place or discard legacy receipts:** rejected; it breaks references and makes historical results unreproducible.
- **Start with optimization or claim fabrication readiness:** rejected; deterministic baseline studies and explicit model limits must come first.

## Consequences

- Keep existing bundle, result, report and receipt formats readable and preserve completed run IDs and original records. A migration must be explicit and versioned, retain the original identity and provenance, and link any new run or representation to its source. Reject unsupported versions without overwriting the original or inferring missing scientific fields. Portability does not mean that every backend or precision yields identical bytes.
- **Scientific reproduction** reruns the recorded experiment under declared conditions with the identified engine/model and compares scientific results using a stated criterion. **Stored-run integrity verification** checks an existing record and its artifacts for consistency without rerunning the model. Neither a successful integrity check nor agreement between implementations independently validates a physical model against measurements.
- Establish deterministic sweeps and reproducible comparisons before uncertainty analysis, then optimization. Hardware design verification, including native tools where needed, is a target for simulation and pre-silicon checks, not fabrication qualification, foundry sign-off or hardware performance evidence.

## Boundary with ADR 0005

[ADR 0005](0005-unified-react-hosted-and-local.md) preserves existing Go IDs/receipts and uses the Go engine as the scientific identity authority. This ADR extends that rule to portable, versioned evidence across engine migrations: for **qualified replacement paths only**, engine-owned identity and provenance are no longer Go-specific. Existing IDs, formats, receipts and exact Go report parity remain unchanged. The distinction between an imported/unverified result and explicit local stored-run verification still governs, as do engine-owned science, hosted in-memory execution and local persistence boundaries. Any future explicit transfer follows [ADR 0007](0007-browser-first-delivery.md), not an implicit storage, upload or review mechanism.
