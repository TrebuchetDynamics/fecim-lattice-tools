//go:build orca_fixture

package server

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"os/exec"
	"reflect"
	"strings"
	"testing"
	"time"

	"fecim-lattice-tools/workbench/experiment"
	"fecim-lattice-tools/workbench/moduleapi"
	"fecim-lattice-tools/workbench/study"
)

// Fixed expectations are handwritten, never obtained from Analyze or the fixture evaluator.
func TestOrcaFixtureContract(t *testing.T) {
	for _, scenario := range []string{"success", "design-failure", "cancel-resume", "completion-wins", "systemic-failure", "report-failure"} {
		t.Run(scenario, func(t *testing.T) {
			h := newOrcaFixture(t, t.TempDir(), orcaFixtureOrigin(t), orcaFixtureAssets(t))
			defer h.close()
			c := h.client(t)
			p := c.open(t, scenario)
			id := c.start(t, p)
			if scenario == "cancel-resume" || scenario == "systemic-failure" {
				for range 3 {
					h.checkpoint(t, scenario)
					h.command("advance " + scenario)
				}
				if index := h.checkpoint(t, scenario); index != 3 || len(h.records(t, scenario)) != 3 {
					t.Fatalf("checkpoint is not after exactly three commits: index %d", index)
				}
			}
			if scenario == "cancel-resume" {
				ack := c.cancel(t, id)
				if ack.State != "cancelling" || !ack.CancellationRequested {
					t.Fatalf("cancel ack: %+v", ack)
				}
				if got := c.job(t, id); !activeState(got.State) {
					t.Fatalf("unreleased cancellation became terminal: %+v", got)
				}
			}
			h.command("release " + scenario)
			job := c.wait(t, id)
			want := h.expected.Scenarios[scenario]
			assertOrcaJob(t, job, want)
			records := h.records(t, scenario)
			if len(records) != want.Completed {
				t.Fatalf("committed %d, want %d", len(records), want.Completed)
			}
			var page study.ResultsPage
			orcaDecode(t, c.get(t, "/api/v1/projects/"+p.ID+"/runs"), 200, &page)
			membership := map[string]study.ResultRow{}
			for _, row := range page.Rows {
				membership[row.RunID] = row
			}
			for _, r := range records {
				e := h.expected.Records[r.Manifest.PointIndex]
				failed := scenario == "design-failure" && e.Index == 7
				row, ok := membership[r.Manifest.RunID]
				if !ok || row.Feasible != (e.Feasible && !failed) || row.Pareto != (e.Pareto && !failed) {
					t.Fatalf("fixed feasibility/Pareto membership: %+v", row)
				}
				if failed {
					if r.Result.Status != experiment.StatusFailed || r.Result.Failure == nil {
						t.Fatalf("missing committed design failure: %+v", r)
					}
				} else {
					if r.Result.Status != experiment.StatusSuccess || len(r.Result.Metrics) != 3 {
						t.Fatalf("bad record: %+v", r)
					}
					for i, v := range []float64{e.Energy, e.Latency, e.Area} {
						m := r.Result.Metrics[i]
						if m.Value != v || m.Unit != []string{"pJ", "ns", "um2"}[i] || m.Evidence != experiment.EvidenceDefault || m.Model != "SYNTHETIC ORCA FIXTURE v1" || !reflect.DeepEqual(m.Assumptions, []string{"Invented acceptance values; not physics or measurements"}) {
							t.Fatalf("synthetic metric mismatch: %+v", m)
						}
					}
				}
				if r.Manifest.RunID != h.runIDs(t, scenario)[e.Index] {
					t.Fatal("committed scientific ID drift")
				}
			}
			if scenario == "completion-wins" {
				if got := c.cancel(t, id); got.State != "succeeded" || got.CancellationRequested {
					t.Fatalf("completion lost: %+v", got)
				}
			}
			if scenario == "cancel-resume" {
				resumed := c.wait(t, c.start(t, p))
				assertOrcaJob(t, resumed, h.expected.Scenarios["success"])
				if resumed.Progress.Reused != 3 {
					t.Fatalf("resume did not reuse three genuine commits: %+v", resumed)
				}
			}
			if scenario == "report-failure" {
				obstruction, err := os.Stat(h.projectPath(scenario) + "/reports")
				if err != nil || !obstruction.Mode().IsRegular() {
					t.Fatalf("real report writer obstruction missing: %v", err)
				}
				if _, err := os.ReadFile(h.projectPath(scenario) + "/reports/results.json"); err == nil {
					t.Fatal("failed writer fabricated report")
				}
			}
			if scenario == "success" {
				var report struct {
					Runs []json.RawMessage `json:"runs"`
				}
				b, err := os.ReadFile(h.projectPath(scenario) + "/reports/results.json")
				if err != nil || json.Unmarshal(b, &report) != nil || len(report.Runs) != 8 {
					t.Fatalf("real report: %s %v", b, err)
				}
			}
			// A finite SSE reconnect uses the same authenticated server and settled counts.
			res := c.get(t, "/api/v1/experiments/"+id+"/events")
			var event strings.Builder
			scan := bufio.NewScanner(res.Body)
			for scan.Scan() {
				event.WriteString(scan.Text())
				if scan.Text() == "" {
					break
				}
			}
			res.Body.Close()
			if !strings.Contains(event.String(), fmt.Sprintf(`"completed":%d`, want.Completed)) {
				t.Fatalf("SSE counts: %s", event.String())
			}
			h.command("status")
			b, err := os.ReadFile(h.recordPath())
			if err != nil || strings.Contains(string(b), "bootstrap=") || strings.Contains(string(b), c.cookie.Value) {
				t.Fatal("missing identity record or leaked credentials")
			}
			var evidence struct {
				ExpectedHash    string            `json:"expected_sha256"`
				BinaryHash      string            `json:"candidate_binary_sha256"`
				TrackedDiffHash string            `json:"tracked_fixture_diff_sha256"`
				SourceHashes    map[string]string `json:"fixture_source_sha256"`
				Scenarios       map[string]struct {
					Documents map[string]string      `json:"original_document_sha256"`
					Runs      []experiment.RunRecord `json:"committed_runs"`
					Jobs      []moduleapi.Job        `json:"jobs"`
				} `json:"scenarios"`
			}
			if json.Unmarshal(b, &evidence) != nil || evidence.ExpectedHash != orcaHash(h.expectedBytes) || evidence.BinaryHash == "" || len(evidence.Scenarios[scenario].Runs) != len(h.records(t, scenario)) || len(evidence.Scenarios[scenario].Jobs) == 0 || len(evidence.Scenarios[scenario].Documents) != 3 {
				t.Fatal("candidate/project/manifest/results evidence binding missing")
			}
			diff, err := exec.Command("git", "-C", "../..", "diff", "--binary", "HEAD", "--", "workbench/study/orca_fixture.go", "workbench/server/orca_fixture_test.go", "workbench/server/orca_fixture_contract_test.go", "workbench/server/testdata/orca/expected.json", "workbench/server/testdata/orca/README.md").Output()
			if err != nil || evidence.TrackedDiffHash != orcaHash(diff) {
				t.Fatal("evidence does not bind the repository-relative tracked fixture diff")
			}
			for file, want := range evidence.SourceHashes {
				source, err := os.ReadFile(file)
				if err != nil || orcaHash(source) != want {
					t.Fatalf("source binding %s", file)
				}
			}
			if len(evidence.SourceHashes) != 5 {
				t.Fatal("tracked or untracked fixture sources missing from evidence")
			}
		})
	}
	t.Run("late-comparison", func(t *testing.T) {
		h := newOrcaFixture(t, t.TempDir(), orcaFixtureOrigin(t), orcaFixtureAssets(t))
		defer h.close()
		var c *orcaClient
		var base, one, second string
		openSuccess := func() {
			c = h.client(t)
			p := c.open(t, "success")
			job := c.start(t, p)
			h.command("release success")
			assertOrcaJob(t, c.wait(t, job), h.expected.Scenarios["success"])
			base = "/api/v1/projects/" + p.ID
			var page study.ResultsPage
			orcaDecode(t, c.get(t, base+"/runs"), 200, &page)
			one = base + "/analysis?page=1&compare=" + page.Rows[0].RunID
			second = page.Rows[1].RunID
		}
		openSuccess()
		// Compare the bytes and all application headers with an unarmed request.
		type rejection struct {
			header http.Header
			body   string
		}
		read := func(res *http.Response) rejection {
			t.Helper()
			if res == nil {
				t.Fatal("comparison request failed")
			}
			defer res.Body.Close()
			b, err := io.ReadAll(res.Body)
			var problem struct{ Detail string }
			if err != nil || res.StatusCode != 400 || json.Unmarshal(b, &problem) != nil || problem.Detail != "Select two to four distinct stored run IDs" {
				t.Fatal("missing real HTTP 400 single-selection rejection")
			}
			res.Header.Del("Date") // generated by net/http at delivery
			return rejection{res.Header, string(b)}
		}
		original := read(c.get(t, one))
		command := func(line, want string) {
			t.Helper()
			if h.command(line) != want {
				t.Fatalf("%s: expected %q", line, want)
			}
		}
		status := func(want string) {
			t.Helper()
			if !strings.Contains(h.command("status"), "comparison: "+want) {
				t.Fatalf("expected comparison: %s", want)
			}
		}
		arm := func() { command("hold-next-comparison", "comparison armed") }
		command("status extra", "usage: status")
		command("hold-next-comparison extra", "usage: hold-next-comparison")
		command("release-comparison", "no comparison held")
		status("idle")
		arm()
		command("hold-next-comparison", "comparison already armed or held")
		command("release-comparison", "no comparison held")
		// Other requests, including unrelated 400s, must not consume the arm.
		visitor := &orcaClient{h: h, client: c.client}
		orcaDecode(t, visitor.get(t, one), 401, nil)
		orcaDecode(t, c.call(t, "POST", one, nil, nil), 400, nil)
		orcaDecode(t, c.get(t, base+"/analysis"), 200, nil)
		orcaDecode(t, c.get(t, one+","+second), 200, nil)
		orcaDecode(t, c.get(t, one+"&compare="+second), 400, nil)
		orcaDecode(t, c.get(t, one+"&page_size=0"), 400, nil)
		orcaDecode(t, c.get(t, base+"/analysis?compare=invalid"), 400, nil)
		orcaDecode(t, c.get(t, base+"/runs?compare="+second), 400, nil)
		orcaDecode(t, c.call(t, "GET", one, nil, map[string]string{"Sec-Fetch-Site": "cross-site"}), 403, nil)
		status("armed")

		held := func(ctx context.Context) (<-chan *http.Response, <-chan struct{}) {
			t.Helper()
			req, err := http.NewRequestWithContext(ctx, "GET", h.origin+one, nil)
			if err != nil {
				t.Fatal("construct comparison request")
			}
			req.AddCookie(c.cookie)
			g := h.comparison
			result := make(chan *http.Response, 1)
			go func() {
				res, _ := c.client.Do(req)
				result <- res
			}()
			select {
			case <-g.held:
			case <-result:
				t.Fatal("comparison returned before hold")
			case <-time.After(5 * time.Second):
				t.Fatal("comparison did not reach gate")
			}
			return result, g.done
		}
		delivered := func(result <-chan *http.Response) {
			t.Helper()
			select {
			case res := <-result:
				if !reflect.DeepEqual(read(res), original) {
					t.Fatal("release changed comparison response")
				}
			case <-time.After(5 * time.Second):
				t.Fatal("comparison not delivered")
			}
		}
		result, _ := held(t.Context())
		status("held")
		command("release-comparison extra", "usage: release-comparison")
		command("hold-next-comparison", "comparison already armed or held")
		orcaDecode(t, c.get(t, base+"/configuration"), 200, nil)
		read(c.get(t, one)) // no second hold even while the first is pending
		select {
		case <-result:
			t.Fatal("comparison arrived before release")
		default:
		}
		command("release-comparison", "comparison released")
		delivered(result)
		command("release-comparison", "no comparison held")
		status("idle")
		read(c.get(t, one))

		arm()
		ctx, cancel := context.WithCancel(t.Context())
		result, done := held(ctx)
		cancel()
		select {
		case <-done:
		case <-time.After(5 * time.Second):
			t.Fatal("client cancellation did not settle gate")
		}
		select {
		case res := <-result:
			if res != nil {
				t.Fatal("cancelled client received comparison")
			}
		case <-time.After(5 * time.Second):
			t.Fatal("client cancellation did not complete")
		}
		status("idle")
		arm()
		result, _ = held(t.Context())
		h.command("reset")
		delivered(result)
		status("idle")
		arm()
		h.command("reset") // unused arm must not cross generations
		openSuccess()
		read(c.get(t, one))
		arm()
		result, _ = held(t.Context())
		h.close() // same deferred cleanup as stdin EOF
		delivered(result)
		if h.comparison != nil {
			t.Fatal("shutdown left a pending comparison")
		}
	})
	t.Run("worker-failure", func(t *testing.T) {
		h := newOrcaFixture(t, t.TempDir(), orcaFixtureOrigin(t), orcaFixtureAssets(t))
		defer h.close()
		c := h.client(t)
		const worker = "engine/hysteresis-worker.mjs"
		checkAsset := func(name string) {
			t.Helper()
			res := c.get(t, "/"+name)
			data, err := io.ReadAll(res.Body)
			if closeErr := res.Body.Close(); closeErr != nil {
				t.Fatal(closeErr)
			}
			if err != nil || res.StatusCode != 200 || orcaHash(data) != h.manifest.Assets[name] {
				t.Fatalf("%s: expected original bytes, got HTTP %d, read error %v", name, res.StatusCode, err)
			}
		}
		checkAsset(worker)
		h.command("fail-next-worker")
		checkAsset("engine/manifest.json")
		orcaDecode(t, c.call(t, "GET", "/"+worker, nil, map[string]string{"Sec-Fetch-Site": "cross-site"}), 403, nil)
		orcaDecode(t, c.get(t, "/"+worker), 503, nil)
		checkAsset(worker)
		orcaDecode(t, c.get(t, "/api/v1/roots"), 200, nil)

		// A pending failure belongs only to this generation.
		h.command("fail-next-worker")
		h.command("reset")
		c = h.client(t)
		checkAsset(worker)
		h.command("fail-next-worker")
		h.command("shutdown")
		if _, err := fs.ReadFile(h.old.assets, worker); err != nil {
			t.Fatalf("shutdown left Worker failure armed: %v", err)
		}
	})
	t.Run("real-assets-controls", func(t *testing.T) {
		h := newOrcaFixture(t, t.TempDir(), orcaFixtureOrigin(t), orcaFixtureAssets(t))
		defer h.close()
		c := h.client(t)
		p := c.open(t, "success")
		id := c.start(t, p)
		h.checkpoint(t, "success")
		h.command("advance success")
		h.checkpoint(t, "success")
		if h.command("renew") == "" {
			t.Fatal("no renewed launch link")
		}
		if got := c.get(t, "/"); got.StatusCode != 200 {
			t.Fatalf("actual asset serving: %d", got.StatusCode)
		} else {
			got.Body.Close()
		}
		h.command("reset") // Must cancel, release and join the checkpointed worker before replacing roots.
		if h.oldJob(id).State != "cancelled" {
			t.Fatal("reset did not settle active job")
		}
		c = h.client(t)
		p = c.open(t, "success")
		id = c.start(t, p)
		h.checkpoint(t, "success")
		h.command("shutdown")
		if h.oldJob(id).State != "cancelled" {
			t.Fatal("shutdown did not settle worker")
		}
	})
}

func assertOrcaJob(t *testing.T, got moduleapi.Job, want orcaExpectedScenario) {
	t.Helper()
	if got.State != want.State || got.Progress.Total != 8 || got.Progress.Completed != want.Completed || got.Progress.Failed != want.Failed || got.Progress.Cancelled != want.Cancelled || got.ResultsState != want.Results || !got.AnalysisAvailable || got.InputRevision == "" || got.ResultsRevision == "" || !reflect.DeepEqual(got.Counts, want.Counts) {
		t.Fatalf("terminal job: %+v; want %+v", got, want)
	}
}
