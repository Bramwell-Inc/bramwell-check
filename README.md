# bramwell-check

Zero-dependency, MIT-licensed apples-to-apples AI visibility report checker for local audits and CI workflows (`v0.3.2`).

Interactive zero-upload browser version (free, enforced by `connect-src 'none'` and `form-action 'none'`): **https://bramwell.ai/check/**

## What it does

Given any two-period CSV or JSON AI visibility export (or separate Period A / Period B files), `bramwell-check`:

1. **Folds repeated runs order-independently** — aggregates every run of each `(question, engine, period)` cell so row ordering never flips verdicts or share rates.
2. **Separates matched apples-to-apples cells** — compares only cells sharing identical known `(question, engine, model, route)` across both periods. Missing or placeholder provenance (`""`, `unknown`, `n/a`, etc.) classifies as `provenance_unknown` and never counts as a strict match; runs mixing models or routes within a period classify as `route_or_model_drift`.
3. **Enforces metric honesty (F1)** —
   - **A missing mention is unknown (`null`), never `false`.** Blank, `null`, `undefined`, `"-"`, `"n/a"`, or `"unknown"` cells are excluded from denominators and flagged as `metric_unknown`.
   - **Citation and rank report strictly under their own names.** `cited`, `is_cited`, `brand_cited`, `citation_count`, `cited_urls`, `rank`, `position`, `avg_rank`, `mention_rank`, and `citation_rank` are never aliased or coerced into `mentioned`. Citation-only and rank-only exports report under `"citation"` and `"rank"` (with mention held); combined exports report mention as primary alongside separate citation share and rank summaries.
4. **Computes a 95% paired sampling noise band** — uses the paired Agresti-Min interval over single-run binary share cells and explicitly reports `Not estimated` for repeated-run or ordinal rank datasets.
5. **Cross-checks documented external answer-engine events** — flags overlaps with observed external engine/provider shifts (such as Perplexity API citation-count shifts, Google AI Mode citation-count drops, OpenAI API model retirements, and Gemini `gemini-flash-latest` resolutions) from [machinerelations.ai/index/engine-changes](https://machinerelations.ai/index/engine-changes). Index instrument switches are never included as external engine events.
6. **Outputs auditable reconciliation memos** — plain-text summary, structured JSON with input `SHA-256`, and client-ready Markdown memos stamped *Verified Calculation of Customer-Supplied Export*.

Runs 100% locally with zero runtime dependencies and **zero outbound network requests by default** (bundled verified `engine_only` snapshot updated through `2026-12-23`). Opt in with `--live-engine-events` when you want weekly CI or agency reporting workflows to pull Bramwell's latest cryptographically signed Engine & Route Change Log automatically.

## Quick start (CLI)

Requires Node.js 20+.

```bash
# Run offline on the built-in synthetic sample export (zero network calls)
node bin/bramwell-check.mjs --sample

# Check a combined two-period CSV or JSON export offline
node bin/bramwell-check.mjs --file export.csv --markdown memo.md

# Compare separate Period A and Period B files and fail CI only on an observed >= 5 pt drop
node bin/bramwell-check.mjs --before week1.csv --after week2.csv --fail-on-real-drop 5

# Opt in to fetch & Ed25519-verify the live canonical engine_only Change Log (weekly CI / agency runs)
node bin/bramwell-check.mjs --file export.csv --live-engine-events --markdown memo.md

# Emit structured JSON with SHA-256 input digest and engine_events_source status
node bin/bramwell-check.mjs --file export.csv --json
```

## Opt-in live signed Engine Change Log (`--live-engine-events`)

Answer-engine models and routes shift throughout the year — in weekly CI pipelines and 52x/year agency reporting cadences, waiting for a CLI release can miss a mid-week provider rollout (such as Claude `claude-sonnet-5-6` or Gemini `3.1 Flash-Lite`).

- **Strict zero-network default:** Without `--live-engine-events` (or `live-engine-events: "true"` in GitHub Actions), `bramwell-check` makes **zero outbound network requests** and uses the bundled offline `engine_only` snapshot (`engine_events_source: "bundled"`).
- **Opt-in live fetch + Ed25519 verification:** Passing `--live-engine-events` fetches the canonical `engine_only` log over HTTPS (default `https://bramwell.ai/api/engine-changes/?scope=engine_only` with fallback `https://machinerelations.ai/api/mri/v2/engine-changes?scope=engine_only`, 8s timeout), strictly strips any `instrument_events` or `customer_report_applicable: false` entries, and verifies any Ed25519 JWS signature using Node's built-in `node:crypto` against `https://bramwell.ai/.well-known/jwks.json` (or `--jwks-file <path>`).
- **Transparent provenance:** JSON (`engine_events_source`) and Markdown outputs explicitly report `"live_verified"`, `"live_unverified"`, `"bundled_fallback"`, `"bundled"`, or `"local_file"`.
- **Graceful CI fallback:** On transient network failures, timeouts, or invalid signatures, `bramwell-check` warns on `stderr` and falls back to the bundled offline snapshot so customer CI builds never break unexpectedly. Pass `--strict-live` to fail the command if live fetch/verification cannot complete.
- **Custom endpoints:** Override the feed URL with `--engine-events-url <url>` (only active when `--live-engine-events` is set) or pass `--jwks-file <path>` for pinned local key verification.

## GitHub Action

Use directly in any workflow to post reconciliation memos to `$GITHUB_STEP_SUMMARY` and gate alerts on observed apples-to-apples drops:

```yaml
- name: Check AI visibility report
  uses: Bramwell-Inc/bramwell-check@v0.3.2
  with:
    before: reports/week-1.csv
    after: reports/week-2.csv
    fail-on-real-drop: "5"
    markdown-out: reports/reconciliation-memo.md
    # Optional: opt in for weekly CI / agency reporting (default is "false" / zero network)
    live-engine-events: "true"
```

## Programmatic API

```js
import { analyzeReportExport, generateClientMemoMarkdown } from "bramwell-check";

const result = analyzeReportExport({ beforeText, afterText });
console.log(result.primaryMetric, result.verdictHeadline, result.metrics, result.noiseBand);
```

## Expected columns

Any CSV or JSON array (or object with `rows`, `data`, `results`, `observations`, `records`, or `items`) containing:

- **Period / date:** `period`, `date`, `snapshot_date`, `run_date`, `observed_at`, `week`, or `window` (optional when passing `--before` and `--after`)
- **Question / prompt:** `question`, `prompt`, `prompt_text`, `search_prompt`, or `query`
- **Answer engine:** `engine`, `answer_engine`, `ai_engine`, `platform`, or `provider`
- **Metric channels (tracked separately, never conflated):**
  - **Mention:** `mentioned`, `brand_mentioned`, `brand_present`, `brand_visible`, `visible`, `appears`
  - **Citation:** `cited`, `is_cited`, `brand_cited`, `domain_cited`, `link_citation`, `citation_count`, `cited_urls`
  - **Rank:** `rank`, `position`, `avg_rank`, `mention_rank`, `citation_rank`
- **Comparability metadata:** `model_version` / `model`, and `route` / `access_route`

## Verification & independence

- Browser checker (free, zero-upload): https://bramwell.ai/check/
- Cryptographic record verifier: https://bramwell.ai/verify/
- Public Engine & Route Change Log: https://machinerelations.ai/index/engine-changes
- Public Transparency Log: https://github.com/Bramwell-Inc/transparency-log
- Independence & conflicts disclosure: https://bramwell.ai/conflicts/

## License

MIT — Copyright (c) 2026 Bramwell, Inc.
