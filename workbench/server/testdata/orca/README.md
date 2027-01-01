# Controlled local Orca fixtures (test-only)

These **invented synthetic values are not physics validation, device measurements,
or a human Orca PASS**. For local YAML saves and stale edits, use the separate
[Configuration setup for tasks 5–6](#local-configuration-for-tasks-5-and-6) below.
The tagged Go fixture supplies the local delay for task 2 and local setups for
tasks 4, 7–9 and 11–13 from the
[Orca acceptance script](../../../../docs/internals/testing/browser-workbench-orca-acceptance.md)
and the local Worker failure for [HYS-1 step 15](../../../../docs/internals/testing/react-hysteresis-orca.md#steps).
The Go fixture does not supply rounded-value/edit/conflict/study-restart/hosted-Worker/import
fixtures. Unprovided setups and actual Firefox/Linux/Orca, HYS and installed-tool
acceptance remain **NOT RUN**. No production endpoint, flag, schema or default
science changes. All three Go files are excluded unless `orca_fixture` is set.

## Build and bind the candidate

Run in this checkout, from the repository root. Use Go **1.26.12** (match `go.mod`), Node
**24.19.0**, npm **11.17.0**, and the existing lock file; see
[web setup](../../../../web/README.md). No browser engine, FFmpeg, EDA tool,
model, dataset, PDK or container acquisition is needed for these finite HTTP tests.
Playwright is not used here; real human acceptance requires the separately
provisioned Firefox/Orca environment.

```bash
: "${TMPDIR:?Set a private disk-backed temporary directory}"
: "${AUTOWORK_PORT_BASE:?Set your assigned private port base}"
export FECIM_ORCA_PORT="$AUTOWORK_PORT_BASE"
export FECIM_ORCA_ASSETS="$PWD/internal/browserui/assets"
# Only if dependencies are absent: (cd web && npm ci --cache "$AUTOWORK_CACHE/npm")
(cd web && npm run build:local)
# Under Autowork use autowork-run for builds/suites expected to exceed two minutes.
```

Extract the exact linker inputs, as `web/src/local/build-native.mjs` does.
Verify source freshness, not just agreement between two old manifests:

```bash
node --input-type=module <<'JS' > "$TMPDIR/orca-linker.env"
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const m = JSON.parse(readFileSync('internal/browserui/assets/local-manifest.json'));
const f = JSON.parse(execFileSync('node', ['src/build/build.mjs', '--fingerprint'], {cwd:'web'}));
if (f.build !== m.identity.build || f.UI !== m.UI || f.API !== m.API)
  throw new Error('Source drift: rebuild local assets');
console.log(`export ORCA_LDFLAGS='-X fecim-lattice-tools/workbench/hysteresis.BuildID=${m.identity.build} -X fecim-lattice-tools/internal/browserui.UIID=${m.UI}'`);
JS
. "$TMPDIR/orca-linker.env"
# Quote the entire GOFLAGS argument; retain the spaces within its linker value.
export GOFLAGS="'-ldflags=$ORCA_LDFLAGS'"
```

The harness uses `os.DirFS(FECIM_ORCA_ASSETS)` and production `New` asset
validation (local profile, Go/core identity, UI, API, engine and every asset hash).
It also rejects a native BuildID/UIID that does not match those actual assets.
Rebuild assets and re-extract linker inputs after **any Go source** change,
including test-only files. Do not substitute dummy assets or a copied old stage.

## Finite offline contracts (no tester, no indefinite server)

From the repository root with the preceding environment:

```bash
env CGO_ENABLED=1 go test -tags=orca_fixture ./workbench/study ./workbench/server -run 'TestOrcaFixtureContract' -count=1
env CGO_ENABLED=1 go test -race -tags=orca_fixture ./workbench/study ./workbench/server -run 'TestOrcaFixtureContract' -count=1
env CGO_ENABLED=1 go test ./workbench/study ./workbench/server -count=1
go list -f '{{.GoFiles}}' ./workbench/study
go list -f '{{.TestGoFiles}}' ./workbench/server
# A narrow repeat of actual-assets start/stop and all terminal controls:
env CGO_ENABLED=1 go test -tags=orca_fixture ./workbench/server -run '^TestOrcaFixtureContract/(real-assets-controls|worker-failure|late-comparison)$' -count=1
git diff --check
```

Tests create disposable roots under `TMPDIR`, bind only `FECIM_ORCA_PORT`, and
join workers, HTTP handlers and listeners before returning. They launch the same
harness as the interactive entrypoint. The default file lists must exclude
`orca_fixture.go`, `orca_fixture_test.go` and `orca_fixture_contract_test.go`.
The full merged check is the coordinator's gate, not a second worker check.

## Interactive launch

Use a compiled Go test binary so stdin is the controlling terminal (the `go test`
wrapper does not forward interactive stdin). The binary is not the production
application. Run it **from `workbench/server`**, where the fixed manifest lives:

```bash
export FECIM_ORCA_ROOT="$(mktemp -d "$TMPDIR/orca-manual.XXXXXX")"
env CGO_ENABLED=1 go test -c -tags=orca_fixture -o "$TMPDIR/orca-fixture.test" ./workbench/server
(cd workbench/server && FECIM_ORCA_FIXTURE=1 "$TMPDIR/orca-fixture.test" -test.run '^TestOrcaFixtureServer$' -test.v -test.timeout=0)
```

The root must be absolute, existing, empty and disposable. The harness generates
seven scenario projects under `generation-1/granted/` and a separate
`outside-ungranted/` directory which is **not** in the grant. Open the printed
single-use launch link in Firefox. For HYS-1, go directly to [the Worker check](#hys-1-step-15-local-worker) instead of opening a project.
For study tasks, navigate to Projects and open the named synthetic scenario from the granted root. Run with **one worker** (the harness
also forces one) using the normal UI. No terminal command starts/cancels a job
on behalf of the human browser task. Never capture the launch link/token in
speech transcripts, logs, screenshots or committed evidence.

Terminal commands, each followed by Enter:

```text
status
advance success
release success
hold-next-comparison
release-comparison
advance cancel-resume
release cancel-resume
fail-next-worker
renew
reset
shutdown
```

`advance SCENARIO` permits one evaluation; at most one advance can be pending.
`status` reports the zero-based point index and whether its checkpoint is held,
plus actual job state/counts; it also writes safe identity evidence. Wait for the
next held checkpoint before advancing again. `release SCENARIO` permanently opens
that scenario's gates for the current generation, even after context cancellation.
`renew` alone prints a fresh secret launch link; the evidence writer never does.
`reset` first revokes admission, cancels jobs, releases checkpoints and joins all
workers/requests/streams, then creates a fresh generation and server session.
Sign in again with `renew`. Old project bytes and generation identity records are
retained, not overwritten. `shutdown` and stdin EOF perform the same settled
cleanup; neither deletes evidence. Inspect evidence before removing **only your
own** disposable root and test binary.

## Task 2: late local comparison

Use **Build and bind the candidate** and **Interactive launch** above, not normal
`serve`. Use one Firefox tab and the same authenticated generation throughout.
Alt+Tab to the fixture terminal for each command, press Enter, then Alt+Tab back.

1. In **Projects**, activate **Open success** (or enter `success` in **Relative
   project path** and activate **Open project**). Visit **Configuration**, then
   **Experiment**. Leave **Workers** at 1 and activate **Run study**. Enter
   `release success` in the terminal. Wait for **Execution succeeded** and eight
   completed points. Go to **Results**.
2. Tab to one **Select run** checkbox and press Space. Confirm **Selected runs**
   contains exactly one ID. Enter `hold-next-comparison`; expect `comparison armed`.
   Shift+Tab back to **Compare metrics** and press Enter once.
3. Enter `status`. Wait for `comparison: held` before leaving Results. If still
   `armed`, check the selection and whether Compare was activated, then check
   `status` again. An unarmed comparison instead gives the normal “Select two to
   four distinct stored run IDs” error; return to Results and repeat step 2 with
   one selection.
4. Use the **Configuration** link. Check that its heading receives focus and
   Orca speaks its name and level once. Enter `release-comparison`; expect
   `comparison released`. Return to Firefox. Focus must stay on Configuration,
   not the document body, Results or an alert. Listen for any obsolete Results,
   “Action failed” or single-selection announcement. Record actual speech and
   focus separately, including any duplicate heading.
5. Use Firefox Back (Alt+Left) and Forward (Alt+Right). Check each heading and
   that the study remains open. Go Back to Results, verify the retained single
   selection (do not toggle it off), rearm and repeat Compare → held →
   Configuration → release. Finish with `shutdown` or stdin EOF.

`status` reports `comparison: idle` by default. The terminal arm applies once
across this listener generation, not to a particular tab. Only a GET of the
project analysis route with one `compare` run ID and the actual authenticated
single-selection 400 is held. The handler has finished; other reads and streams
continue. A second arm says `comparison already armed or held` and never queues.
Early or duplicate release says `no comparison held` and does not consume an
unused arm. Client cancellation clears a held response. Reset, shutdown and EOF
settle any hold and discard unused arms; after reset, renew and start over.

The tagged `TestOrcaFixtureContract/late-comparison` checks real loopback delivery,
not speech. The separate [Playwright check](../../../../web/test/e2e/workbench.spec.ts)
uses private route interception to check focus and alerts; it cannot provide a
human delay. Hosted delay is not covered. Human Orca speech and focus are **NOT RUN**.

## HYS-1 step 15: local Worker

1. In Firefox, open Hysteresis and wait for Material to work. Run a sine wave until the table has results, then pause.
2. Switch to the fixture terminal with Alt+Tab. Type `fail-next-worker` and press Enter. Expect `next Worker script read will fail once`.
3. Switch back to the same tab. Tab to **Discard and restart Worker** and press Enter. Listen for the `Worker HTTP 503` alert. Nothing should say results were saved or server-verified.
4. From **Discard and restart Worker**, press Shift+Tab to reach **Retry Worker** and press Enter. Material should work again and the old rows should be gone. Do not reload, renew, reset or stop the server between failure and retry.

The fault is off by default. Only the tagged fixture terminal can arm it, not
normal `serve` or an HTTP request. The next read of `engine/hysteresis-worker.mjs`
fails once; the manifest and files on disk are unchanged. Reset or shutdown clears
an unused fault. Record actual speech and focus separately for issue 29.

## Scenarios and independently fixed expectations

[`expected.json`](expected.json) is the oracle, not an Analyze-generated golden.
The synthetic evaluator is separate arithmetic. Sweep order is conductance
levels `[16,30]`, rows `[32,64]`, ADC bits `[4,6]`; the last axis varies fastest.
Point `i` has seed `17+i`. Model versions are `orca-fixture-v1-SCENARIO` so
scenario records cannot be confused/reused across roots. Fixed run IDs were
independently SHA-256 calculated from the canonical schema-1 identity JSON
(design, seed, model/evaluator versions, `inputs:null` for the empty input set),
not collected from a run.

For the original six scenarios, energy is `i+1 pJ`, latency `i+10 ns`, area is `(i+1)*100 um2` for indices 0–5,
then `6000` and `7000 um2`. Both objectives minimize; area must be `<=5000 um2`.
Thus indices 0–5 are feasible and only index 0 is Pareto. Every original successful metric
has model `SYNTHETIC ORCA FIXTURE v1`, evidence `simulation-default` and assumption
`Invented acceptance values; not physics or measurements`.

| Project | Preparation and expected terminal result |
| --- | --- |
| `success` | Start in browser, then `release success`: 8 committed, 6 feasible, 1 Pareto, 0 failed; succeeded/complete. |
| `design-failure` | `release design-failure`: index 7 commits an intentional `synthetic-domain` failure with no fabricated metrics; 8 committed, 7 successful, 6 feasible, 1 infeasible, 1 Pareto, 1 failed; job succeeded/complete. |
| `cancel-resume` | Start in browser. Enter `advance cancel-resume` three times, waiting for held indices 1, 2, then 3. At held index 3 exactly indices 0–2 have committed. Cancel in browser: acknowledgement is `cancelling`, **not terminal**. Enter `release cancel-resume`; settlement is cancelled/partial, 3 completed, 5 cancelled, 0 failed, 3 feasible, 1 Pareto. Resume via a fresh browser Run: 8 completed, exactly 3 reused, 6 feasible, 1 Pareto, 0 failed. |
| `completion-wins` | `release completion-wins`, wait for succeeded/complete before requesting cancel. The terminal success remains, without a cancellation request. This is the deterministic completion-first ordering; `cancel-resume` is the cancellation-first ordering. |
| `systemic-failure` | `release systemic-failure`: evaluator errors at index 3; failed/partial with three genuine records, 3 feasible, 1 Pareto, **zero** scientific failures/cancelled points. |
| `report-failure` | `release report-failure`: all eight commits finish, then the injected writer puts a regular file at `reports` and invokes the actual `report.GenerateRoot`, whose directory creation fails. Job failed but results complete: 8 successful, 6 feasible, 1 Pareto, 0 failed. No report JSON is fabricated. Reset for a fresh writer scenario. |
| `results-review` | `release results-review`: same terminal counts as `design-failure`, with tied zero energy and extra non-objective metrics. See the [fixed run key](#fixed-run-key). |

These scenarios use real auth, rooted commits/integrity checks, reuse,
reconciliation, report generation/failure, SSE and production terminal job
projection. They never construct replacement Job snapshots. Unresolved work is
not relabeled as a failed design point.

## Local Results review: tasks 4 and 11–13

Use the [interactive launch](#interactive-launch) above. In **Projects**, choose
**Granted project root**, enter `results-review` in **Relative project path**
(not `generation-1/granted/results-review`), then **Open project**. In **Study
steps → Experiment**, set **Workers** to `1` and activate **Run study**. In the
fixture terminal, `status` should show index 0 held. Enter `release results-review`.
Wait for **Execution succeeded** and **Results complete**: 8 committed, 0 reused
on a fresh generation, 7 successful, 1 failed, 6 feasible, 1 infeasible, 0
unusable, 1 Pareto, 0 cancelled. Use `status` again to bind the evidence, then
**View study results**. If polling stops, use **Reconnect authoritative state**.
For a clean retry, `reset`, `renew`, sign in again and reopen the relative path;
a second Run in the same generation may reuse commits.

### Fixed run key

Use `scenarios.results-review` (`results-review-v1`) and
`run_ids.results-review` in [expected.json](expected.json), **not** the shared
`records`. To reproduce the IDs without running the evaluator, hash the UTF-8
bytes of this compact JSON (index 0, no newline) with SHA-256. For indices 1–7,
substitute only `conductance_levels`, `rows`, `adc_bits` in the sweep order above
and `seed` = 17 + index. Preserve key order, decimal spelling and `inputs:null`.

```json
{"schema_version":1,"model_version":"orca-fixture-v1-results-review","design":{"schema_version":1,"device":{"material":"HZO","conductance_levels":16,"g_min_s":0.000001,"g_max_s":0.00003},"array":{"rows":32,"cols":32,"read_voltage_v":0.2},"circuit":{"adc_bits":4,"dac_bits":4,"tia_gain_ohm":10000,"tech_node":"65nm"}},"seed":17,"evaluator_version":"fecim-system-v1","inputs":null}
```

Indices below are **sweep indices**, not row positions. Both objectives still
minimize; the area constraint is unchanged. Only 0 is Pareto: it beats 1 on
latency despite their energy tie. Index 7 is a committed `synthetic-domain`
failure **without metrics**, not an infeasible success or a zero.

| Index | Run ID | Energy (pJ) | Latency (ns) | Area (µm²) | Result |
| --- | --- | ---: | ---: | ---: | --- |
| 0 | `af46f19b882e50fbdce37f842036c7dc30c3fe5d6090d3c6d1bb3d0dd355e499` | 0 | 10 | 100 | feasible, Pareto |
| 1 | `27278163aac24902e06b52f24bf378eebcc71922430765158b41459713e52371` | 0 | 11 | 200 | feasible |
| 2 | `31d9dfa8fbb9d2201f6e065c232a62583d97b563c7cd95adc99d2d676837425c` | 3 | 12 | 300 | feasible |
| 3 | `c6e9a09b4e99dc00fed6fbea3e4b85e1763d7d83251486a1ef1895e5d0d4ab99` | 4 | 13 | 400 | feasible |
| 4 | `f301cbc53aa72ec5997aecd7e00f60bcf1e958790f9703007825f7c1b790ca99` | 5 | 14 | 500 | feasible |
| 5 | `8eae8e0ac5ad33bb4f117304e0852706c1f30b2246b2c6678037eb46c295c535` | 6 | 15 | 600 | feasible |
| 6 | `db7a82fa436acb8458c2f9ae99ad91bf369de8f18c4bd0c1080d49faf8c04b37` | 7 | 16 | 6000 | infeasible |
| 7 | `22de9d0101a006af0b2ed96ddb201ae4c02a4528ea4bcb510b6bf4a38a1074a5` | — | — | — | failed |

### Keyboard checks

- **11 — table.** Set **Filter runs** `all`, **Sort runs** `energy_pj`,
  **Descending** unchecked, **Page size** `2`, then **Apply query**. Check the
  caption and use **Next runs** / **Previous runs**: pages 1–4 are `[1,0]`,
  `[2,3]`, `[4,5]`, `[6,7]`. Check **Descending**, apply again: `[6,5]`,
  `[4,3]`, `[2,1]`, `[0,7]`. The zeros stay in ascending ID order even across
  pages; unavailable sorts last. Restore ascending. Apply `feasible` for the
  first three ascending pages (6), `failed` for `[7]`, `pareto` for `[0]`.
  There is no infeasible filter; inspect 6 under `all`. For empty results, open
  `success` separately, **Run study**, `release success`, wait for completion,
  then apply `failed` with the same sort and size: page 1 of 1, 0 results.
- **4 — values.** Return to `results-review`, `all`, ascending. Read headers,
  **Evidence**, **Assumptions** and the run-ID button's raw **Run details and
  provenance**. The model and synthetic assumption above apply throughout.
  All metrics are `simulation-default` except `latency_delta_ns` (`derived`):
  `latency_delta_ns = latency_ns - 20 ns (fixed synthetic reference)`, giving
  −10 through −4 ns for 0–6. Other extras are constant on successes except as
  noted below. These are Go strings, **not recorded speech**.

  | Metric / index | Go Display | Go Speakable |
  | --- | --- | --- |
  | `energy_pj` 0, 1 | `0 pJ` | `0 picojoules` |
  | `polarization` | `15 µC/cm²` | `15 microcoulombs per square centimeter` |
  | `current` except 2 | `1e-12 A` | `1 times 10 to the minus 12 amperes` |
  | `resistance` except 2 | `2000 Ω` | `2000 ohms` |
  | `resistance` 2 | `2e+20 Ω` | `2 times 10 to the plus 20 ohms` |
  | `latency_delta_ns` 0 | `-10 ns` | `minus 10 nanoseconds` |
  | `latency_delta_ns` 2 | `-8 ns` | `minus 8 nanoseconds` |
  | `latency_delta_ns` 4 | `-6 ns` | `minus 6 nanoseconds` |
  | `probe` except 2 / at 2 | `2 V` / `3 mV` | `2 volts` / `3 millivolts` |

  Unavailable cells display `Not available`; Speakable adds `: ` and the reason.
  Compare `current` on 2 (`Metric was not produced`) and 7 (`Run did not succeed`),
  both without a raw metric, with `marker` on successes (raw `9 widgets`,
  `Unsupported metric unit "widgets"`, evidence retained). Go does not round or
  force `2e+3 Ω` for `2e3 Ω`. The plus-20 example exercises a positive exponent;
  it does not waive task 4's plus-3 or approximation requirements.
- **12 — comparison.** Check **Select run** for 0 on page 1, then **Compare
  metrics**. Expect **Action failed**: `Select two to four distinct stored run IDs`.
  **Dismiss error**, add 2 on page 2, apply `pareto` to hide 2 and compare again.
  Both IDs remain in **Selected runs** and as columns. `probe` says `Metric units
  do not match`; the original values remain in the run table, not converted or
  zeroed. Restore `all`, add 4 and 7 on pages 3 and 4, compare in order 0,2,4,7.
  Try 6 as a fifth: `A fifth run was refused; the first four remain selected.`
  Use **Remove** followed by the ID in the summary before replacing a selection.
- **13 — plot.** With size 2, change pages and check **Result plot** still covers
  `all-filtered-runs`: `all` plots 7 of 8, omitting only index 7; `feasible` plots
  6 of 6, omits none; `failed` plots 0 of 1, omitting index 7. The analysis JSON gives
  `Energy or latency is unavailable for this run` for omitted index 7. The
  failed-only figure says `No filtered runs have comparable finite energy and latency`.
  Energy (pJ) / Latency (ns) bounds are 0–7 / 10–16 for `all`, 0–6 / 10–15 for
  `feasible`. Use the table for exact values. The caption gives counts, not the
  omitted ID/reason, units, extrema, findings or mirrored selection text.

No background Results refresh, spoken selection count, rounded fixture or hosted
counterpart is supplied. Check actual speech, focus and missing content against
the original manual criteria; never count engineering expectations as a PASS.

## Runtime identity and evidence

Run `status` after each observation and before reset. `identity.json` at the root
and in the current `generation-N/` records fixture revision/expected-manifest
hash, candidate Git revision, repository-relative tracked fixture diff hash,
exact hashes of all five fixture sources (including untracked files), native test
binary hash, full local manifest (core/Go/UI/API and asset hashes), original
project document digests, expected scientific IDs, actual committed records and
real job snapshots with input/results revisions. The current root record follows
the latest generation; each older generation keeps its final settled record.
Random project/job handles in that record are not launch credentials. The
record contains neither root paths nor cookies/session/bootstrap tokens. Keep
private raw evidence outside Git; do not commit generated assets, test binaries,
launch links or workspace paths. On a dirty checkout, use source and binary hashes,
not the Git revision alone, to identify the tested candidate. The
`tracked_fixture_diff_sha256` field covers only the five named tracked fixture
paths against HEAD; Git omits untracked files. `fixture_source_sha256` binds their
actual bytes regardless of index state. Git evidence command failures fail the
harness rather than producing a success-shaped empty digest.

Actual human tasks must still record tester, OS/Firefox/Orca/synthesizer settings,
keyboard layout, speech, focus and per-task outcome. Automated fixture contracts
only establish engineering setup, never speech or accessibility qualification.

## Local Configuration for tasks 5 and 6

This is a separate setup for [YAML preservation and stale edits](../../../../docs/internals/testing/browser-workbench-orca-acceptance.md#5-preserve-yaml-and-perform-a-byte-identical-no-op-save).
Use the normal authenticated **local** binary, not the Go harness above, a static
preview or hosted. No Go test tags, HYS session, tester or human result are
needed to run the automated checks. Human Firefox/Linux/Orca verdict: **NOT RUN**.

### Start a disposable session

Use two Bash terminals at the same isolated checkout root on Linux. In both,
use the same **new, empty, private**, short absolute `TMPDIR` (not a symlink),
assigned `AUTOWORK_PORT_BASE` with base through +16 free, and `umask 077`.
Use Go 1.26.12 with CGO/desktop libraries, Node 24.19.0 and npm 11.17.0
([web setup](../../../../web/README.md)). Start with no harness `GOFLAGS`.
Stop on any failed command. In terminal A:

```bash
: "${TMPDIR:?Set a fresh private temporary directory}"
(cd web && npm ci && npm run build:local)
node web/src/local/build-native.mjs "$TMPDIR/fecim"
git rev-parse HEAD
sha256sum < "$TMPDIR/fecim"
sha256sum internal/browserui/assets/local-manifest.json web/test/orca-config{,.test}.mjs \
  web/test/e2e/workbench.spec.ts examples/research-design-workbench/*.yaml
node web/test/orca-config.mjs
```

A prints a private `Grant:` and the baseline `project.yaml` SHA-256. Leave A
running. It takes **no path arguments**. It makes four new studies, only from
`project.yaml`, `design.yaml` and `sweep.yaml` in the pinned example. Expected
bytes and digests stay in memory outside the grant. The original has
`name:   'Orca original'   # keep this comment`, CRLF, no final newline and
unexposed `model_version: fecim-system-v1`.

In terminal B, serve only that fresh grant (not `TMPDIR` itself):

```bash
: "${TMPDIR:?Use the same private temporary directory as terminal A}"
: "${AUTOWORK_PORT_BASE:?Set your assigned port base}"
grants=("$TMPDIR"/orca-config-*)
if [[ ${#grants[@]} == 1 && -d ${grants[0]} && ! -L ${grants[0]} ]]; then
  "$TMPDIR/fecim" serve --root "${grants[0]}" --port "$((AUTOWORK_PORT_BASE + 12))"
else
  echo 'Expected one fresh grant; restart in an empty private TMPDIR.'
fi
```

Use a disposable Firefox session. Open B's single-use loopback link within
60 seconds (Ctrl+L, paste, Enter); if expired, type `renew` in B for a new
link and start again. Keep links, tokens, paths, clipboard contents, screenshots,
transcripts and raw logs private. Never use a real project or another writer.

### Keyboard procedure

Use Tab/Shift+Tab to the named control, Enter to activate, Ctrl+A then type to
replace a field, and Orca browse commands to read the heading, status and alert.
For **each** study choose **Projects**, **Close project** if one is open, then
**Relative project path**. Enter the study directory name, Tab to **Open project**,
press Enter, wait for **Project opened**, then activate **Continue to Configuration**.
Check **Study name** is `Orca original` and **Hypothesis** is `Increasing ADC
resolution trades area and energy for readout fidelity.`

Below, **save** means **Save project.yaml** only. Wait for each operation to
finish (save enabled again and status or new conflict present). For each terminal
command Alt+Tab to A, type just the command, Enter, wait for `OK` and the SHA-256,
then return to Firefox. Do not queue edits, race a request, refresh the tab, or
use a delay as proof of completion. A cannot observe HTTP or speech.

**5 — `orca-save`**

1. Save untouched. Read the status. Run `check-original`; require the baseline.
2. Replace Study name with `Temporary`, then replace it with `Orca original`
   **before** saving. Save once. Run `check-original` again; require the baseline.
3. Replace Study name with `Orca changed`, save, then activate **Reload
   configuration and discard edits**. Confirm `Orca changed`. Run `check-saved`.
   This checks the actual Go rewrite including the comment, model version and
   both untouched documents. Formatting can normalize on this real edit only.

All three statuses are **Saved project.yaml**. This is not “unchanged”; the
second identical message may not produce a new announcement. Record what was
actually heard and focused. The verifier checks bytes, not whether a PUT happened.

**6 — three independent studies**

1. `orca-stale`: type `Orca draft` in Study name, **do not save yet**. Run `first`,
   then save. Read **Configuration conflict**, Study name, yours `Orca draft`,
   on disk `Disk one`. Check the draft remains. Run `check-first` (same hash as
   `first`). After review run `second`, then activate **Reapply reviewed edits**.
   Read the second conflict: same draft, disk `Disk two`. Run `check-second`
   (same hash as `second`). Review again and activate **Reapply reviewed edits**
   without another external edit. Expect **Saved project.yaml**, `Orca draft`
   and Hypothesis `External two`. Run `check-reapplied`. The external edits
   change both fields; only Study name was submitted, so only it is listed.
2. `orca-noop`: leave the freshly loaded fields alone. Run `noop`, then save.
   Expect a conflict with no field entries, not success. Run `check-noop`
   (same hash as `noop`). Activate **Reload and discard my edits** in the alert.
   Confirm `Disk one` and `External one`.
3. `orca-missing`: type `Orca draft` without saving, run `omit`, then save.
   Check the retained draft, read the conflict and run `check-omitted` (same
   hash as `omit`). **Presentation gap:** the response marks the name unavailable,
   but the alert says “on disk Literal editor text; no unit conversion or automatic
   merge”, not “On-disk field is unavailable”. Do not count this as the required
   missing-value announcement. Do **not** reapply or reload invalid YAML. Run
   `restore` first; require the baseline. Now activate **Reload and discard my
   edits**, confirm `Orca original` instead of the draft and run `check-restored`.

For example, `second` before `first` yields `Refused: Unexpected bytes:
orca-stale/project.yaml`. Stop on unexpected bytes, a replaced file, missing
confirmation or an unexpected outcome. Do not force a write. If still at the
known omitted state, `restore` accepts only those exact bytes. Close the tab,
stop B with Ctrl+C and type `quit` in A (EOF also exits). Inspect private evidence,
then remove only your own disposable directory. Repeat with a fresh directory,
not an existing destination. These guards assume serialized actions in a private
session, not protection from a simultaneous hostile writer.

### Automated evidence for tasks 5–6 (2027-01-01)

From the repository root, with the same prerequisites and Playwright engines
installed per the web setup, run serially **without** the manual server:

```bash
node --test web/test/orca-config.test.mjs
go test -count=1 ./workbench/project ./workbench/server -run '^(TestSaveConfiguration|TestWebResearchWorkflow)$'
(cd web && npm ci && npm run typecheck && npm test && npm run build:local && \
  FECIM_WEB_PROFILE=local FECIM_WEB_SUITE=shared npm run test:e2e -- test/e2e/workbench.spec.ts --project=desktop-firefox --project=desktop-chromium)
env CGO_ENABLED=1 xvfb-run -a go test ./... -timeout=10m
git diff --check
git diff --exit-code -- examples/research-design-workbench
```

Ubuntu 24.04.5, standalone base 20200 (+12 for the authenticated server).
Focused RED: `ERR_MODULE_NOT_FOUND` for `orca-config.mjs`; GREEN: 6/6, including
terminal input, corruption, wrong state and file substitution. Both named Go
tests passed. Typecheck, 24 Node tests and local build passed. Use a real path
for `TMPDIR` in `npm test`: a symlink prevented the existing stage test from
matching its injected failure path on the first attempt. Workbench: 14/14,
seven each on desktop Firefox 150.0.2 and Chromium 156.0.8078.149, no skips.
A separate automated Firefox run drove the terminal and embedded binary through
both no-ops, changed save and two conflicts to successful reapply. The full
CGO/Xvfb Go check passed (164 packages with tests), as did both diff checks.

The local spec checks each separate configuration PUT, exact `If-Match` and
`{document:"project.yaml", changes:…}` (never replacement YAML). Both no-ops
returned 200 and the loaded ETag, first `[]`, then only `/name` = `Orca original`.
The changed save returned a new ETag and reloaded value. Both draft conflicts,
the stale empty save and missing-name save returned 412 without changing disk.
Each reapply used the preceding 412 `revision`; only the second succeeded.
Missing-name evidence is `on_disk_available: false` and `Availability: unavailable`,
not proof of speech. These engineering checks do not qualify focus or speech.

Candidate source base `b2573e44631fa0dca587ddf5e45acbec734c44ba` plus the test
files identified below. SHA-256 values for this run (record your own; retain the
local manifest privately for its Go/core, UI, API and per-asset/WASM hashes):

| Input or checkpoint | SHA-256 |
| --- | --- |
| Embedded candidate built for terminal check | `1c7ff0be2ab0557003034769740cabb2b054daf390b698c0ddab296b68f99668` |
| `internal/browserui/assets/local-manifest.json` | `46cfea299a830c868c16bffb35ee2c21c2d29ddf5d4f4df83f2aebcb53dbed51` |
| `web/test/orca-config.mjs` | `0776efada09b1372266e6a4165949ec6fa11c8b2550f571df51cbdb400e248ac` |
| `web/test/orca-config.test.mjs` | `7d7305c9bafcf734b8a1ecc82d6f3edace751c54ac0a4eeba597ab61342ceca5` |
| `web/test/e2e/workbench.spec.ts` | `0df7854c14096a781700ba0b650816f81f3b03701266a47a95714b97f99a19ec` |
| Baseline / both no-ops / restored | `5938b58d9b6e69c28011901b8eb8ac7c4a095e405a01cd1ae319b766e1402718` |
| `check-saved` | `8ef90efef62fe2c5f14edd8b420b863423f1543dab4b5d16b3f397e4e983c9c6` |
| `first` / `noop` and corresponding checks | `4b89f932b74b39d010fa994803afaf8c98400f2f602fc6ebdf733db3769b62f2` |
| `second` / `check-second` | `a76afde8398a963c43cf88c98dc167332b70f5229bbcbfa7f03af9c1c5d84343` |
| `omit` / `check-omitted` | `14f8ff8f0a9d525bfaf6329ee6429c876a37e0f72bd9a678466cbc5b08d4abf5` |
| `check-reapplied` | `ce164d1894e0000b09d96c2df2c614049961fa772b7ba6a3ed5a055a3534f1eb` |
