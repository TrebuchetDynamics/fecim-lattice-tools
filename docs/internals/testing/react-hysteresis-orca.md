# React Hysteresis manual Orca test (HYS-1)

Status: NOT RUN. This file is the tracked manual script and the result record for [issue 29](https://github.com/TrebuchetDynamics/fecim-lattice-tools/issues/29). Only a real tester can record a pass. Automated checks support this test but do not replace it.

Source: HYS-1 from the hosted HZO first-slice plan, commit `2fa495f8`. That plan is now private planning and is not tracked. This copy changes the original in three ways:

- The check that the hosted build makes no localhost request is automated. It is not a manual step.
- Step 4 has exact inputs and an expected result.
- Step 15 has a documented way to make the Worker fail.

## Rules

- Use Linux, Firefox and Orca, with the keyboard only.
- Get no sighted help, and do not use the browser developer tools.
- Test the local build and the hosted build from the same source commit.
- These are failures:
  - a value, unit or context that you cannot read
  - a missing table header
  - a control that does not work from the keyboard
  - a frozen page
  - a wrong statement about where data came from or whether it is saved
  - a fact that is in the plot only
  - a profile that was not tested

## Automated check that replaces a manual step

The hosted build must not contact localhost or any other origin. `web/test/e2e/hosted-isolation.spec.ts` checks this. The test clicks every local-only action in the hosted build, including Hysteresis "Local files and exports" and "Verify stored runs". Then it checks that every request goes to the page's own origin, uses GET, has no body and goes to an allowed static path. It also checks that nothing is downloaded or stored. Run it from `web/` after `npm run build:hosted`:

```sh
FECIM_WEB_SUITE=shared npm run test:e2e -- test/e2e/hosted-isolation.spec.ts
```

## Before you start

Record:

- the output of `orca --version` and `firefox --version`
- the Orca voice and speech settings
- the source commit, from `git rev-parse HEAD`
- the tester and the date

Build both profiles from the repository root with `make build-browser`. This needs Node 24.19.0 and npm 11.17.0.

Local build (steps 1–12 and 14):

1. `mkdir -p ~/fecim-orca-root`
2. `./fecim-lattice-tools serve --root ~/fecim-orca-root`
3. Open the printed launch link in Firefox within 60 seconds. Type `renew` in the terminal to get a new link.

Local build (step 15 only):

1. Stop normal `serve` after step 14. It has no fault command. From the same checkout, in a separate terminal, follow [Build and bind the candidate](../../../workbench/server/testdata/orca/README.md#build-and-bind-the-candidate) and [Interactive launch](../../../workbench/server/testdata/orca/README.md#interactive-launch). Use the tagged test binary with a private temporary directory, assigned port and empty disposable root.
2. Open its single-use launch link in Firefox and go to Hysteresis. Do not record the link. Keep this fixture running through retry; no study project is needed.

Hosted build:

1. `cd web && npm run preview -- --host 127.0.0.1 --port 20200 --strictPort`
2. Open http://127.0.0.1:20200 in Firefox.

## Rounds

- Round 1, local build: steps 1, 2, 5 and 6. These steps check navigation, control labels and units, and table reading. A table failure here affects every module, so stop and report it.
- Round 2, local build: steps 3, 4 and 7 to 12.
- Round 3: step 14 with normal local `serve`, then step 15 with the local test fixture. Type `shutdown` in the fixture terminal after recording the result. Then run steps 1–13 and 15 in the hosted build.

## Steps

1. Read the home page and the navigation. Go to Hysteresis and read its heading. Read the notices about what runs where, privacy, the model and evidence. In the hosted build only, open the help on running locally and check that its text is clear.
2. Select a material. Select the Preisach model, then the L-K model. Go through the controls and check that each one says its unit.
3. Change the frequency and the field. Run a sine wave, then a triangle wave. Pause, then reset.
4. Show that the result depends on history. Use the Preisach model and the first material.
   1. Set Drive to Manual, then press "Apply settings".
   2. Go to "Manual field (V/m)". Read its maximum value. Enter that maximum, press "Set field", then press "Advance batch".
   3. Enter 0, press "Set field", then press "Advance batch". Read the last polarization value in the table. Call it value A.
   4. Enter the minimum value of the field, which is the negative of the maximum. Press "Set field", then press "Advance batch".
   5. Enter 0, press "Set field", then press "Advance batch". Read the last polarization value in the table. Call it value B.
   6. Expected result: the field is 0 for both A and B, but A is positive and B is negative. The value depends on the previous field. If A and B are the same, that is a failure.
5. With the normal Orca table commands, read a negative value, a zero and a value with an exponent.
6. Go through the result pages to the last page. Read the full-history view and the last-cycle view. Read the plot summary. No fact may be in the plot only. There must be no missing headers, no forced focus moves and no rows that you cannot reach.
7. Program a target level. Read the phase, the queued target, the current level and the note that 30 levels is an educational setting.
8. Change the number of levels, the range or the temperature. Check that the calibration is reported as out of date, then recalibrate.
9. Select the time-resolved mode. It must say clearly why it is not available and must not show an invented trace.
10. Cancel a run, then try again. There must be no false success message and no flood of speech.
11. Run PUND, then FORC. Read the charges, traces and density values, and the Preisach diagnostic name and parameters. Read the cited or imported context.
12. Check that values that are unavailable, reference-only or not validated are spoken as such. They must not be read as zero or as "experimentally validated".
13. Hosted build only: every file or save action must explain that it needs the local app. Nothing may upload or download.
14. Local build only: open "Local files and exports" and select the granted folder. Save and load a preset and a calibration. Export the loop and the diagnostic files. Read the confirmation, conflict and error messages.
15. Both builds: make the Worker fail and recover in the same tab without reloading.
    1. Run a sine wave so that the table has results.
    2. Local: pause, switch to the fixture terminal with Alt+Tab, type `fail-next-worker` and press Enter. After `next Worker script read will fail once`, switch back to Firefox. Do not stop, reset or renew the session. Hosted: in the terminal that runs the preview server, press Control+C to stop it. Keep the page open.
    3. Tab to "Discard and restart Worker" and press Enter. The Worker must load its files again. The local fixture fails the next Worker script read only; the hosted preview server is stopped.
    4. Expected result: an alert says that the Worker failed (local: `Worker HTTP 503`). Nothing says that results were saved or verified by a server. The page does not freeze. Record the exact speech and where focus went.
    5. Hosted only: start the preview server again with the same command. In both builds, from "Discard and restart Worker", press Shift+Tab to reach "Retry Worker" and press Enter.
    6. Expected result: the Material control works again, and the earlier results are gone because they were not saved.

The expected results in steps 4 and 15 come from the model and the Worker code. Nobody has observed them yet. If what you hear is different, record the exact words.

## Results

Record each step as PASS, FAIL or NOT RUN, separately for the local build and the hosted build. For each failure, record what Orca said, word for word, and what you expected it to say.

Local build: NOT RUN.

Hosted build: NOT RUN.
