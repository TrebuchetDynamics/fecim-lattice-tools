# ADR 0007: Browser-first delivery with independent profiles

**Status:** Accepted target architecture; no new capability, deployment or launch-default switch is approved by this decision.

## Decision and rationale

Keep one React/TypeScript application with shared routes, components and accessibility semantics. Make the browser the primary delivery surface without taking away the native CLI or local service. Use independent capability profiles so the shared UI does not imply shared filesystem or network privileges:

- **Hosted static:** bounded computation on the user's CPU in a WebAssembly Worker. The hosted profile never connects to or discovers the local API, even if it is running. Native-only features show instructions instead of attempting a connection. No scientific upload, implicit scientific persistence or hidden cloud fallback. Static asset requests still disclose ordinary HTTP metadata.
- **Authenticated local:** the same app served by the native local service, using the authenticated same-origin loopback API and explicitly granted roots. Large workloads, arbitrary filesystem access and installed EDA tools remain native concerns, not hosted/browser capabilities. Browser-only workflows can still run in a Worker in this profile; they do not gain the service's privileges.

## Alternatives

- **Separate hosted and local UIs:** rejected; duplicate routes and interaction semantics would drift.
- **Pair a hosted tab with localhost, or send work to a cloud service when it exceeds the browser limit:** rejected; capability and privacy would depend on hidden networking.
- **Desktop wrapper first:** rejected; a wrapper is not needed to establish browser or native engine behavior. Tauri is deferred. Python bindings are later, after the native interface stabilizes.

## Consequences

The hosted target includes bounded MNIST inference and explicit user-selected import and export of versioned scientific bundles, to be enabled only after checking engine-enforced size/work limits, compatibility and privacy. Opening a bundle does not verify it. No automatic downloads, directory access, background saves or scientific storage are implied. Today hosted MNIST and EDA are read-only help/imports; hosted inference, downloads and scientific persistence are not available. The current local browser candidate still uses Go and requires the matching embedded build.

For future offline operation, cache matched UI, Worker, WASM and runtime assets as one versioned set, separate from scientific inputs and results. Reject incomplete or incompatible asset or bundle versions before compute, import or mutation; explain the mismatch and how to reload a complete compatible asset set or select a supported bundle. Do not mix old and new assets, silently rewrite data, send work elsewhere or claim a lost ephemeral Worker result succeeded. Retain the visible, screen-reader-readable capability/privacy notice and the explicit Worker restart path.

## Boundary with ADR 0005

[ADR 0005](0005-unified-react-hosted-and-local.md)'s coordinated Go assets and local Go executable still describe the current candidate. For the **target**, [ADR 0006](0006-rust-scientific-core.md) changes the engine per qualified path; this ADR extends the capability boundary only to permit **future, qualified** bounded MNIST, explicit versioned import/export (including user-initiated export from hosted), and coherent offline assets. It does not relax today's hosted export or file-write restrictions. The shared UI, no hosted-to-local connection, no scientific upload or implicit persistence, local authentication/root confinement, engine-owned admission limits, matched assets in both profiles and keyboard/Orca qualification still govern. Fyne remains the default until replacement is authorized, with behavior and accessibility parity required before any module is retired.
