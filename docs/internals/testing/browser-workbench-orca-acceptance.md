# Accessible browser workbench — Orca manual acceptance gate

Status: NOT RUN. This is the tracked manual Orca script for [issue 30](https://github.com/TrebuchetDynamics/fecim-lattice-tools/issues/30). It was restored on 2026-12-03 from commit `8f5c9dad^`, path `docs/internals/superpowers/specs/2026-10-25-accessible-browser-workbench-orca-acceptance.md`. That folder is now ignored private planning. Only this header, the next paragraph's link and the final "Known mismatches" section are new. The text below was written before the browser workbench existed, so it uses future tense. For local tasks 5–6 use the separate [Configuration setup](../../../workbench/server/testdata/orca/README.md#local-configuration-for-tasks-5-and-6). Fixtures for local tasks 7 to 9 now exist in [workbench/server/testdata/orca/README.md](../../../workbench/server/testdata/orca/README.md). Record results in a separate result file, not here. HYS-1 is in [react-hysteresis-orca.md](react-hysteresis-orca.md).

Related owner: approved design direction and decision register, `docs/internals/superpowers/specs/2026-10-25-accessible-browser-workbench-design.md` in commit `8f5c9dad^`. It is not tracked now. Update both documents together when the interaction contract changes. These scripts implement decisions BW-07 through BW-14; they do not reopen them.

## Test environment and evidence

Use Linux, Firefox and Orca, with keyboard only throughout the application tasks. Qualify **both builds of the same React app**, recording deployment profile (hosted/static or local/embedded), exact OS/Firefox/Orca/synthesizer settings, keyboard layout, frontend/core/WASM fingerprints and fixture revision. Record date, tester, task ID, actual speech, focus, result and evidence. Speech transcripts must not contain launch tokens or unpublished data. Automation is supporting evidence only.

Applicability: local profile runs tasks 1–14. Hosted profile runs shared read/presentation/navigation tasks 2, 4, 11, 12 and 13 using bundled or explicitly selected read-only fixtures, plus hosted-specific tasks 15–17 below. Local server/project/save/export tasks do not become waived hosted capabilities: task 15 proves their instruction-only boundary. Hosted progress/cancel/refresh uses task 16's ephemeral-worker contract, not tasks 7–10's persisted server job contract. Record per-profile pass/fail/not-run, and never treat a local pass as a hosted pass. Any feature later enabled in hosted mode needs its applicable shared and model-specific tasks added; do not silently expand this matrix.

Use normal Orca browse/table commands as well as Tab/Shift+Tab and native control keys. A task does not pass merely because tabbing reaches a control: table cell/header reading must work. Do not use a mouse, visual plot inspection, DOM inspector or another browser to rescue a failed task. A sighted observer may document behavior, but must not supply information unavailable through Orca. Terminal setup and fixture preparation are allowed prerequisites, not substitutes for browser interactions.

Quoted announcements below specify required content, not exact synthesis punctuation or a mandated verbose sentence. Required roles, names, units, exponents, counts and context must be intelligible without visual interpretation; duplicate speech, misleading precision or dropped signs fail. If actual speech differs harmlessly, record it and explain equivalence. A tester cannot waive missing content by guessing from the screen.

All applicable required tasks must pass for both deployment profiles built from the same candidate and documented supported environment. Any failure or unrun task prevents an Orca acceptance claim. After a fix, rerun affected tasks and any shared-focus/speech regressions; do not reuse invalidated evidence. There is no automated or agent-authored human sign-off.

## Future fixture requirements

The implementation must provide reproducible, explicitly synthetic acceptance fixtures and an expected-value manifest. They are not experimental measurements or physics validation evidence. Fixtures must not silently reuse changing production-model expectations.

- A granted workspace containing a valid starter study and a comparison study; an unrelated outside directory must remain inaccessible. Include spaces in a project name.
- A result fixture with 8 committed records, 6 feasible, 1 Pareto and 0 failed; a second terminal fixture with a nonzero design-point failure count. The prepared manifest supplies exact expected records, values and evidence.
- A paginated result fixture with at least three pages, sortable equal values (to check stable ID tie-breaking), filterable feasible/infeasible/failed results, missing metrics and distinct evidence labels. Set a small page size through a supported test configuration.
- Presentation fixtures containing `15 µC/cm²`, `1e-12 A`, `2e+3 Ω`, `0 pJ`, a negative quantity, a rounded quantity and unavailable values with reasons. Include a unit not supported by the speech vocabulary to verify explicit unavailability rather than guessed pronunciation.
- YAML fixtures with comments, an unexposed schema-supported field, nonstandard spacing/quoting, CRLF, missing final newline and a saved original-byte digest. Include external-edit scenarios with a known conflicting field.
- A controllable long experiment that can be paused at a test checkpoint, cancelled after some commits and resumed. Include controllable failure/report-write and completion/cancel races. Do not depend on a fast machine being slow enough for a human to press Cancel.
- A build-identity mismatch scenario for a stale cached UI, plus missing/stale asset scenarios for separate automated build/startup checks.

Fixture controls must be test-only, not an unauthenticated production endpoint. If fixtures or controls do not yet exist, record the affected task as **not run**, not passed. During real acceptance, replace symbolic page counts/values below with the fixture manifest's exact expectations.

## 1. Launch, authenticate and discover permitted projects

**Start state:** Server stopped; granted and outside directories prepared; Firefox and Orca running. Tester has terminal access.

**Goal:** Reach the application without persistent credentials or access outside granted roots.

**Steps:**
1. Launch with only the prepared workspace granted. Open the terminal's one-time launch URL using the keyboard.
2. Reach Projects and enumerate available projects through Orca.
3. In a separate unauthenticated Firefox context, replay the used launch URL and confirm authentication is not recreated by that token. Separately test a link older than 60 seconds in an unauthenticated context. Closing an authenticated tab alone does not revoke its session cookie.
4. Request a fresh launch link using the terminal renewal action and authenticate again without stopping the server.

**Required announcements:** Projects heading; names and selection controls for permitted projects; expired/used-link state and an understandable instruction to obtain a new terminal link. No outside project names or secret values in application announcements.

**Failure criteria:** Link expiry/replay is accepted; renewal requires killing running work; token remains in the address bar after bootstrap; unauthenticated project data is readable; outside roots can be browsed. Header/CSRF/path attack coverage also needs automated tests and is not certified by this manual task alone.

## 2. Navigate views and browser history

**Start state:** Authenticated Projects view; valid study open.

**Goal:** Identify each destination without searching the old view.

**Steps:** Navigate Projects → Configuration → Experiment → Results, then use Firefox Back and Forward. Repeat one transition with a deliberately delayed response, immediately navigating elsewhere before it completes.

**Required announcements:** Each completed navigation focuses and speaks the new descriptive view heading and heading level. The late response does not pull focus back or announce an obsolete view. Background updates do not move focus.

**Failure criteria:** Focus stays on a removed control, falls to the document body, moves to an obsolete view, or announces a heading twice through redundant live-region echo. Browser history loses the active project without an explanation.

## 3. Create, validate and correct a study

**Start state:** Authenticated Projects view within the granted workspace; unused destination name available.

**Goal:** Create a starter study and recover from invalid configuration without losing input.

**Steps:**
1. Create a study with a validated subdirectory name and configured starter sweep.
2. Open Configuration and use Orca to inspect field labels, units, help, hypothesis, objectives, constraints, citations and input hashes.
3. Submit at least two fixture-defined invalid values.
4. Follow each error-summary link, correct the value and submit successfully.

**Required announcements:** Configuration heading; complete field names and units; on failed submit, focus the summary and announce “Save failed”, error count and field-specific reasons. Links focus the correct fields. Success identifies the saved/validated state and Go-provided point count without focus theft.

**Failure criteria:** Errors are color-only, summary is not focused, corrections/other edits disappear, units are inaccessible, existing directories are overwritten, or browser-side calculation substitutes for authoritative validation.

## 4. Read values, units, exponents and evidence

**Start state:** Presentation fixture open in Results, including details and a plot summary.

**Goal:** Obtain the same quantitative meaning as a sighted reader without deciphering symbols.

**Steps:** Read fixture values with Orca table navigation, then details and relevant field help/conflict examples. Read metric/run headers and evidence with each value.

**Required announcements:** “15 microcoulombs per square centimeter”; “1 times 10 to the minus 12 amperes”; “2 times 10 to the plus 3 ohms”; “0 picojoules”; correct negative sign, approximation and evidence. Missing metrics say “Not available” and the reason; unsupported unit pronunciation is explicitly identified. Metric and run context remain available through table headers.

**Failure criteria:** Exponent sign, scale or unit is lost/mispronounced; unavailable becomes zero; speech claims extra precision; a symbol-only aria-label passes while native cell reading remains unintelligible; value is read twice; ARIA replacement hides headers or evidence. Capture actual speech, not an assumed accessible-name string.

## 5. Preserve YAML and perform a byte-identical no-op save

**Start state:** YAML fixture open in Configuration; original bytes/digest recorded by fixture preparation.

**Goal:** Save exposed fields without destroying comments/unexposed data, and make no changes on a no-op.

**Steps:**
1. Save without editing. Repeat with a field restored to its original semantic value before saving.
2. Change one exposed value and save.
3. Reload and inspect that value. A fixture verifier compares original/no-op bytes and confirms retained supported unexposed fields/comments after the changed save.

**Required announcements:** Saved/unchanged outcome, correct retained field value and no fabricated validation errors. Browser focus remains on a meaningful action/status, not an unrelated view.

**Failure criteria:** Either no-op changes any byte, line ending, quoting, whitespace or final newline; comments/unexposed values disappear after a changed save; UI submits a replacement YAML document instead of field changes; failed saves partially alter files. Exact byte preservation requires automated/verifier evidence in addition to speech; hearing “unchanged” is not proof.

## 6. Resolve a stale-edit conflict as text

**Start state:** Configuration loaded with a known ETag; unsaved edits present. Fixture helper changes a conflicting field on disk and an unrelated supported field after loading.

**Goal:** Understand and resolve concurrency without a visual YAML diff or silent overwrite.

**Steps:** Submit the stale edit. Read each conflict entry, including an unavailable/deleted-value case. Choose review/reapply against the current revision. Repeat with another external change before reapply, then exercise explicit reload/discard.

**Required announcements:** Conflict-view heading; readable field-by-field list such as “Energy limit: yours 50 picojoules; on disk 40 picojoules”; distinct missing versus zero values; clear reload/discard and review/reapply controls. A repeated conflict is explained without losing attempted edits.

**Failure criteria:** Visual diff is required; conflict fields or actions are unnamed; stale/no-op save overwrites disk; unrelated external changes disappear; browser silently force-saves. Record supporting `412`/ETag test evidence separately.

## 7. Start an experiment and hear bounded progress

**Start state:** Validated long-experiment fixture with known total, worker limit and a pause checkpoint.

**Goal:** Start computation while keeping control of navigation and speech.

**Steps:** Start the sweep, inspect state, then navigate among controls/read table content while the fixture produces frequent progress updates. Reload the page during execution and recover the active job.

**Required announcements:** Start once, point total and worker context; intelligible count progress at most once per five seconds during ordinary progress. Current focus does not move and speech does not become a queue of per-run notifications. Reload finds the active experiment and exposes a current snapshot, not a second execution.

**Failure criteria:** Every point interrupts speech, focus jumps, reload duplicates computation, browser disconnect cancels work, reused/failed counts are double-counted, or a lost SSE connection is announced as completion. Record timing observations.

## 8. Cancel, settle and resume

**Start state:** Long-experiment fixture paused after a known subset of committed runs, with unresolved work remaining.

**Goal:** Distinguish a cancellation request from settled cancellation and preserve completed work.

**Steps:** Request cancellation. Read status before the fixture releases its final worker. Release the checkpoint through the test helper, wait for terminal confirmation, inspect committed results and rerun. Also exercise the controlled completion/cancel race.

**Required announcements:** “Cancellation requested” while nonterminal; only after settled writes/workers, “Experiment cancelled”, actual partial run/feasible/Pareto/failure counts and remaining-not-run context. Resume reports reused work. If completion wins the race, announce the true completed outcome rather than both outcomes.

**Failure criteria:** Request acknowledgement claims finished cancellation; unevaluated work is counted as scientific failures; committed data disappears; unchanged completed points are needlessly rerun; terminal outcome is announced twice. Core artifact/reuse checks need automated evidence too.

## 9. Hear completion and systemic failure accurately

**Start state:** Controlled success fixture with expected 8/6/1/0 counts, a design-point-failure fixture and a systemic/report failure scenario.

**Goal:** Know whether work finished, what succeeded and which results remain available.

**Steps:** Complete each scenario while focus remains on an unrelated readable control. Reconnect SSE/reload the completed job and read its persistent status.

**Required announcements:** For the success fixture, “Experiment finished: 8 runs, 6 feasible, 1 Pareto, 0 failed”. For design-point failure, actual nonzero failure count. For systemic/report failure, explicit failure/reason and available committed results, not an unqualified successful finish. No repeated terminal interruption for the same terminal revision.

**Failure criteria:** Any required count is omitted or derived from plot marks; report failure is hidden as success; reconnect repeatedly announces completion; focus is stolen; failed-design-point results are discarded or hidden.

## 10. Recover after server restart and detect build mismatch

**Start state:** Open project with known committed runs and an active or completed execution; recorded build identities.

**Goal:** Recover trustworthy disk results after ephemeral session/execution state disappears.

**Steps:** Stop/restart the server through the test setup, reauthenticate, reopen the same project and revisit the old execution. Inspect persisted runs and offer/start a resumed sweep. Separately load a stale cached UI against the controlled mismatch scenario.

**Required announcements:** Connection/session loss with recovery action; after the old execution's `404`, explain that execution state is unavailable after restart but stored runs can be inspected. Mismatch warning states that the UI/core build pairing is unexpected and provides a reload/recovery path. Exact version/fingerprints can be read/copied for a report.

**Failure criteria:** UI invents old job success/cancellation, hides intact runs, claims interrupted compute is still active, clears disk data, silently uses incompatible assets, or shows only a hash-equality warning for intentionally different core/frontend fingerprints. A stale/missing asset startup refusal also requires separate automated coverage.

### Task 10 local procedure — 2027-01-01

This supplements the original criteria and the December notes below. **Manual Orca result: NOT RUN.** The key is to keep tab A alive. A fresh launch replaces the current document with Hysteresis, so always reauthenticate in tab B of the **same** private window. The two tabs share the new cookie, not the in-memory execution. No reset fixture, interrupted write, developer tools or API commands are needed.

#### Prepare once

Use an isolated Linux checkout with the exact Go from `go.mod`, CGO and [desktop libraries](../../guides/installation.md#desktop-build-dependencies), Node 24.19.0, npm 11.17.0 and [provisioned Playwright engines](../../../web/README.md#browser-and-scientific-checks). Reserve the assigned `AUTOWORK_PORT_BASE` through `+16` exclusively. From the repository root, in one private Bash terminal with GNU `timeout`, run these steps serially. Stop on any error or timeout. The two-hour limits are safety stops, not task timing targets; if one expires, discard the case and start fresh. Use no real projects, browser accounts, debug logging, clipboard history/sync or recording. Keep raw logs and existing suite artifacts private; never copy launch links, cookies, terminal scrollback or private paths into evidence.

```bash
umask 077
: "${AUTOWORK_PORT_BASE:?export the assigned base first}"
unset DEBUG PWDEBUG
lab=$(mktemp -d /tmp/orca.XXXXXXXX) || exit 1
export TMPDIR="$lab"
port=$((AUTOWORK_PORT_BASE + 16))
mkdir "$lab/restart" "$lab/empty" "$lab/browser1" "$lab/browser2"
git rev-parse HEAD
timeout 60 go version && node -v && timeout 30 npm -v
(cd web && timeout -k 10s 10m npm ci && timeout -k 10s 15m npm run build:local && timeout -k 10s 15m node src/local/build-native.mjs "$TMPDIR/fecim-orca")
sha256sum < "$TMPDIR/fecim-orca"
sha256sum internal/browserui/assets/local-manifest.json web/dist-local/engine/manifest.json
(cd web && timeout -k 15s 10m node test/orca/local-restart.mjs "$TMPDIR/fecim-orca")
# Only for these native tests: map their +94 and +95 listeners to the reserved base and base +1.
AUTOWORK_PORT_BASE=$((AUTOWORK_PORT_BASE - 94)) timeout -k 10s 10m go test -count=1 -v ./cmd/fecim-lattice-tools ./workbench/server -run '^(TestServeCommand|TestBrowserShutdownCancelsBeforeHTTPDrain|TestHysteresisLocalSession|TestWebResearchWorkflow)$'
```

Record the revision, binary SHA-256, UI, synthetic UI, core, manifests and normal asset digest for **your** build. The [opt-in check](../../../web/test/orca/local-restart.mjs) runs both cases in each engine with its own temporary grants, not the two directories above. Missing engines, skipped scenarios or failed checks are not passes. `TestServeCommand` checks missing/stale assets separately, including rejection before listening; that refusal is **not** the browser warning.

Use Firefox with Orca running and only loopback navigation. Switch applications with Alt+Tab, tabs with Ctrl+PageUp/PageDown. Use Tab/Shift+Tab and Enter for links/buttons and Orca browse and table commands to inspect results. For each launch, use the keyboard to transfer the one-time terminal URL directly to the indicated tab's address bar (Ctrl+L, paste, Enter; clear the clipboard). Wait for Hysteresis and an enabled Material control. If the link expires or was used, type `renew` and Enter in the running server terminal. In the failed sign-in tab, navigate to `about:blank` first, then open the new link. Changing only the fragment on the failed page does not rerun sign-in. Never reload A to fix authentication. In Hysteresis, expand **Model assumptions, material and build identity** to inspect UI and Identity / build; compare each to its own expected hash, not to each other.

#### Restart with a completed study

```bash
timeout -k 10s 2h firefox --new-instance --profile "$lab/browser1" --private-window about:blank &
timeout --foreground -k 10s 2h "$lab/fecim-orca" serve --root "$lab/restart" --port "$port"
```

1. Sign in in A. Follow **Projects**. Enter `orca-restart` in **Project name**, activate **Create project** and wait for “Project opened”. In **Study steps** choose **Experiment**, leave Workers at 1 and activate **Run study** once. Wait for “Execution succeeded: 8 of 8 points committed; 0 reused, 0 failed, 0 cancelled”. Do not stop a running job.
2. Follow **Results**. In the runs table, record all eight distinct **Run ID / inspect** row headers, not row numbers. Return to **Experiment** and locate **Reconnect authoritative state**. Leave A open there.
3. In the server terminal press Ctrl+C and wait for the prompt. Restart the **same** candidate on the **same** grant and port:

   ```bash
   timeout --foreground -k 10s 2h "$lab/fecim-orca" serve --root "$lab/restart" --port "$port"
   ```

4. **Before signing in**, activate **Reconnect authoritative state** in A. Read the status above the controls: “Connection interrupted” and “Authentication required; renew launch link in terminal”. Do not choose Run or Discover. Open B with Ctrl+T and use the restarted server's fresh link there. Return to A and activate **Reconnect authoritative state** again.
5. Listen for “Execution is no longer known after restart or eviction. Reopen the project and inspect integrity-checked stored runs; no terminal outcome is assumed.” Check **State** for “Unknown — execution no longer known”. Record where focus goes as Reconnect becomes disabled. Report any retained success text, misleading counts, lost focus or missing announcement separately. The authenticated 404 is not a terminal outcome. If A was replaced, the old ID is lost; start the case again with fresh scratch directories.
6. In B follow **Projects**. Put `orca-restart` in **Relative project path**, activate **Open project**, then **Results**. Compare the full ID sets. Activate **Verify stored runs** and read “Verified stored runs using Go integrity review”. Stop on missing IDs or integrity failure. Only now follow **Experiment** and **Run study** once. Expect eight committed and **8 reused**. Quit this private Firefox instance and stop the server with Ctrl+C; wait for the prompt.

#### Separate read-only mismatch

```bash
timeout -k 10s 2h firefox --new-instance --profile "$lab/browser2" --private-window about:blank &
(cd web && timeout --foreground -k 10s 15m node test/orca/stale-preview.mjs)
```

1. In fresh A, **before authentication**, open the printed static `http://127.0.0.1:PORT/projects` address (`PORT` is base +16). Wait for the **Action failed** alert and a JSON parsing error. The static preview returns HTML instead of roots JSON. This loads the lazy local adapter but is **not** a mismatch. Never open, create or modify a project in this case.
2. Activate the **FeCIM Lattice Tools** brand link. Wait for the **Research workbench** heading. Stay there without reloading. In the terminal press Enter at the [preview helper](../../../web/test/orca/stale-preview.mjs) prompt and wait for “Static preview stopped.” and the shell prompt. If the ten-minute prompt expires, start this case over. Start the unchanged embedded server on that origin:

   ```bash
   timeout --foreground -k 10s 2h "$lab/fecim-orca" serve --root "$lab/empty" --port "$port"
   ```

3. Sign in in B (Ctrl+T). Back in A, activate the **Projects** navigation link, not the address bar. Only now expect the focused **Action failed** alert: “Local/UI fingerprint mismatch; rebuild and reload”. Authentication failure, the initial parse error or a Worker warning does not count. The alert supplies neither a reload button nor both identities.
4. Press Ctrl+R in A. The embedded binary already has matching assets: expect **Projects**, a populated **Granted project root**, enabled **Create project** and no alert. Do not submit. If the normal pair is actually stale, stop, repeat the normal build and native build together, then launch and authenticate afresh. Quit this Firefox instance and stop only this server with Ctrl+C. Repeat the two `sha256sum` commands above; expect unchanged hashes. After the processes exit, remove only this session's disposable directory and clear terminal scrollback.

The preview uses Vite `local-app` in a fresh private directory, overriding only the compiled `__FECIM_UI__` with SHA-256 of `orca-stale:` plus the real UI hash. It is never staged or qualified. This exercises an already-loaded stale document, not a browser cache policy, an interrupted computation, eviction or hosted recovery.

#### Automated observations only — 2027-01-01

Candidate source `57c2af1dd76d00a85524ad598d69e1cbcaefbdc8` (after syncing main). The core fingerprint includes tracked Go tests, so even a test-only base update can change it. SHA-256 identities:

```text
binary          d33c905abc8151571792bc476cc66ab9a8ef79010ef3be0613122d90da06a59d
UI              61edd571b68f8564b8f72903463c865bc745b491d405f9e821097a5acd079967
synthetic UI    c03f775dcdb56b5e28499f820be8c4eaef5fb1f309ca825b09744cd68821389f
core            d050f76a901799b0014c2f74625e5781ca220c5ff87832076842fe217e034278
local manifest  651278136656b6bb44935da28d708a2dcd263bb82f7a1750722eb34e92defc1c
engine manifest 370fa91dce881f19c1a0618c72e433c249a9991546a68a133aedf9ec9447a801
normal assets   4a7e479fe9ca7fae20d46b7cc2339ec2618b52e6d5544a0d960bae1609ff46d6
```

- RED on `974f927934daa6f849fd6c6937cb206c8aa88a7a` with the Node check above (exit 1 each): keeping the process alive failed the required 401; previewing matching assets reached authenticated roots 200 but failed the mismatch assertion. After setup, both cases passed in both engines. Separate checks on that revision passed (exit 0): four targeted native tests above, web typecheck, 18 Node tests, 12 local shared desktop workbench tests and `env CGO_ENABLED=1 xvfb-run -a go test ./... -timeout=10m`.
- GREEN on the synced candidate in a clean checkout (install, local build, native build and opt-in check above each exited 0): Firefox 150.0.2 and Chromium 156.0.8078.149 each observed the same old execution GET return 401 then 404 without another start. Eight unique stored IDs matched after reopen (SHA-256 of sorted IDs, one LF after each: `907d2261e98199e5e221609c2d5b6768f03d7fc3febccbef9c3cd448bcb71068`), integrity verification succeeded and the rerun reused eight. Both saw static HTML, then authenticated roots 200 with the expected UI/core, the mismatch alert and working Projects after reload. No project writes in this case. Binary and normal asset trees (`dist-local`, `.fecim`, embedding stage) unchanged.
- DOM observations in both engines: Reconnect retained focus at 401 but not at 404. Despite the unknown State and recovery status, **the old success remained in Experiment and in the global live region**. Do not infer a new success or that anything was spoken. Record actual speech, focus and missing or contradictory feedback separately against the original criteria; this is not accessibility sign-off.

## 11. Sort, filter and page the primary run table

**Start state:** Multi-page fixture open in Results, at page 1 with the manifest-defined sort.

**Goal:** Read all runs through ordinary table navigation without virtualization.

**Steps:** Read headers/cells using Orca. Sort by a metric, move forward and back a page, apply a feasibility filter and inspect an empty filter result. Repeat after a background refresh and with equal-valued rows.

**Required announcements:** On page change, focus the table caption: “Runs, page N of M, sorted by [metric] [direction]”, with actual filtered scope. Sort/filter refreshes supply the updated caption; an empty result says no runs rather than a fake “page 1 of 0”. Background refresh does not steal focus. Missing metrics, evidence, feasibility and Pareto status are readable as text.

**Failure criteria:** Rows disappear because they were scrolled out of a virtual viewport; headers/context are lost; page change leaves focus on a removed row/body; equal values reorder unpredictably; a stale request announces the wrong page; a dataset revision change silently mixes pages.

## 12. Compare two to four runs across pages

**Start state:** Multi-page fixture with eligible, failed/missing-metric and incompatible-unit cases; no selection.

**Goal:** Compare stored scientific evidence without reading a graphic or relying on color.

**Steps:** Select one run and inspect the minimum-selection explanation. Select another on a different page, filter one selected run out of view, then open comparison. Expand to four distinct runs and attempt a fifth. Remove a selection through its summary control.

**Required announcements:** Selected count and 2–4 limit; hidden selections remain named/removable. Comparison heading after navigation. Native table reading identifies metrics as row headers and unambiguous runs as column headers, with units, speakable values and evidence. Failed/missing values have reasons; incompatible units are explicitly incomparable or use a Go-declared conversion.

**Failure criteria:** Selection follows row index rather than run ID, disappears on paging/filtering, silently replaces one of four selections, uses runs as rows contrary to the contract, omits evidence/units or reruns physics to compare. A single or fifth selection must produce an explanation without unexpected focus movement.

## 13. Inspect plot scope without point-by-point tabbing

**Start state:** Filtered multi-page results with plot and selected runs, plus a known missing/unplottable record.

**Goal:** Obtain every relevant finding without inspecting or navigating graphical points.

**Steps:** Read the Go-generated plot summary, scope and units. Tab through the plot area forward/backward. Select a run from the table, then inspect the plot's mirrored-selection text. Change page and filter and reread scope.

**Required announcements:** Axes/units, named result snapshot/filter scope, full filtered set versus explicitly labelled current-page-only data, omitted/unplottable count/reason and selected-run context. Summary explains relevant extrema/Pareto/feasibility findings for this workbench plot; do not invent curve crossings for a plot where none are defined. It directs users to exact table values. Any bounded representation is labelled rather than presented as all points.

**Failure criteria:** More than one sequential Tab stop inside a plot, per-point controls, a second pointer-only selection state, summary supplied by browser math, page-only plot implying whole-study scope, or findings/values available only visually. Zero stops is acceptable for a static figure with accessible text.

## 14. Verify provenance, export and close safely

**Start state:** Project with integrity-checkable stored results, at least one eligible export run and generated reports.

**Goal:** Inspect evidence and download artifacts without rerunning models or deleting project data.

**Steps:** Open details, invoke explicit verification, regenerate reports, download each supported report format, and export/download an eligible selected run. Attempt an ineligible export. Close the project after activity settles, then reopen it. Also attempt close during an active operation.

**Required announcements:** Detail heading, full run ID, model/assumptions/input hashes, evidence labels and integrity outcome; clear report/export success or failure; ineligible export reason. Close is labelled as closing access, not deleting data. Busy close explains that an operation is active; reopening reveals preserved files/results.

**Failure criteria:** Reading generates artifacts or reruns models; export loses source-run identity; arbitrary paths can be requested; downloads lack readable names/status; a busy close silently abandons computation; close deletes or implies deleting project data. Browser download handling must be keyboard-accessible.

## 15. Hosted home, persistent disclaimer and server-only instructions

**Start state:** Hosted static build served from its public/static origin; no local engine running. Browser network capture is available to a test observer/automation, not a navigation aid for the screen-reader tester.

**Goal:** Use one React home/docs/workbench UI and understand exactly which capabilities require the local build without any localhost discovery.

**Steps:** Read home, docs/glossary/citations/honesty audit and navigate into the workbench. Read the persistent disclaimer. Activate each server-only action: on-disk projects/edits, large sweeps, run reuse, stored-run verification, EDA and file output. Follow keyboard-accessible local-run instructions; returning to the hosted view must not start engine detection. Repeat shared view-navigation controls in the local build to verify the same route/component vocabulary.

**Required announcements:** Home/view headings; readable persistent explanation that calculations run in the browser with Go, scientific data is not uploaded, which actions require `fecim serve`, and that the hosted build does not contact localhost. Server-only actions lead to a named instruction heading/panel with the local command, not a loading spinner/auth error or “connected” claim. External citation navigation must be explicit.

**Failure criteria:** A separate Astro-style landing UI must be used; notice disappears or exists only visually; server-required controls are silently disabled without explanation; any hosted localhost/loopback/private-address probe, pairing prompt, scientific-data upload, remote compute or application file write/download occurs. Automated network/file-boundary checks must accompany speech evidence; this manual task alone cannot prove the absence of requests.

## 16. Hosted Go/WASM calculation, caps, responsiveness and cancellation

**Start state:** Hosted build, no local server, synthetic supported-model fixtures and measured supported cap manifest prepared. Worker ready/error states are controllable through test-only fixtures. No project files are persisted.

**Goal:** Operate hosted hysteresis/ISPP, small crossbar/peripheral/comparison views and capped sweeps using Go/WASM while retaining accessible control and honest ephemeral state.

**Steps:** Run each enabled model fixture and a small sweep; navigate/read controls while computation is active. Inspect Go-owned summaries, values, evidence and comparison tables, with plot constraints from task 13. Request cancellation during controlled bounded work and exercise hard worker-restart recovery. Submit a request over a declared cap. Reload while a hosted result exists, then simulate worker/WASM asset load failure.

**Required announcements:** Model/method, units/evidence and browser execution state; throttled count progress without focus theft; actual terminal or cancelled outcome after the worker acknowledges/settles, or an explicit hard-reset/ephemeral-result-loss state. Over-limit input explains the relevant limit and local-run instructions without silently changing inputs. Reload/discard is honestly described as loss of in-memory work, not server-job resumption. Worker load failure leaves docs/read-only views navigable and gives a retry path.

**Failure criteria:** Main UI/Orca control freezes behind a synchronous compute call; per-point speech flood; TypeScript calculates a scientific result/default; cancellation claims persisted server semantics; caps are enforced only in JS or by silent downsampling; a reload invents saved/reused runs; unavailable WASM causes automatic localhost fallback. Cap/performance qualification and exact native/WASM results parity need separate automated evidence; no number is certified by speech alone.

### 2027-01-01 — Task 16 hosted Research cancellation only (TEST ONLY)

Use the [standalone check](../../../web/test/orca/hosted-cancel.mjs) for a controlled stop **before the second evaluation**. The first point runs normally. A [temporary Go overlay](../../../web/test/orca/fixture.mjs) publishes progress, releases the bridge lock and waits for cancellation at the second yield of each run. The UI, polling, Worker and Go evaluation/settlement are real. Only the private copy's Research WASM, its build identity and its manifest digest differ. Never deploy this copy or use it to qualify the normal build.

**Terminal setup.** From the isolated checkout root on Linux use Go 1.26.12, Node 24.19.0, npm 11.17.0 and the [preinstalled Playwright browsers](../../../web/README.md). Reserve `AUTOWORK_PORT_BASE` through `+16` for this lane; set the assigned base first (standalone example: `export AUTOWORK_PORT_BASE=20200`). Run serially, without a local engine:

```sh
(
  set -e
  : "${AUTOWORK_PORT_BASE:?Set the assigned loopback base port}"
  export AUTOWORK_PORT_BASE
  TMPDIR=$(mktemp -d /tmp/orca.XXXXXX)
  export TMPDIR
  trap 'rm -rf -- "$TMPDIR"' EXIT
  cd web
  timeout 150 npm ci
  timeout 180 npm run build:hosted
  unset PLAYWRIGHT_CHROMIUM_EXECUTABLE
  timeout 180 node test/orca/hosted-cancel.mjs
  timeout 600 node test/orca/hosted-cancel.mjs --serve
)
```

Use the locked Playwright Chromium **headless shell** for the automated check. The block clears any Chromium override in its subshell: full Chrome can report a `/favicon.ico` 404 and fail the console check. The first invocation checks both browsers and stops both previews. `--serve` prepares a new copy and starts only its strict-port Vite preview. Record the candidate and both identities from the terminal. Wait for `TEST ONLY — Orca task 16` and open **that** `http://127.0.0.1:PORT/projects` in a fresh private Firefox window with Orca. The printed Research build must start with `orca-task16-test-` and the served SHA-256 must match its test digest, not the normal one. The page looks the same; there is no in-app test badge. Do not use an existing tab, another server, developer tools or personal data.

1. Use Tab/Shift+Tab and Enter. Activate **Open small example**. Wait for **Current project**, then Shift+Tab to **Experiment** in Study steps and activate it. Read the refresh warning. Activate **Run study** once.
2. Use Orca browse commands to read the Experiment list: State `running`, Planned 8, Completed 1, Reused 0, Failed 0, Cancelled 0, Results state `unavailable`. Read it again after a few seconds. **Cancel experiment** stays enabled. Navigate to **Documentation**, read from the document, press Alt+Left (Back), and confirm the same counts and control. Record progress announcements separately from what you had to read yourself.
3. Tab to **Cancel experiment** and press Enter. “Cancellation requested; waiting for Go to settle” is not a result and may be brief. Wait for **Execution cancelled** and State `cancelled`: 1 of 8 committed, 0 reused, 0 failed, 7 cancelled/not evaluated, Results `partial`. Follow **View study results**; read the table headers and the single retained run ID.
4. Follow **Projects** → **Close project**. After “Study closed”, open the example again. **Experiment** must say “No execution started”, with no progress list and Cancel disabled. Record any stale text below it. Repeat the run and cancellation, checking the new State and counts rather than the message alone. With the row present in Results, press Ctrl+R. Expect “No study is open.” and no table, not resumption or saved work.

**Stop/recover.** The checkpoint has a five-minute safety timer per run. Expiry returns an error (**Execution failed**, not cancellation); the UI does not name the timeout. Finished, failed, unknown, stuck or acknowledgement alone never pass. Record the failure, close the private window, stop the preview with Ctrl+C and rerun the block with a fresh window. The terminal command also stops after ten minutes. For a busy port use the assigned free lane; for stale assets rebuild from the matching clean checkout. For bridge drift or an ambiguous anchor stop and recheck the fixture against source, never bypass the guard.

**Automated setup evidence only (2027-01-01).** Candidate `4b54b99047a9b9c5295c8d969360d4f6807ff5ab`, Research `fecim-module/1`, `research-memory/1`, `go1.26.12`. SHA-256 values for this run (record fresh values for a new candidate):

| Item | Value |
| --- | --- |
| UI | `61edd571b68f8564b8f72903463c865bc745b491d405f9e821097a5acd079967` |
| API | `42652ddb722d9df7cb8444930e9f53607fb51722cd2d28e503f88208850ec711` |
| Normal build | `d050f76a901799b0014c2f74625e5781ca220c5ff87832076842fe217e034278` |
| Normal manifest | `370fa91dce881f19c1a0618c72e433c249a9991546a68a133aedf9ec9447a801` |
| Normal Research WASM | `4b0765a869c58928987076edb2c7cf979f7d58cb27ded4901b4ba77b210bc0a1` |
| Overlay source | `e78802996b153df6177cd524a87bad91bbd0978a1bd566eac84041df0f672d2b` |
| Test build | `orca-task16-test-8c9eaa7d0014372177efa9c2405efd4ec3ea521771ba2cd7ff44dfcb153eb6d5` |
| Test manifest | `96794b3360a479d14cb06998abec824245219e3793845a6822645597fdfd06ad` |
| Served test Research WASM | `9902db017d9b8cbec92662e73be6eba23e017b32e28540670903796c1e5d19da` |

Before the overlay, the standalone assertion saw `finished`, 8/8, `complete` instead of `running`, 1/8. With the overlay, Firefox 150.0.2 and Chromium 148.0.7778.96 held 1/8 across repeated reads and Documentation/Back, settled at 1 committed and 7 cancelled, showed one row, reopened with no active job and lost the result on reload. Leaving the checkpoint alone for five minutes in Firefox produced “Execution failed” with one committed and zero cancelled. Both normal controls completed with eight rows. Original asset hashes were unchanged. These are browser checks, not manual results.

### 2027-01-01 — Task 16 setup: hosted Research startup and dimension limit

This [standalone check](../../../web/test/orca/hosted-recovery.mjs) supplies a
startup fault, **not** an in-flight pause. Use a fresh isolated Linux checkout,
Go 1.26.12, Node 24.19.0, npm 11.17.0 and the installed Firefox and Chromium
from the [web setup](../../../web/README.md) and [Playwright config](../../../web/playwright.config.mjs).
Reserve `AUTOWORK_PORT_BASE` through `+16`; use the assigned base in both
terminals (standalone example: 20200). Do not start the native application.

From the repository root in Bash, run this once per session. The first Node
command checks both engines automatically and stops them. The second starts a
**new** broken copy for keyboard use. Leave that terminal open.

```bash
(
  set -eu
  umask 077
  export AUTOWORK_PORT_BASE=${AUTOWORK_PORT_BASE:-20200}
  tmp=$(mktemp -d /tmp/orca16.XXXXXX)
  trap 'rm -rf -- "$tmp"' EXIT
  export TMPDIR=$tmp
  timeout 10 sha256sum examples/research-design-workbench/*.yaml workbench/moduleapi/research/example/*.yaml
  cd web
  timeout 240 npm ci
  timeout 240 npm run build:hosted
  timeout 10 sha256sum dist/index.html dist/engine/manifest.json dist/engine/research.wasm
  timeout 180 node test/orca/hosted-recovery.mjs
  timeout --foreground 1860 node test/orca/hosted-recovery.mjs --manual
  timeout 10 sha256sum dist/index.html dist/engine/manifest.json dist/engine/research.wasm
)
```

The helper checks `modules.research.wasm` and `assets["research.wasm"]` in
`dist/engine/manifest.json`. Vite preview serves only the private copy on
`127.0.0.1` at the strict base port. The helper compares every file hash:
only `engine/research.wasm` is absent; even the manifest is unchanged. It
prints the served digest before and after restoration. To check independently,
run this in a second Bash terminal **both times**. Expect the `dist/index.html`
hash first (Vite SPA fallback), the manifest's Research digest second. Stop
on any mismatch; do not rebuild or edit files during the session.

```bash
set -o pipefail
timeout 15 curl --noproxy '*' -fsS --max-time 10 "http://127.0.0.1:${AUTOWORK_PORT_BASE:-20200}/engine/research.wasm" | sha256sum
```

1. In a fresh Firefox profile use Ctrl+L, enter the printed `/projects` URL
   and press Enter. Use Tab/Shift+Tab and Enter for controls and links, and
   Orca browse commands for headings, messages and tables. Activate **Open
   small example**. Check **Action failed** and the hash error below. There
   must be no **Current project**, configuration link or successful execution.
2. Shift+Tab back to **Documentation** in primary navigation and activate it.
   Read the **Document reader** overview. Shift+Tab back to **Projects** and
   activate it. Keep the same tab, without reloading.
   Alt+Tab to the first terminal, type `restore` and press Enter. This writes
   only the verified bytes held from this build. Check the new hash, then
   return to the tab. **Open small example** must still give the same fault.
3. Tab to **Reset research Worker**, press Enter, then Shift+Tab back to
   **Open small example** and press Enter. Follow
   **Continue to Configuration**, activate **Validate configuration** and
   check “Configuration valid: 8 points”. Follow **Projects**, then **Close
   project**. Check “Study closed; open an example or project to continue”
   and that **Reset research Worker** is available again.
4. Tab to **Reset research Worker** without activating it, then Shift+Tab to
   **Import study byte bundle** and press Enter. In the native chooser go to
   `examples/research-design-workbench` in the checkout (Ctrl+L, absolute
   directory path, Enter). Select `design.yaml`, `project.yaml`, `sweep.yaml`
   together (Ctrl+A in the file list if only those three are present), then
   Enter. Check the dimension alert below, **not** a shortened study or run.
   With no project open, Tab from the alert to **Import study byte bundle**
   and repeat with the three files in
   `workbench/moduleapi/research/example`. These are study inputs, not results.
5. Validate the imported configuration as in step 3. From **Validate
   configuration**, Shift+Tab to **Continue to Experiment** and press Enter.
   Check “No execution started”. Activate **Run study**. Wait for “Execution
   succeeded: 8 of 8 points committed; 0 reused, 0 failed, 0 cancelled.”
   Shift+Tab until **View study results** has focus and press Enter. Both
   links precede their buttons. Count eight data rows, then press Ctrl+R.
   Check “No study is open.” and no rows. Close the tab. Type `quit`
   and Enter at the first terminal to stop preview and remove its copy
   (30-minute session limit). Compare the original hashes with the preflight
   values.

## 17. Hosted read-only result import and one-app parity

**Start state:** Both deployment profiles from the same candidate; user-selected synthetic results bundle, malformed/oversized alternatives and known expected read-only data. No local server for the hosted part.

**Goal:** Read a selected bundle without uploading, writing or falsely attesting stored-run integrity; retain equivalent accessible views in both builds.

**Steps:** Use the native file-input control to select the valid bundle. Read its imported/unverified status, summary, units, evidence, pagination, 2–4-run comparison and supplementary plot using shared tasks 2/4/11/12/13. Select invalid/over-limit inputs and recover. Open the equivalent read-only fixture in the local build and compare required labels/focus/accessible table structure. Exercise server-only verification and export in hosted mode to obtain instructions, not an attempted request/write.

**Required announcements:** File-selection label/status; imported results are unverified; content/metric availability and precise error reasons; no “stored runs verified” or experimental-validation claim from merely opening a bundle. Shared presentation/focus/header/selection speech remains equivalent across profiles. File contents remain readable without a server.

**Failure criteria:** Automatic upload, persistent scientific storage/download/write, directory traversal request, localhost contact, silent model execution while importing, inaccessible native picker, spoofed integrity status, unbounded archive/input processing, or divergent component semantics between builds. A successful import is not a waiver for the server-side integrity gate.

## Results record

Record each script as `pass`, `fail`, or `not run`, with actual speech/focus and evidence. No result is entered by this design-authoring pass. Future implementation must additionally pass local API/security, hosted no-localhost/no-upload/no-write checks, generated API/Worker contract and dual-build asset freshness, YAML preservation/concurrency, exact native-versus-browser-WASM example results.json parity, numerical determinism, race and required existing build/CLI safety gates. Fyne is deprecated and retired module-by-module after React replacement qualification; its completed history is not React/Orca acceptance. These manual tasks are not replacements for those checks.

TDD: N/A — documentation-only acceptance specification. No production code, test fixtures, automated tests, dependencies, services, commits or releases are changed or performed here.

## Known mismatches with the current app (checked 2026-12-03)

A read-only source review compared each task with the current app. The tasks above are unchanged. Before a test session, read the list for that task. A step that the app cannot support is NOT RUN, not FAIL, unless the task's required content is missing. Line numbers are from the review date.

- Task 1: matches. The harness has no comparison study and no project name with spaces, so prepare these by hand.
- Task 2: no supported way to delay a response, so the late-response step is NOT RUN.
- Task 3: Create has only a "Project name" field, so there is no configured starter sweep. Fields show label, value and unit, with no help, citations or input hashes. The error heading is "Action failed", not "Save failed". The server returns one issue per failed save, so an error count of 2 is not possible. The point count comes from "Validate configuration".
- Task 4: no presentation fixture. Run details are raw JSON in a pre element. No field help.
- Task 5: no YAML fixture. There is no "unchanged" outcome; every save says "Saved" and the document name. Saves are per document. **2027-01-01 update:** the Configuration setup now supplies the YAML and byte checks. Both no-ops and the edit show “Saved project.yaml”; repeated identical status text is not a distinct unchanged announcement or byte proof.
- Task 6: no conflict helper. The conflict view is the alert "Configuration conflict", with "Reload and discard my edits" and "Reapply reviewed edits". **2027-01-01 update:** the Configuration setup now supplies serialized external edits. A stale empty save has no field list. For an omitted name the API marks the field unavailable, but the alert renders “on disk Literal editor text; no unit conversion or automatic merge” instead of identifying unavailability. Record this gap; do not credit the API text as speech. Human acceptance remains NOT RUN.
- Task 7: running progress speaks only the state word, with no counts. The start message is "Experiment started" with no total or worker count. The UI polls; it does not use SSE. After a reload, use "Discover active executions".
- Task 8: the final text starts "Execution cancelled", not "Experiment cancelled". The content is equivalent.
- Task 9: success text starts "Execution succeeded" and has the counts. Systemic and report failures give no reason (`workbench/moduleapi/terminal.go`). After a reload, the UI asks only for active jobs, so a finished job's status cannot be read.
- Task 10: no restart or build-mismatch fixture. Signing in again loads /hysteresis, which discards the old execution. The mismatch text is in the generic "Action failed" alert with no reload control. Fingerprints are shown only in Hysteresis.
- Task 11: the "Page size" select allows 2, so pages work. The fixture has no equal values and one evidence label. There is no "infeasible" filter. An empty result says "page 1 of 1" and 0 results. Results do not refresh in the background.
- Task 12: the selected count is not spoken. One selection gives a focused error, "Select two to four distinct stored run IDs". No incompatible-unit fixture.
- Task 13: the plot text gives axis labels and scope only, with no units, extremes, omissions or findings. Selection is shown only by point colour and size in the SVG.
- Task 14: export needs exactly one selected run. The ineligible-export reason is generic. Close says "Study closed; open an example or project to continue". Busy close says "A project operation is active".
- Task 15: the command is `fecim-lattice-tools serve --root DIRECTORY`. The hosted notice is only in the research views. Server-only actions lead to the generic "Action failed" alert, not a named instruction panel.
- Task 16: no cap manifest; limits are fixed in code. Over-cap errors give no limit value and no local-run instructions. Hosted progress gives no counts. No Worker ready or error fixtures.
- Task 17: there is no results-bundle import. Hosted import takes study YAML and runs nothing. The local build has no import, so the two builds cannot be compared on this task.

### 2027-01-01 — Task 2 local setup correction

The December task 2 delay limitation above is superseded **only for the tagged
local fixture**. Follow the [keyboard sequence and binding instructions](../../../workbench/server/testdata/orca/README.md#task-2-late-local-comparison).
Run `success`, enter `release success`, then select exactly one stored run in
Results. Enter `hold-next-comparison`, activate **Compare metrics**, and confirm
`comparison: held` with `status`. Navigate to **Configuration** before entering
`release-comparison`. Check that focus stays on the new heading, with no stale
Results or rejection announcement or duplicate heading. Check Back and Forward,
return to Results, confirm the single selection and repeat with a fresh arm.

The listener contract checks delivery of the real 400; the separate Playwright
focus/alert check delays a response privately, not for a human tester. Task 2
criteria are unchanged. Hosted delay is not supplied. Actual Orca speech and
focus remain **NOT RUN**.

### 2027-01-01 — Task 16 hosted cancellation setup correction

The [test-only Research checkpoint](#2027-01-01--task-16-hosted-research-cancellation-only-test-only) supplies only the in-flight cancellation and ephemeral-state exercise. The Experiment list exposes counts, but the running live message can remain “Experiment started” rather than announcing count progress. Both browsers also displayed the previous “Execution cancelled” below “No execution started” after close and reopen. That stale text is not a new outcome. Report missing required content as a failure; reading the list does not substitute for an announcement. Record unsupported steps as NOT RUN. This does not supply hard-restart, startup-failure or cap fixtures, or establish performance, numerical parity or unmodified-build acceptance. All original criteria stand. Actual Orca speech and focus remain **NOT RUN**.

### 2027-01-01 — Task 16 hosted Research setup observations, not acceptance

The December “No Worker ready or error fixtures” note is superseded **only**
for [Research startup](#2027-01-01--task-16-setup-hosted-research-startup-and-dimension-limit).
Ubuntu 24.04.5, Playwright 1.60.0, Firefox 150.0.2 and Chromium 156.0.8078.149,
hosted candidate `4b54b99047a9b9c5295c8d969360d4f6807ff5ab`:

- Both engines: **Action failed** — “Browser Worker interrupted; execution
  outcome unknown. Discard the interrupted study to retry. Error: asset hash
  mismatch”. The missing URL returned HTTP 200 `text/html` (index), not a
  WASM 404. No project opened. Documentation remained readable. Restoring
  HTTP 200 `application/wasm` alone did not retry: same alert, no new Worker
  or Research fetch. The message says discard, but there is no study to
  discard. **Reset research Worker** then **Open small example** started a
  fresh Worker in the same tab and validated eight points.
- **Declared**, not measured maxima: 8 MiB total input, 1 MiB per YAML,
  256 points and 32 × 32 arrays before expansion. See the [Go byte loader](../../../workbench/project/bytes.go)
  and [Research bridge](../../../workbench/moduleapi/research/bridge.go),
  not a measured capacity manifest.
- **Exercised** after close: 32/64-row sweep → **Action failed** —
  “sweep.yaml: sweep exceeds admitted dimension”. No truncation, open project
  or run. The alert itself has neither the limit nor local-run instructions;
  separate Projects text describes the limits and local application. The
  16/32-row import validated eight points without starting. Explicit run:
  eight committed, none reused, failed or cancelled; eight result rows.
  Reload on Results: “No study is open.” No uploads, downloads, native
  probes or fallback observed; only same-origin static GETs (Chromium also
  reported a missing favicon). Cookies, local/session storage, IndexedDB and
  Cache Storage were empty at Results and after reload.

Setup fingerprints (SHA-256; tree hashes cover JSON maps of relative file
names to file hashes in sorted depth-first order, as printed by the helper).
The restored copy and original `dist` both matched the complete candidate.

```text
candidate  05d2092a57b1f84d48ff9de8e7074230abe9dfc0aec89ede5ff1c36d997fb4cb
missing    ef823c7da42d455dcc32e8ab350f0332c4b11e8d2fbd935bc742076d709e2b58
manifest   370fa91dce881f19c1a0618c72e433c249a9991546a68a133aedf9ec9447a801
UI         61edd571b68f8564b8f72903463c865bc745b491d405f9e821097a5acd079967
Go build   d050f76a901799b0014c2f74625e5781ca220c5ff87832076842fe217e034278
index.html 0f0f4af715d7a74308c805fe37c4bf894fd79c5f62e179f7b2fa9875d32fb869
research   4b0765a869c58928987076edb2c7cf979f7d58cb27ded4901b4ba77b210bc0a1
project.yaml (both) 0a5a0279ca093252c7391e153ebd3edd1527008c6f3cdc073e096790c97cbe92
design.yaml  (both) ccc1a38c863304a4d5e18639be7b29f2895757fdf00f5a9caa11ab90fbf95835
sweep.yaml (16/32)  053151898771542025d0d93c4d64ddebfa24a86aea9fc5896860f3e35cbe30a8
sweep.yaml (32/64)  9402c96815714e4751bb84d134b9286be54e4f9e8cead3c49ac58ccd1d072490
```

Raw `.wasm` bytes: Research 5,413,426; Docs 5,930,214; Hysteresis 5,717,037;
Crossbar 4,813,976; Circuits 4,899,408; Comparison 4,603,392. Sizes are not
performance evidence. **NOT RUN** here: actual Orca speech and focus,
controlled in-flight work, responsiveness/progress and cancellation, maximum
capacity or parity qualification, other module calculations and task 17
(results-bundle import). The original criteria and human gate still apply.

**2027-01-01 rebuild after integrating `ee1756cd`:** On candidate
`d1ef158942df9f01c891f4d0c29cb231898aeda1`, Firefox 150.0.2 and Chromium
headless shell 148.0.7778.96 repeated the startup and admission checks above
(31 static reads each). The same HTML fallback, two alerts, explicit reset,
eight rows and empty reload were observed. UI, index, YAML hashes and module
sizes were unchanged. The Go build changed; use the fresh manifest, not the
historical Research digest. The restored tree again matched the original.

```text
candidate  f6bbfae8ca70b84420373425897df27bb3f2f228efd8d239607388e2b0291581
missing    af9242100c86d0cfc831f2182474f1408f7277a18ad9e8458180dad6a3131da8
manifest   10e0e21da01d8bea098d87ce85526356d63e9bc97a1b92764dc484059b4f5606
Go build   620b8307653cf1763c40bbc4487ba227f0ce0f310d76c3564d88fcec8b403191
research   34f851aa5e648de3924a5c2c4772606ca05f20430bd28584fae895aa213c69f0
```

## 2027-01-01 — local setup for tasks 4 and 11–13 (NOT RUN)

These setup notes update fixture availability only. Keep the original required
content and failure criteria above. Use the [tagged local fixture launch](../../../workbench/server/testdata/orca/README.md#interactive-launch),
[fixed run key and keyboard checks](../../../workbench/server/testdata/orca/README.md#fixed-run-key)
and [expected.json](../../../workbench/server/testdata/orca/expected.json)
(`scenarios.results-review`, revision `results-review-v1`, and
`run_ids.results-review`). Numbers below are sweep indices into that exact ID
list, **not** positions on a page. This is invented data, not scientific evidence.

In Projects, enter `results-review` under **Relative project path** in the granted
root. **Open project** → **Experiment** → **Workers** `1` → **Run study**.
In the terminal check `status` for held index 0, then `release results-review`.
Wait for succeeded/complete: 8 committed, 7 successful, 1 failed (7, no metrics),
6 feasible (0–5), 1 infeasible (6), 1 Pareto (0). Run `status` to save identity
evidence. Use **Reconnect authoritative state** if polling stops; for a fresh
generation `reset`, `renew`, sign in and repeat. Never record the launch link.

- **11:** **View study results** → **Page size** 2, **Sort runs** `energy_pj`,
  **Descending** off, **Filter runs** `all` → **Apply query**. With **Next runs**
  and **Previous runs**, expect `[1,0] [2,3] [4,5] [6,7]`. Both zeros keep ID
  order (`27278163…` before `af46f19b…`) even descending: `[6,5] [4,3] [2,1]
  [0,7]`. Restore ascending; `feasible` gives the first three pages, `failed`
  only 7. For empty, separately run `success` with `release success` and apply
  `failed`: page 1 of 1, 0 results. No infeasible filter or background refresh.
- **4:** Under `all`, read 0's `15 µC/cm²`, `1e-12 A`, `0 pJ` and `2000 Ω`
  (`simulation-default`). Open **Assumptions** for `latency_delta_ns`: synthetic
  latency minus 20 ns gives `-10 ns` (`derived`). Go Display `2000 Ω` has
  Speakable `2000 ohms`, not the required plus-3 formulation. On 2, `2e+20 Ω`
  gives `2 times 10 to the plus 20 ohms`. Go does not round or force exponents.
  `marker` retains `9 widgets` but says `Not available: Unsupported metric unit
  "widgets"`. Record actual speech, including any duplicated reasons. Run details
  remain raw JSON; no field help, conflict or rounded-value case is provided here.
- **12:** Select 0, **Compare metrics** → `Select two to four distinct stored run IDs`.
  **Dismiss error**, add 2 on page 2 and apply `pareto` to hide it. Compare: both
  IDs remain; `probe` (2 V versus 3 mV) says `Metric units do not match`. Restore
  `all`, add 4 and 7 from pages 3 and 4. Compare `current` on 2 (`Metric was not
  produced`) versus 7 (`Run did not succeed`). Try 6 as a fifth; expect refusal
  without replacement. Use **Remove** plus the ID in **Selected runs**. The UI
  lists IDs but does not give a selected count; test focus and speech separately.
- **13:** Check the plot caption on different pages: `all` 7/8 plotted, 1 omitted;
  `feasible` 6/6, none omitted; `failed` 0/1, 1 omitted. The omission is 7
  (`22de9d01…`), `Energy or latency is unavailable for this run`. That ID/reason
  is in analysis JSON, not the caption. The UI shows Energy / Latency and
  `all-filtered-runs`, not units (pJ/ns), extrema, Pareto/feasibility findings or
  mirrored selection text. SVG colour and size cannot substitute for speech.

Go Display/Speakable and API facts are not what a tester necessarily hears.
Missing UI content is not waived. Human Firefox/Linux/Orca checks and hosted
cases remain **NOT RUN**; record real observations separately per profile.

## 2027-01-02 — hosted setup for tasks 4 and 11–13 (TEST ONLY)

Use this **invented** study to check the same cases as the local `results-review`
fixture, not to qualify either build. It is not scientific evidence, a results
importer, task 17 or the cancellation fixture. The [standalone check](../../../web/test/orca/hosted-results-review.mjs)
uses [the local reference](../../../workbench/server/testdata/orca/expected.json)
(`scenarios.results-review`, `results-review-v1`) by sweep index **only for
assertions**. A [temporary overlay](../../../web/test/orca/results-fixture.mjs)
changes the example in memory before validation, refuses study imports and uses
[a synthetic Go evaluator](../../../web/test/orca/results-evaluator.go.tmpl).
Expansion, analysis, serialization, Worker and UI are real. Only the private
copy's Research WASM and its manifest build and asset digest change. Never
publish this copy or use personal files.

### Terminal and reset

From a clean isolated Linux checkout with Go 1.26.12, Node 24.19.0, npm 11.17.0,
CGO/desktop prerequisites and [preinstalled Playwright engines](../../../web/README.md),
reserve the assigned `AUTOWORK_PORT_BASE` through `+16` (standalone example:
`export AUTOWORK_PORT_BASE=20200`). No other preview or local engine. In Bash:

```bash
(
  set -eu
  umask 077
  : "${AUTOWORK_PORT_BASE:?Set your assigned base}"
  export AUTOWORK_PORT_BASE
  TMPDIR=$(mktemp -d /tmp/orca.XXXXXX)
  export TMPDIR GOTMPDIR="$TMPDIR"
  trap 'rm -rf -- "$TMPDIR"' EXIT
  unset GOFLAGS PLAYWRIGHT_CHROMIUM_EXECUTABLE
  git rev-parse HEAD
  sha256sum workbench/server/testdata/orca/expected.json web/test/orca/{fixture.mjs,hosted-results-review.mjs,results-fixture.mjs,results-evaluator.go.tmpl}
  cd web
  timeout 180 npm ci
  timeout 720 npm run build:hosted
  timeout 420 node test/orca/hosted-results-review.mjs
  timeout --foreground 2100 node test/orca/hosted-results-review.mjs --serve
  # After Ctrl+C and closing the test window: ordinary control for the empty filter
  timeout --foreground 600 npm run preview -- --host 127.0.0.1 --port "$AUTOWORK_PORT_BASE" --strictPort
)
```

The first check tests Firefox and Playwright Chromium headless shell serially
on both copies, then stops. `--serve` prints the hashes again and starts only
the marked loopback preview. Wait for `TEST ONLY — synthetic Results`, then in
a fresh private Firefox window with Orca press Ctrl+L, enter the printed
`http://127.0.0.1:PORT/projects`, Enter. Use Tab/Shift+Tab to the named control,
Enter on buttons/links and **Assumptions**, Space on checkboxes, Home then Down
to the named option in a select. Use Orca browse and table commands to check
headers, values, status and focus. Record actual observations separately.

- **Open small example** → require `SYNTHETIC Orca Results. Evidence: SYNTHETIC
  test only; not measurements`. **Continue to Configuration** → **Validate
  configuration** → `Configuration valid: 8 points`. Shift+Tab to **Continue to Experiment**
  → **Run study** once. Wait for `Execution succeeded`, State `finished`,
  Planned/Completed 8/8, Reused 0, Failed 1, Cancelled 0, Results `complete`.
  Shift+Tab to **View study results**. Seven successes, six feasible, one infeasible, one
  Pareto; the failed point has no metrics. Check the rows, not a presumed count
  announcement.
- Importing even the three bundled YAML files instead gives **Action failed**:
  `SYNTHETIC Results: only Open small example is allowed`. **Dismiss error**,
  then use **Open small example**. Ctrl+R in Results gives `No study is open.`;
  use **Go to Projects** and repeat to reset. For `Stale hosted build`, digest
  or identity errors stop and rebuild from matching sources in a fresh directory;
  for source/anchor drift recheck the fixture, never update hashes automatically.
- Save any required evidence privately before leaving. Close the test window,
  Ctrl+C the preview (also ends after 30 minutes). The last command serves
  ordinary `dist` on the same port. In a **new** private window open `/projects`,
  repeat the example run with `HZO Device-Array-Circuit Study` and **no**
  synthetic label. Expect eight completed, none failed. In Results set **Filter
  runs** to `failed` → **Apply query**: page 1 of 1, 0 results. Close this
  window and stop only this preview with Ctrl+C. The subshell removes its own
  temporary directory including private screenshots. Keep raw evidence out of Git.

### Hosted key and keyboard checks

The table below uses **indices, not table positions**. The ID is SHA-256 of
compact UTF-8 schema-1 JSON in [canonical field order](../../../workbench/experiment/identity.go),
with `model_version` `synthetic-orca-hosted-v1`, the bundled HZO design
(levels 16/30, rows **16/32**, ADC bits 4/6 fastest), seed 17 + index,
`evaluator_version` `synthetic-results-review-v1`, `inputs:null`. Do not use
local IDs. At each ID press Enter and wait for **Run details and provenance**
to show that ID; check `manifest.run_id`, `point_index`, seed, both versions,
design and result in the raw JSON. **Close details** to return.

| Index | Hosted run ID | pJ | ns | µm² | Outcome |
| --- | --- | ---: | ---: | ---: | --- |
| 0 | `a3371b8e2cce47147463c986aad7dca833244baf4de628826cb1fb6eea5426f9` | 0 | 10 | 100 | feasible, Pareto |
| 1 | `388c0c417d72fb252023cd451cebf16f1d9e024d1a068eeaa3832f5d3be9e5bc` | 0 | 11 | 200 | feasible |
| 2 | `9a8303f5040e833126bada1a522270babe50a8f3a7aa9be2221109398836d1bd` | 3 | 12 | 300 | feasible |
| 3 | `2a7e0dbb6f3b7fe6d6e55df92ccd1da94f3094e28b540c1b3cf70046d5367209` | 4 | 13 | 400 | feasible |
| 4 | `ba7364e9fa8bdfd9f33219e0196070dfda348b7ce81b483fc56459fbadeda4ee` | 5 | 14 | 500 | feasible |
| 5 | `f1dc5d1b49217830ddb62871de003e3ad099402c0d00ca3aab7d4251d8eb8a0a` | 6 | 15 | 600 | feasible |
| 6 | `2bb15f97b784af2c5367659aa51d26588c1de7c463c3d40c2d93d9c59d556aae` | 7 | 16 | 6000 | infeasible |
| 7 | `281790cb816f8b32f7db61311ce3f156737cb5701b9ae12360b2d98ff3958bd8` | — | — | — | failed: `synthetic-domain` |

**4 — Read values with the metric and run headers.** Open **Assumptions**:
`Invented acceptance values; not physics or measurements`. Model `SYNTHETIC
ORCA FIXTURE v1`; evidence `simulation-default` except `latency_delta_ns`
(`derived`, `latency_delta_ns = latency_ns - 20 ns (fixed synthetic reference)`).
These are Go display and accessible strings, **not recorded speech**:

| Metric and index | Display | Accessible value |
| --- | --- | --- |
| Energy 0, 1 | `0 pJ` | `0 picojoules` |
| Polarization 0 | `15 µC/cm²` | `15 microcoulombs per square centimeter` |
| Current 0 | `1e-12 A` | `1 times 10 to the minus 12 amperes` |
| Resistance 0 / 2 | `2000 Ω` / `2e+20 Ω` | `2000 ohms` / `2 times 10 to the plus 20 ohms` |
| Latency delta 0 / 2 / 4 | `-10 ns` / `-8 ns` / `-6 ns` | `minus 10 nanoseconds` / `minus 8 nanoseconds` / `minus 6 nanoseconds` |
| Probe 0 / 2 | `2 V` / `3 mV` | `2 volts` / `3 millivolts` |
| Current 2 / 7 | `Not available` | `Not available: Metric was not produced` / `Not available: Run did not succeed` |
| Marker 0 (raw 9 widgets; evidence retained) | `Not available` | `Not available: Unsupported metric unit "widgets"` |

Check for repeated reasons. `2000 Ω` is not a plus-3 exponent; plus-20 does
not replace that requirement. No approximation, field help or conflict case here.

**11 — Page and sort.** Use **Browse runs** → **Filter runs** `all`, **Sort
runs** `energy_pj`, **Descending** off, **Page size** `2`, **Apply query**.
Read the caption and use **Next runs** three times, then **Previous runs**.
Check `[1,0] [2,3] [4,5] [6,7]`. Check **Descending** and apply: `[6,5] [4,3]
[2,1] [0,7]`. The two zeros stay in ascending hosted ID order even across pages;
7 stays last. Uncheck **Descending**, apply `feasible` (first three ascending
pages), then `failed` (7 only). Restore `all`. No infeasible filter or
background Results refresh. Use the ordinary control above for the empty case.

**12 — Compare by ID.** Space on **Select run** 0, then **Compare metrics**:
`comparison requires 2 to 4 distinct runs`. **Dismiss error**, **Next runs**,
add 2. Apply `pareto` (only 0 visible); compare again. Both IDs remain in
**Selected runs** and as column headers. `probe` says `Metric units do not match`;
no conversion or zero. Restore `all`, advance to page 3, add 4, compare; next
page add 7 and compare columns 0,2,4,7. Contrast missing and failed current.
Try 6: `A fifth run was refused; the first four remain selected.` Check the
same four IDs. Activate **Remove** plus 7's ID; expect 0,2,4. No selected count
is supplied by the list.

**13 — Plot.** Read **Result plot** on each page, Tab and Shift+Tab across it,
then reread after selecting. `Energy / Latency. all-filtered-runs` spans pages:
`all` 7/8, `feasible` 6/6, `failed` 0/1 (`No filtered runs have comparable finite
energy and latency`). Only 7 is omitted when present. The caption gives counts,
not the omitted ID/reason (energy or latency unavailable), units (pJ/ns), extrema
(all: 0–7 / 10–16), findings or mirrored selection text. Use the table for exact
values; SVG point size/colour is not an announcement.

### Automated setup evidence only — 2027-01-02

Ubuntu 24.04.5, candidate source `6533e4402908d593caf052bb1fcbf5fad77d4cc6`
plus the test inputs below. RED: before setup, `node test/orca/hosted-results-review.mjs`
failed in Firefox on ordinary `HZO Device-Array-Circuit Study` instead of the
synthetic label. GREEN: Firefox 150.0.2 and Chromium 148.0.7778.96 each checked
all eight table and record identities, all 14 reference cells including accessible
names, both sort directions, filters, plot membership, comparisons with 2/3/4
IDs, refusal of 5, removal and rejected study import. Both ordinary controls
ran their own eight-point example and empty filter. Only same-origin static
reads observed, no download, stored state or browser errors; reload cleared
the study. A separate Firefox keyboard smoke used `--serve` through validation,
completion, Results and reload. These are not Orca speech or focus checks.

The unredirected fingerprint control observed transient `go-build*` events
in a disposable inherited `GOTMPDIR`; the fresh build and rejected stale copy
produced none there. Fresh UI/API/core, Research identity and original engine
digests were checked before deriving the test ID. The original inventory stayed
unchanged. Record fresh SHA-256 values for each candidate, not these as a baseline:

| Input or output | SHA-256 or identity |
| --- | --- |
| UI | `61edd571b68f8564b8f72903463c865bc745b491d405f9e821097a5acd079967` |
| API | `42652ddb722d9df7cb8444930e9f53607fb51722cd2d28e503f88208850ec711` |
| Core / normal Research build | `620b8307653cf1763c40bbc4487ba227f0ce0f310d76c3564d88fcec8b403191` |
| Normal manifest | `10e0e21da01d8bea098d87ce85526356d63e9bc97a1b92764dc484059b4f5606` |
| Normal Research WASM | `34f851aa5e648de3924a5c2c4772606ca05f20430bd28584fae895aa213c69f0` |
| Overlay sources | `6dd84731d57e2e9655014bc7466ac2ea6f8ef0e93a105e656e1f15edf8ce3201` |
| Test Research build | `orca-results-test-a75f825a2f29cf7af65d45b8b9da2bf0119c2a4048dc717b9cee8b97cca7231d` |
| Test manifest | `f0cfde1636b4cbe923154833d76312a4092dcf41fcdf5c3e1332bd55a4012f16` |
| Test Research WASM | `523845eb7852156db4144795c4cc5aa0f6b78975a4408ba946ab2bfdad7afb75` |
| `expected.json` | `df8c5790557de278455c657949aafc1d7d0dd2382f2adce8351c4fc876e998d5` |
| `fixture.mjs` | `85b0761673ce435c729f90ee9e3dee953b15d99977fe4837ee468ee57ce4b632` |
| `hosted-results-review.mjs` | `481d25c14123ef8767bac098ac1ecdf0b58224e9eabe9cebf03de4bdd8159006` |
| `results-fixture.mjs` | `972005fc2db1ca36c3fa132465a9f6002b36f84b8b5b53d87dd77e64a86b47cb` |
| `results-evaluator.go.tmpl` | `956eeb09b3f94516cd4614ef13cdbb078118fc63d9509b514a635f458ccd4a06` |

The original tasks, failure criteria and known mismatches still apply. Record
missing required content, not a waiver. Actual hosted and local Orca acceptance,
unsupported steps and task 17 remain **NOT RUN**.
