# bramwell-check

Zero-dependency, MIT-licensed apples-to-apples AI visibility report checker for local audits and CI workflows.

Interactive zero-upload browser version (free, enforced by `connect-src 'none'` and `form-action 'none'`): **https://bramwell.ai/check/**

## What it does

Given any two-period CSV or JSON AI visibility export (or separate Period A / Period B files), `bramwell-check`:

1. **Separates matched apples-to-apples cells** — compares only rows sharing identical `(question, engine, model, route)` across both periods.
2. **Isolates non-comparable drift** — flags rows where recorded model version or route metadata changed, plus prompts added or removed between snapshots.
3. **Computes a 95% paired sampling noise band** — uses the paired Agresti-Min interval over matched cells so small-sample fluctuations are not mistaken for real visibility drops.
4. **Cross-checks documented external answer-engine events** — flags overlaps with observed external engine/provider shifts (such as Perplexity API citation-count shifts, Google AI Mode citation-count drops, OpenAI API model retirements, and Gemini `gemini-flash-latest` resolutions) from [machinerelations.ai/index/engine-changes](https://machinerelations.ai/index/engine-changes). Index instrument switches are never included as external engine events.
5. **Outputs auditable reconciliation memos** — plain-text summary, structured JSON with input `SHA-256`, and client-ready Markdown memos stamped *Verified Calculation of Customer-Supplied Export*.

Runs 100% locally with zero runtime dependencies and zero outbound network requests.

## Quick start (CLI)

Requires Node.js 20+.

```bash
# Run on the built-in synthetic sample export
node bin/bramwell-check.mjs --sample

# Check a combined two-period CSV or JSON export
node bin/bramwell-check.mjs --file export.csv --markdown memo.md

# Compare separate Period A and Period B files and fail CI only on a confirmed >= 5 pt drop
node bin/bramwell-check.mjs --before week1.csv --after week2.csv --fail-on-real-drop 5

# Emit structured JSON with SHA-256 input digest
node bin/bramwell-check.mjs --file export.csv --json
```

## GitHub Action

Use directly in any workflow to post reconciliation memos to `$GITHUB_STEP_SUMMARY` and gate alerts on confirmed apples-to-apples drops:

```yaml
- name: Check AI visibility report for tracking drift
  uses: Bramwell-Inc/bramwell-check@main
  with:
    before: reports/week-1.csv
    after: reports/week-2.csv
    fail-on-real-drop: "5"
    markdown-out: reports/reconciliation-memo.md
```

## Programmatic API

```js
import { analyzeReportExport, generateClientMemoMarkdown } from "bramwell-check";

const result = analyzeReportExport({ beforeText, afterText });
console.log(result.verdictHeadline, result.matchedDeltaPts, result.noiseBand);
```

## Expected columns

Any CSV or JSON array (or object with `rows`, `data`, `results`, `observations`, `records`, or `items`) containing:

- **Period / date:** `period`, `date`, `snapshot_date`, `run_date`, `observed_at`, `week`, or `window` (optional when passing `--before` and `--after`)
- **Question / prompt:** `question`, `prompt`, `prompt_text`, `search_prompt`, or `query`
- **Answer engine:** `engine`, `answer_engine`, `ai_engine`, `platform`, or `provider`
- **Visibility outcome:** `mentioned`, `brand_mentioned`, `brand_present`, `visible`, `cited`, `domain_cited`, `link_citation`, or `rank`
- **Optional comparability metadata:** `model_version` / `model`, and `route` / `access_route`

## Verification & independence

- Browser checker (free, zero-upload): https://bramwell.ai/check/
- Cryptographic record verifier: https://bramwell.ai/verify/
- Public Engine & Route Change Log: https://machinerelations.ai/index/engine-changes
- Public Transparency Log: https://github.com/Bramwell-Inc/transparency-log
- Independence & conflicts disclosure: https://bramwell.ai/conflicts/

## License

MIT — Copyright (c) 2026 Bramwell, Inc.
