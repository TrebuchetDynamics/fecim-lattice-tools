# Shin–Tour α-In₂Se₃: metadata evidence scan

**Run date:** 2026-12-22 UTC · **Synthesis provenance:** `agent_reported`

## Bottom line

Recover the paper by [DOI `10.1002/aelm.202400603`](https://doi.org/10.1002/aelm.202400603), not by matching author names. Its abstract reports **responses to gate pulses in fabricated α-In₂Se₃ flake FETs** and, separately, **estimated learning accuracy up to about 87% on MNIST patterns in a single-layer network**. The latter is not measured hardware accuracy. The [evidence grid](evidence-grid.csv) separates those statements from contextual array storage and device logic. Storage in a crossbar does not establish matrix–vector multiplication (MVM).

This is a targeted metadata and abstract-level scan, not a systematic review or claim approval. No PDFs, full text or bulk abstract retrieval were requested; the search metadata includes abstracts where supplied by the connectors. Scientific claims remain **unverified** under the [honesty audit](../../honesty-audit.md). The 30-state simulation baseline is not a measured device result from this scan.

## Paper identity and version boundaries

- The `Shin Tour neuromorphic computing` query missed the journal DOI in all three successful sources; Semantic Scholar failed. Crossref returned a ChemRxiv preprint and unrelated authors such as Eunsung Shin (`10.1109/naecon.2018.8556749`). OpenAlex returned, among others, *A guided tour into the dynamical analysis of resistive switching systems* (`10.1016/j.memori.2026.100151`). The title-like query (1) and the MNIST/device query (5) both found the journal DOI in OpenAlex.
- **Independent DOI route:** `rforge paper` matched the DOI in Crossref and OpenAlex and returned [OpenAlex `W4404002804`](https://openalex.org/W4404002804). The [publisher-deposited Crossref record](https://api.crossref.org/works/10.1002/aelm.202400603) independently confirms *In₂Se₃ Synthesized by the FWF Method for Neuromorphic Computing*, Jaeho Shin and [James M. Tour (ORCID `0000-0002-8479-9328`)](https://orcid.org/0000-0002-8479-9328), **first online 2 November 2024**, assigned to *Advanced Electronic Materials* **April 2025**, volume 11, issue 5, article 2400603. DOI resolution redirected to [Wiley](https://advanced.onlinelibrary.wiley.com/doi/10.1002/aelm.202400603), where the HEAD request returned HTTP 403; the identity check used the successful Crossref deposit, not a publisher-page read. This explains the two years in [materials reference `[18]`](../../../../config/materials.yaml).
- **ChemRxiv lead:** the [repository metadata entry](../../papers/paper_metadata.json#L269) has `doi: null` and points to a [legacy ChemRxiv URL](https://chemrxiv.org/engage/chemrxiv/article-details/659ef4cee9ebbb4db9de84cb). That URL returned HTTP 403 without a redirect, so no equivalence with a DOI was inferred for the local entry. Separately, [Crossref’s preprint record](https://api.crossref.org/works/10.26434/chemrxiv-2024-sjh84) identifies *Flash In2Se3 for neuromorphic computing*, posted 10 January 2024, as `is-preprint-of` the journal DOI; the journal deposit reciprocates with `has-preprint`. Keep these two DOI-bearing versions separate, not two independent confirmations of the same result.
- **Citation stub:** [`in2se3_silicon_compatible_2025`](../../../../citations/papers/in2se3_silicon_compatible_2025.md) is `needs-review` and treated as unrelated to the FWF journal paper by default. Filename, year and material are not enough to identify it. No merge or canonical record change was made.

## Repeat the scan

Run manually from the repository root, not from CI. Use external [ResearchForge](https://github.com/TrebuchetDynamics/research-forge/blob/v0.2.4/docs/cli.md) ≥0.2.3; this run used `v0.2.4` (`be6890a`, build `2026-12-21T03:34:20Z`). Check compatibility first; if the tool is missing or incompatible, stop and [install or upgrade it](https://github.com/TrebuchetDynamics/research-forge/blob/main/docs/agent-install.md) before collecting evidence. Pick a **new** `D` under `artifacts/research/` for each fresh sweep; this run did not resume or reuse the exploratory job.

```sh
timeout 15s rforge version
timeout 15s rforge capabilities --json --min-rforge-version 0.2.3 \
  --require search=1 --require paper=1 --require brief=1 \
  --require compare=1 --require provenance=1

D=artifacts/research/shin-in2se3-2026-12-22  # choose a new directory when repeating
mkdir -p "${D%/*}"
mkdir "$D" && mkdir "$D/lookup" "$D/expansion" || exit 1
cat > "$D/queries.txt" <<'QUERIES'
In2Se3 synthesized by the FWF method for neuromorphic computing
alpha In2Se3 ferroelectric synaptic transistor
flash within flash Joule heating indium selenide
Shin Tour neuromorphic computing
In2Se3 synaptic device MNIST
QUERIES

timeout 210s rforge search batch --queries "$D/queries.txt" --sources scholarly-fast \
  --out "$D" --depth standard --limit 25 --continue-on-error --stats > "$D/search-stats.txt" 2>&1
```

Resolve the journal DOI regardless of search hits. Record author identities and online/issue dates from the publisher deposit, not just the year returned by the resolver. If the identity cannot be checked, stop with the lookup error even if the batch returned plausible titles.

```sh
timeout 65s rforge --json paper 10.1002/aelm.202400603 > "$D/lookup/rforge-paper.json"
timeout 22s curl -fsSL -D "$D/lookup/crossref-aelm.202400603.headers" \
  https://api.crossref.org/works/10.1002/aelm.202400603 > "$D/lookup/crossref-aelm.202400603.json"
timeout 22s curl -sSLI https://doi.org/10.1002/aelm.202400603 > "$D/lookup/publisher-resolution.headers"
timeout 65s rforge --json paper 10.1002/adma.201302047 10.1021/acsami.7b06918 \
  > "$D/lookup/rforge-context-papers.json"
for id in W4404002804 W2006130215 W2751845231; do
  timeout 50s rforge --json citations expand --source openalex --paper "$id" \
    --direction both --limit 25 --out "$D/graph-$id.json" \
    > "$D/expansion/$id.json" 2> "$D/expansion/$id.stderr"
done
```

The other Crossref lookups used the same `/works/<doi>` endpoint for the two contextual DOIs and `10.26434/chemrxiv-2024-sjh84`, with raw headers and JSON saved under `lookup/`. HEAD requests to the preprint DOI and the legacy ChemRxiv URL were saved as `lookup/chemrxiv-resolution.headers` and `lookup/legacy-chemrxiv-lead.headers`.

Screen titles, source metadata and relevant supplied abstracts for fabricated devices, memory arrays, actual operations or network estimates. Do not treat a cited paper, proposed application or a “neuromorphic” keyword as an operation. For example, [the In₂Se₃–In₂O₃ heterojunction hit](https://doi.org/10.1038/s41699-022-00309-5) provides device-level optoelectronic logic context, not array MVM. Author mismatches, material-only leads, reviews and supplements are not evidence for the FWF device. Retain the exact source URL and classify each selected statement, not each paper as a whole.

For screening, group the committed raw records by normalized DOI first, then by a stable work ID (OpenAlex, arXiv, PubMed/PMC, Semantic Scholar or Crossref). When supplied, retain the explicit arXiv version. Assign a DOI-less record to a DOI group only when its stable IDs point unambiguously to that DOI in the metadata; never group different DOIs by title or filename. Keep separate versions without verified linkage; even the explicitly linked journal and preprint DOIs remain separately traceable here. The saved screening groups retain input pointers and are separate from the engine’s DOI/title deduplication.

## Search coverage and recovery

| Measure | Fresh batch outcome |
|---|---|
| Execution and stop reason | Job status `completed`; stop reason `completed` (selected sweep attempted, no cap stop) |
| Coverage | **Partial**: 15 completed, 5 failed and 0 pending source/query pairs of 20 planned |
| Connectors | OpenAlex, Crossref and arXiv completed all five pairs; Semantic Scholar returned HTTP 429 for all five |
| Committed records | 351: OpenAlex 104, Crossref 122, arXiv 125, Semantic Scholar 0 |
| Deduplication | Engine: 303 DOI/title groups; screening: 303 DOI/stable-ID groups (48 duplicate rows). With graph nodes including seeds: 488 input rows, 424 screening groups (64 duplicate rows) |
| Connector attempts and caps | 20 attempts against the Standard cap of 50; 5 of at most 10 query variants, 4 of at most 5 sources, limit 25 per pair, consecutive-error cap 5 |
| Saturation | **Not established**: the manifest reports 0 consecutive low-yield queries (fewer than 2 new groups on each of 3 consecutive complete queries). Per-query new groups: 53, 75, 75, 36, 64; none of the queries completed across all four sources. No total-hit threshold was used |

The fresh failure was `source HTTP status 429: rate limited; reduce request frequency, try again later, or configure an API key (check connector env vars)`. The batch exited 0 with partial coverage; this is not a zero-result finding for Semantic Scholar. `brief.json` lists the five retry candidates (query 1 through 5 / Semantic Scholar). After backoff or repair of that connector, a separate follow-up can retry **only** those failures with `timeout 210s rforge search resume --failures "$D/failures.jsonl" --out "$D"`, preserving the request cap. No retry or cap increase was performed in this snapshot. Preserve the checked snapshot before any follow-up that rewrites outputs.

### One-hop citation expansion (separate from batch coverage)

| OpenAlex seed | References kept / total | Citing works kept / total | Requests; stop reason | Engine receipt ID |
|---|---:|---:|---|---|
| [W4404002804](https://openalex.org/W4404002804) — FWF journal article | 25 / 52 | 9 / 9 | 3; `completed` | `6e12531a8b87094eeb324fe4859d3e03` |
| [W2006130215](https://openalex.org/W2006130215) — [SiOₓ 1D1R array](https://doi.org/10.1002/adma.201302047) | 25 / 27 | 25 / 77 | 3; `completed` | `347ac3994eea47ac06e505979355348a` |
| [W2751845231](https://openalex.org/W2751845231) — [selector-less Ta₂O₅₋ₓ array](https://doi.org/10.1021/acsami.7b06918) | 25 / 41 | 25 / 36 | 3; `completed` | `6b2f95996e5fc72aa6ea54d943a1751e` |

All six directions returned results. A `completed` graph still truncates directions at 25; it is not an exhaustive citation map. The two array seeds came from separate identifiers, not from an author match or the search results. The targeted resolver abstracts report fabricated storage arrays but do not establish MVM.

## Saved artifacts and verification

`D` for this snapshot was `artifacts/research/shin-in2se3-2026-12-22/` (ignored local working data; not part of the checkout). Fresh reruns need no prior folder and can yield different results. This scan preserves the batch’s published summaries in `search-stats.txt`, `brief.json`, `manifest.json`, `batch-state.json`, and `jobs/job_3633123856815d78b43c4c3cdb6fdc0e.json` (batch job ID `job_3633123856815d78b43c4c3cdb6fdc0e`). Original records and source outputs are in `results.jsonl` and `raw/`, with connector errors in `failures.jsonl`. Lookup responses are separate in `lookup/`; direction summaries are in `expansion/` and the graph files. Lookup commands have no standalone engine receipt; their files are checksummed as `agent_reported` provenance separately from the batch and graph receipts.

The immutable batch receipt is `provenance/runs/62670563b11e83427c86a74ea761238c.json`. The three graph receipt IDs in the table are in the same directory; `provenance/events.jsonl` binds the engine events to the receipts. Schema-v2 `provenance.json` records the version, exact queries, receipt IDs, errors and SHA-256 checksums (including `raw/`, both screening group files, original summaries, graphs and lookup responses). Validation checks artifact integrity, not the scientific claims.

| Artifact (relative to `D`, except the grid) | SHA-256 |
|---|---|
| `manifest.json` | `9fce063426c2bc213f5e876b45fbb52fee56b8d26f8d8694a4f535894d503a7d` |
| `batch-state.json` | `0908292059e96fa784d08b6b91eb53410e31f6ab0da673fb41d661c1e7658f5c` |
| `provenance.json` | `ca0da85a75b8b87f1d8772f776ba6e80124f0a2cea8e041242735b2d65013816` |
| `search-stats.txt` | `594f1cd1d1b4d7c2764b41f4f9ea53af0038c500b68014252e202fd5e569d06f` |
| `brief.json` | `5994a2a43adde7e1a61143bda3099a56ab27c64ef6c9734be9cb4c069cc8f2aa` |
| `lookup/rforge-paper.json` | `f030089f40747f42914449af0a20758efd41af5b0071dad71cc569d358e66f45` |
| `lookup/crossref-aelm.202400603.json` | `f5f37442fc1db39cd2e9a066e2963251535c28732f96e4b3275e663c2140e500` |
| [Committed `evidence-grid.csv`](evidence-grid.csv) | `4efcba5e5884fd80895b49355cad65d70d52c22069c90955bb315d20b9a19711` |

With `D` set, inspect `rforge --json brief "$D"`, run `rforge provenance validate "$D/provenance.json"` and compare `sha256sum "$D"/{manifest.json,batch-state.json,provenance.json,search-stats.txt}` with the table. Check the grid's required DOI rows and compare claim levels with their linked metadata. For a fresh run, retain its own summaries and receipts and build its own [schema-v2 index](https://github.com/TrebuchetDynamics/research-forge/blob/v0.2.4/internal/cli/provenance_command.go), with the manual screening and lookup entries marked `agent_reported`; never copy this run’s IDs, counts or hashes to a new snapshot.
