import assert from "node:assert/strict";
import { join } from "node:path";
import { sha } from "./fixture.mjs";

function patch(source, changes) {
  for (const [anchor, replacement] of changes) {
    assert.equal(source.split(anchor).length, 2, `Missing or ambiguous Results anchor: ${anchor}`);
    source = source.replace(anchor, replacement);
  }
  return source;
}

export function resultsOverlay(repo, regular) {
  const research = join(repo, "workbench/moduleapi/research");
  const memory = join(repo, "workbench/study/memory.go");
  const bridge = join(research, "bridge.go");
  const pinned = (path, digest) => {
    const bytes = regular(path);
    assert.equal(sha(bytes), digest, `Results fixture source drift: ${path}`);
    return bytes.toString();
  };
  pinned(join(research, "example/design.yaml"), "ccc1a38c863304a4d5e18639be7b29f2895757fdf00f5a9caa11ab90fbf95835");
  pinned(join(research, "example/sweep.yaml"), "053151898771542025d0d93c4d64ddebfa24a86aea9fc5896860f3e35cbe30a8");
  pinned(join(research, "example/project.yaml"), "0a5a0279ca093252c7391e153ebd3edd1527008c6f3cdc073e096790c97cbe92");
  const runner = pinned(memory, "9c7e9abf9ef17d3270f75d77b7b13bcc3c18abb1404e86303a4485f287132193");
  const worker = pinned(bridge, "23805b15eed77aa2deb25db9b8cf84901083d92619c134fa46fee83cec50397a");
  const evaluator = regular(join(import.meta.dirname, "results-evaluator.go.tmpl")).toString();
  return {
    prefix: "orca-results-test-",
    sources: {
      [memory]: patch(runner, [
        ['\t"fecim-lattice-tools/workbench/fecim"\n', ""],
        ["runMemory(ctx, bundle, opts, fecim.Evaluate)", "runMemory(ctx, bundle, opts, syntheticEvaluate)"],
        ["experiment.ID(point, fecim.EvaluatorVersion,", "experiment.ID(point, syntheticVersion,"],
        ["EvaluatorVersion: fecim.EvaluatorVersion,", "EvaluatorVersion: syntheticVersion,"],
      ]) + "\n" + evaluator,
      [bridge]: patch(worker, [
        [`docs := req.Input.Documents
		if req.Operation == "example" {
			docs = ExampleDocuments()
		}`, `if req.Operation != "example" {
			return finish(errors.New("SYNTHETIC Results: only Open small example is allowed"))
		}
		docs := ExampleDocuments()
		projectBytes := bytes.Replace(docs["project.yaml"], []byte("name: HZO Device-Array-Circuit Study"), []byte("name: SYNTHETIC Orca Results"), 1)
		docs["project.yaml"] = bytes.Replace(projectBytes, []byte("model_version: fecim-system-v1"), []byte("model_version: synthetic-orca-hosted-v1"), 1)`],
        ['Evidence: "Simulation only; imported bytes are unverified"', 'Evidence: "SYNTHETIC test only; not measurements"'],
      ]),
    },
  };
}
