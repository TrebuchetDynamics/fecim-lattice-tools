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
	"slices"
	"strings"
	"testing"
	"time"

	"fecim-lattice-tools/workbench/experiment"
	"fecim-lattice-tools/workbench/moduleapi"
	"fecim-lattice-tools/workbench/moduleapi/httpapi"
	"fecim-lattice-tools/workbench/presentation"
	"fecim-lattice-tools/workbench/study"
)

// Fixed expectations are handwritten, never obtained from Analyze or the fixture evaluator.
func TestOrcaFixtureContract(t *testing.T) {
	for _, scenario := range []string{"success", "design-failure", "cancel-resume", "completion-wins", "systemic-failure", "report-failure", "results-review"} {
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
			expected := h.expected.Records
			ids := h.runIDs(t, scenario)
			if scenario == "results-review" {
				expected = want.Records
				if want.Revision != "results-review-v1" || len(expected) != 8 || len(ids) != 8 || len(membership) != 8 || len(want.Cells) != 14 {
					t.Fatal("expected eight distinct results-review-v1 runs and 14 presentation cases")
				}
			}
			for _, r := range records {
				e := expected[r.Manifest.PointIndex]
				failed := (scenario == "design-failure" || scenario == "results-review") && e.Index == 7
				row, ok := membership[r.Manifest.RunID]
				if !ok || row.Feasible != (e.Feasible && !failed) || row.Pareto != (e.Pareto && !failed) {
					t.Fatalf("fixed feasibility/Pareto membership: %+v", row)
				}
				if failed {
					if r.Result.Status != experiment.StatusFailed || r.Result.Failure == nil || r.Result.Failure.Kind != "synthetic-domain" || len(r.Result.Metrics) != 0 {
						t.Fatalf("missing committed design failure: %+v", r)
					}
				} else {
					metricCount := 3
					if scenario == "results-review" {
						metricCount = 9
						if e.Index == 2 {
							metricCount-- // optional current absent
						}
					}
					if r.Result.Status != experiment.StatusSuccess || len(r.Result.Metrics) != metricCount {
						t.Fatalf("bad record: %+v", r)
					}
					for i, v := range []float64{e.Energy, e.Latency, e.Area} {
						m := r.Result.Metrics[i]
						if m.Value != v || m.Unit != []string{"pJ", "ns", "um2"}[i] || m.Evidence != experiment.EvidenceDefault || m.Model != "SYNTHETIC ORCA FIXTURE v1" || !reflect.DeepEqual(m.Assumptions, []string{"Invented acceptance values; not physics or measurements"}) {
							t.Fatalf("synthetic metric mismatch: %+v", m)
						}
					}
				}
				if r.Manifest.PointIndex != e.Index || r.Manifest.RunID != ids[e.Index] {
					t.Fatal("committed scientific ID drift")
				}
			}
			if scenario == "results-review" {
				assertOrcaResultsReview(t, c, p, ids, want, job.ResultsRevision)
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
				var empty httpapi.Analysis
				orcaDecode(t, c.get(t, "/api/v1/projects/"+p.ID+"/analysis?page_size=2&sort=energy_pj&filter=failed"), 200, &empty)
				if q := empty.Results; q.DatasetTotal != 8 || q.Total != 0 || q.Page != 1 || q.PageCount != 1 || len(q.Rows) != 0 || q.Caption != "Runs, page 1 of 1, sorted by energy_pj ascending, filter failed, 0 results" {
					t.Fatalf("success failed filter: %+v", q)
				}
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
				LocalManifest   Manifest          `json:"local_manifest"`
				ExpectedHash    string            `json:"expected_sha256"`
				BinaryHash      string            `json:"candidate_binary_sha256"`
				TrackedDiffHash string            `json:"tracked_fixture_diff_sha256"`
				SourceHashes    map[string]string `json:"fixture_source_sha256"`
				Scenarios       map[string]struct {
					RunIDs    []string               `json:"expected_run_ids"`
					Documents map[string]string      `json:"original_document_sha256"`
					Runs      []experiment.RunRecord `json:"committed_runs"`
					Jobs      []moduleapi.Job        `json:"jobs"`
				} `json:"scenarios"`
			}
			if json.Unmarshal(b, &evidence) != nil || evidence.ExpectedHash != orcaHash(h.expectedBytes) || evidence.BinaryHash == "" || len(evidence.Scenarios[scenario].Runs) != len(h.records(t, scenario)) || len(evidence.Scenarios[scenario].Jobs) == 0 || len(evidence.Scenarios[scenario].Documents) != 3 {
				t.Fatal("candidate/project/manifest/results evidence binding missing")
			}
			if scenario == "results-review" {
				binding := evidence.Scenarios[scenario]
				if evidence.BinaryHash != h.binaryHash || !reflect.DeepEqual(evidence.LocalManifest, h.manifest) ||
					!slices.Equal(binding.RunIDs, ids) || !reflect.DeepEqual(binding.Runs, records) ||
					len(binding.Jobs) != 1 || binding.Jobs[0].ResultsRevision != job.ResultsRevision {
					t.Fatal("results-review candidate, expected IDs, commits or snapshot not bound")
				}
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

func assertOrcaResultsReview(t *testing.T, c *orcaClient, p orcaProject, ids []string, want orcaExpectedScenario, revision string) {
	t.Helper()
	base := "/api/v1/projects/" + p.ID + "/analysis?page_size=2&sort=energy_pj&revision=" + revision
	// Ascending ID breaks the zero tie even when descending splits it over two pages.
	for _, query := range []struct {
		filter     string
		descending bool
		order      []int
		plotted    int
		omitted    int
	}{
		{"all", false, []int{1, 0, 2, 3, 4, 5, 6, 7}, 7, 1},
		{"all", true, []int{6, 5, 4, 3, 2, 1, 0, 7}, 7, 1},
		{"feasible", false, []int{1, 0, 2, 3, 4, 5}, 6, 0},
		{"failed", false, []int{7}, 0, 1},
	} {
		total := len(query.order)
		pages := (total + 1) / 2
		for n := 1; n <= pages; n++ {
			path := fmt.Sprintf("%s&filter=%s&descending=%t&page=%d", base, query.filter, query.descending, n)
			var a httpapi.Analysis
			orcaDecode(t, c.get(t, path), 200, &a)
			q := a.Results
			indices := query.order[2*(n-1) : min(2*n, total)]
			if !reflect.DeepEqual(a.Counts, want.Counts) || q.Revision != revision || q.Reset ||
				q.Filter != query.filter || q.Sort != "energy_pj" || q.Descending != query.descending ||
				q.Page != n || q.PageSize != 2 || q.PageCount != pages || q.Total != total || q.DatasetTotal != 8 || len(q.Rows) != len(indices) {
				t.Fatalf("%s: counts %v, page %+v", path, a.Counts, q)
			}
			for j, index := range indices {
				row := q.Rows[j]
				e := want.Records[index]
				status := experiment.StatusSuccess
				if index == 7 {
					status = experiment.StatusFailed
				}
				if row.RunID != ids[index] || row.Feasible != e.Feasible || row.Pareto != e.Pareto || row.Status != status {
					t.Fatalf("%s: row %d want index %d, got %+v", path, j, index, row)
				}
				for _, cell := range want.Cells {
					if cell.Index != index {
						continue
					}
					i := slices.IndexFunc(row.Metrics, func(m study.MetricValue) bool { return m.Name == cell.Name })
					if i < 0 {
						t.Fatalf("index %d: missing %s cell", index, cell.Name)
					}
					assertOrcaCell(t, row.Metrics[i], cell)
				}
			}
			plot := a.Plot
			if plot.Revision != revision || plot.Scope != "all-filtered-runs" || plot.Filter != query.filter ||
				plot.DatasetTotal != 8 || plot.FilteredTotal != total || plot.XAxis.Unit != "pJ" || plot.YAxis.Unit != "ns" ||
				plot.Plotted != query.plotted || len(plot.Points) != query.plotted || plot.Omitted != query.omitted || len(plot.Omissions) != query.omitted {
				t.Fatalf("%s: plot %+v", path, plot)
			}
			if query.omitted == 1 && (plot.Omissions[0].RunID != ids[7] || plot.Omissions[0].Reason != "Energy or latency is unavailable for this run") {
				t.Fatalf("%s: omissions %+v", path, plot.Omissions)
			}
			seen := map[string]bool{}
			for _, point := range plot.Points {
				i := slices.Index(ids, point.RunID)
				if i < 0 || i >= query.plotted || seen[point.RunID] ||
					point.XMetric.Metric == nil || point.YMetric.Metric == nil ||
					point.XMetric.Metric.Value != want.Records[i].Energy || point.YMetric.Metric.Value != want.Records[i].Latency {
					t.Fatalf("%s: unexpected plot point %+v", path, point)
				}
				seen[point.RunID] = true
			}
		}
	}

	// One ID from each page, in selection order. Only index 0 survives the filter.
	selection := []string{ids[0], ids[2], ids[4], ids[7], ids[1]}
	for n := 1; n <= 5; n++ {
		res := c.get(t, base+"&filter=pareto&compare="+strings.Join(selection[:n], ","))
		if n == 1 || n == 5 {
			var problem httpapi.Problem
			orcaDecode(t, res, 400, &problem)
			if problem.Detail != "Select two to four distinct stored run IDs" {
				t.Fatalf("%d selected: %+v", n, problem)
			}
			continue
		}
		var a httpapi.Analysis
		orcaDecode(t, res, 200, &a)
		cmp := a.Comparison
		if a.Results.Total != 1 || len(a.Results.Rows) != 1 || a.Results.Rows[0].RunID != ids[0] ||
			cmp == nil || cmp.Revision != revision || !slices.Equal(cmp.RunIDs, selection[:n]) {
			t.Fatalf("%d selected: %+v", n, cmp)
		}
		for _, cell := range want.Cells {
			col := slices.Index(cmp.RunIDs, ids[cell.Index])
			if col < 0 {
				continue
			}
			i := slices.IndexFunc(cmp.Metrics, func(m study.ComparisonMetric) bool { return m.Name == cell.Name })
			if i < 0 || len(cmp.Metrics[i].Values) != n {
				t.Fatalf("missing comparison row %s for %d runs", cell.Name, n)
			}
			row := cmp.Metrics[i]
			if cell.Name == "probe" {
				if row.Availability != "unavailable" || row.Reason != "Metric units do not match" {
					t.Fatalf("incompatible probe: %+v", row)
				}
				cell.Reason = row.Reason
			}
			assertOrcaCell(t, row.Values[col], cell)
		}
	}
}

func assertOrcaCell(t *testing.T, got study.MetricValue, want orcaExpectedCell) {
	t.Helper()
	value := presentation.Value{Display: want.Display, Speakable: want.Speakable, Availability: "available"}
	if want.Reason != "" {
		value = presentation.Value{Display: "Not available", Speakable: "Not available: " + want.Reason, Availability: "unavailable", Reason: want.Reason}
	}
	if got.Name != want.Name || got.Presentation != value {
		t.Fatalf("index %d %s: %+v want %+v", want.Index, want.Name, got.Presentation, value)
	}
	if want.Unit == "" {
		if got.Metric != nil {
			t.Fatalf("fabricated metric %+v", got.Metric)
		}
		return
	}
	assumptions := []string{"Invented acceptance values; not physics or measurements"}
	if want.Evidence == "derived" {
		assumptions = append(assumptions, "latency_delta_ns = latency_ns - 20 ns (fixed synthetic reference)")
	}
	metric := experiment.Metric{Name: want.Name, Value: want.Value, Unit: want.Unit, Model: "SYNTHETIC ORCA FIXTURE v1", Evidence: want.Evidence, Assumptions: assumptions}
	if got.Metric == nil || !reflect.DeepEqual(*got.Metric, metric) {
		t.Fatalf("index %d: got %+v want %+v", want.Index, got.Metric, metric)
	}
}
