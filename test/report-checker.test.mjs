import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  REPORT_CHECKER_VERSION,
  SAMPLE_DRIFT_REPORT_CSV,
  VERIFIED_EXTERNAL_ENGINE_EVENTS,
  analyzeReportExport,
  computePairedNoiseBand,
  generateClientMemoMarkdown,
  sanitizeEngineOnlyEvents,
} from "../lib/report-checker.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const binPath = path.join(root, "bin/bramwell-check.mjs");

const run = (prompt, mentioned, extra = {}) => ({
  search_prompt: prompt,
  ai_engine: "ChatGPT",
  model: "gpt-4o",
  route: "api",
  brand_present: mentioned,
  ...extra,
});
const analyzeRuns = (before, after) =>
  analyzeReportExport({ beforeText: JSON.stringify(before), afterText: JSON.stringify(after) });

test("separates route/model drift, computes 95% noise band, and matches verified external engine events", () => {
  const result = analyzeReportExport({ combinedText: SAMPLE_DRIFT_REPORT_CSV });
  assert.equal(result.checkerVersion, "0.3.0");
  assert.equal(result.vendor, "generic");
  assert.equal(result.primaryMetric, "mention");
  assert.deepEqual(result.availableMetrics, ["mention", "citation"]);
  assert.equal(result.periodALabel, "2026-12-03");
  assert.equal(result.periodBLabel, "2026-12-15");
  assert.ok(result.rawDeltaPts < -25);
  assert.ok(
    result.matchedDeltaPts !== null && Math.abs(result.matchedDeltaPts) < Math.abs(result.rawDeltaPts),
  );
  assert.equal(result.driftAffectedCount, 3);
  assert.equal(result.panelTurnoverCount, 2);
  assert.equal(result.verdictLevel, "mixed");
  assert.equal(
    result.verdictHeadline,
    "The headline moved -41.6 pts; the 8 strictly matched cells moved -12.5 pts.",
  );
  assert.equal(result.noiseBand.withinNoiseBand, true);
  assert.ok(
    result.matchedEngineEvents.some((e) => e.date === "2026-12-11" && e.engine === "ChatGPT"),
  );
  assert.equal(
    result.matchedEngineEvents.some((e) => e.date === "2026-12-12"),
    false,
  );

  const memo = generateClientMemoMarkdown(result, "deadbeef");
  assert.ok(memo.includes("Verified Calculation of Customer-Supplied Export"));
  assert.ok(memo.includes("95% Sampling Noise Band"));
  assert.equal(memo.includes("2026-12-12"), false);
});

test("handles split before/after JSON exports", () => {
  const before = JSON.stringify([
    { search_prompt: "Best CRM for startups", ai_engine: "ChatGPT", model: "gpt-4o", route: "api", brand_present: true },
    { search_prompt: "Best CRM for fintech", ai_engine: "Perplexity", model: "sonar", route: "api", brand_present: true },
  ]);
  const after = JSON.stringify([
    { search_prompt: "Best CRM for startups", ai_engine: "ChatGPT", model: "gpt-4o", route: "api", brand_present: false },
    { search_prompt: "Best CRM for fintech", ai_engine: "Perplexity", model: "sonar", route: "api", brand_present: true },
  ]);
  const result = analyzeReportExport({ beforeText: before, afterText: after });
  assert.equal(result.matchedCount, 2);
  assert.equal(result.comparableCoveragePct, 100);
  assert.equal(result.observedDropsCount, 1);
  assert.equal(result.verdictLevel, "observed_change");
});

test("48-row repeated-run export (66.7% -> 33.3%) is strictly order-independent", () => {
  const before = [];
  const after = [];
  for (let i = 1; i <= 16; i += 1) {
    const prompt = `Enterprise AI governance question ${String(i).padStart(2, "0")}`;
    before.push(run(prompt, true), run(prompt, true), run(prompt, false));
    after.push(run(prompt, false), run(prompt, false), run(prompt, true));
  }
  assert.equal(before.length, 48);
  assert.equal(after.length, 48);

  const forward = analyzeRuns(before, after);
  const reversed = analyzeRuns([...before].reverse(), [...after].reverse());
  assert.deepEqual(reversed, forward);

  assert.equal(forward.rawRateA, 66.7);
  assert.equal(forward.rawRateB, 33.3);
  assert.equal(forward.rawDeltaPts, -33.4);
  assert.equal(forward.matchedCount, 16);
  assert.equal(forward.matchedRateA, 66.7);
  assert.equal(forward.matchedRateB, 33.3);
  assert.equal(forward.matchedDeltaPts, -33.4);
  assert.equal(forward.observedDropsCount, 16);
  assert.equal(forward.repeatedCellCount, 16);
  assert.equal(forward.verdictLevel, "observed_change");
  assert.notEqual(forward.matchedDeltaPts, 100);
  assert.notEqual(forward.matchedDeltaPts, -100);
});

test("calls a zero-exclusion gap with unchanged cells a different mix of runs", () => {
  const runs = (prompt, mentioned, n) => Array.from({ length: n }, () => run(prompt, mentioned));
  const before = [...runs("Question A", true, 9), ...runs("Question B", false, 1)];
  const after = [...runs("Question A", true, 1), ...runs("Question B", false, 9)];
  const result = analyzeRuns(before, after);
  assert.equal(result.rawRateA, 90);
  assert.equal(result.rawRateB, 10);
  assert.equal(result.rawDeltaPts, -80);
  assert.equal(result.matchedRateA, 50);
  assert.equal(result.matchedRateB, 50);
  assert.equal(result.matchedDeltaPts, 0);
  assert.equal(result.verdictLevel, "run_mix");
  assert.equal(
    result.verdictHeadline,
    "Every matched cell kept its mention share; the headline's -80 pts is a different mix of runs, not engine or brand movement.",
  );
});

test("keeps unknown provenance and mixed-model runs out of strict matches", () => {
  const bare = (prompt, mentioned) => ({ search_prompt: prompt, ai_engine: "ChatGPT", brand_present: mentioned });
  const missing = analyzeRuns([bare("Best CRM", true)], [bare("Best CRM", false)]);
  assert.equal(missing.matchedCount, 0);
  assert.equal(missing.provenanceUnknownCount, 1);
  assert.equal(missing.rows[0].category, "provenance_unknown");

  const mixed = [run("Best CRM", true), run("Best CRM", false, { model: "gpt-4o-mini" })];
  const driftRes = analyzeRuns(mixed, mixed);
  assert.equal(driftRes.matchedCount, 0);
  assert.equal(driftRes.driftAffectedCount, 1);
  assert.equal(driftRes.rows[0].category, "route_or_model_drift");
});

test("F1a: missing/blank/null/placeholder mention cells stay unknown (null), never false", () => {
  const beforeMissing = [
    run("Question 1", ""),
    run("Question 2", null),
    run("Question 3", "-"),
    run("Question 4", "n/a"),
    run("Question 5", "unknown"),
    { search_prompt: "Question 6", ai_engine: "ChatGPT", model: "gpt-4o", route: "api" },
  ];
  const afterTrue = [
    run("Question 1", true),
    run("Question 2", true),
    run("Question 3", true),
    run("Question 4", true),
    run("Question 5", true),
    run("Question 6", true),
  ];
  const res = analyzeRuns(beforeMissing, afterTrue);
  assert.equal(res.rawRateA, null);
  assert.equal(res.rawRateB, 100);
  assert.equal(res.rawDeltaPts, null);
  assert.equal(res.matchedCount, 0);
  assert.equal(res.matchedDeltaPts, null);
  assert.equal(res.metricUnknownCount, 6);
  assert.equal(res.mentionUnknownCount, 6);
  assert.equal(res.verdictLevel, "insufficient_overlap");
  assert.ok(res.rows.every((r) => r.category === "metric_unknown"));

  const partial = analyzeRuns(
    [run("A", true), run("B", true), run("C", false), run("D", "")],
    [run("A", true), run("B", false), run("C", false), run("D", true)],
  );
  assert.equal(partial.rawRateA, 66.7);
  assert.equal(partial.matchedCount, 3);
  assert.equal(partial.metricUnknownCount, 1);
  assert.equal(partial.matchedDeltaPts, -33.4);
});

test("F1b: citation-only exports report under citation and never alias into mention", () => {
  const csv = [
    "period,question,engine,model_version,route,cited",
    "2026-12-01,Q1,ChatGPT,gpt-4o,api,false",
    "2026-12-01,Q2,ChatGPT,gpt-4o,api,false",
    "2026-12-01,Q3,ChatGPT,gpt-4o,api,false",
    "2026-12-01,Q4,ChatGPT,gpt-4o,api,false",
    "2026-12-15,Q1,ChatGPT,gpt-4o,api,true",
    "2026-12-15,Q2,ChatGPT,gpt-4o,api,true",
    "2026-12-15,Q3,ChatGPT,gpt-4o,api,true",
    "2026-12-15,Q4,ChatGPT,gpt-4o,api,true",
  ].join("\n");
  const result = analyzeReportExport({ combinedText: csv });
  assert.equal(result.primaryMetric, "citation");
  assert.equal(result.metrics.mention.present, false);
  assert.equal(result.metrics.mention.rawRateA, null);
  assert.equal(result.metrics.citation.matchedDeltaPts, 100);
  assert.ok(result.rows.every((r) => r.periodAMentions === null && r.periodBMentions === null));
  assert.match(result.verdictHeadline, /citation/i);
  const memo = generateClientMemoMarkdown(result, "deadbeef");
  assert.ok(memo.includes("Cited 0/1"));
  assert.equal(memo.includes("Mentioned 0/1"), false);
});

test("F1c: rank-only exports report under rank and never coerce into boolean mention", () => {
  const blankToOneCsv = [
    "period,question,engine,model,route,rank",
    "2026-12-01,Q1,ChatGPT,gpt-4o,api,",
    "2026-12-01,Q2,ChatGPT,gpt-4o,api,",
    "2026-12-15,Q1,ChatGPT,gpt-4o,api,1",
    "2026-12-15,Q2,ChatGPT,gpt-4o,api,1",
  ].join("\n");
  const blankRes = analyzeReportExport({ combinedText: blankToOneCsv });
  assert.equal(blankRes.primaryMetric, "rank");
  assert.equal(blankRes.metrics.mention.present, false);
  assert.equal(blankRes.rawRateA, null);
  assert.equal(blankRes.matchedDeltaPts, null);
  assert.equal(blankRes.matchedCount, 0);
  assert.equal(blankRes.metricUnknownCount, 2);
  assert.equal(blankRes.verdictLevel, "insufficient_overlap");

  const numericRankCsv = [
    "period,question,engine,model,route,mention_rank",
    "2026-12-01,Q1,ChatGPT,gpt-4o,api,4",
    "2026-12-01,Q2,ChatGPT,gpt-4o,api,6",
    "2026-12-15,Q1,ChatGPT,gpt-4o,api,2",
    "2026-12-15,Q2,ChatGPT,gpt-4o,api,2",
  ].join("\n");
  const numRes = analyzeReportExport({ combinedText: numericRankCsv });
  assert.equal(numRes.primaryMetric, "rank");
  assert.equal(numRes.metrics.mention.present, false);
  assert.equal(numRes.metrics.rank.matchedMeanA, 5);
  assert.equal(numRes.metrics.rank.matchedMeanB, 2);
  assert.equal(numRes.metrics.rank.matchedMeanDelta, -3);
  assert.equal(numRes.observedGainsCount, 2);
});

test("F1d: combined exports report mention, citation, and rank separately under their own names", () => {
  const csv = [
    "period,question,engine,model,route,mentioned,cited,rank",
    "2026-12-01,Q1,ChatGPT,gpt-4o,api,false,false,4",
    "2026-12-01,Q2,ChatGPT,gpt-4o,api,false,false,4",
    "2026-12-15,Q1,ChatGPT,gpt-4o,api,false,true,1",
    "2026-12-15,Q2,ChatGPT,gpt-4o,api,false,true,1",
  ].join("\n");
  const result = analyzeReportExport({ combinedText: csv });
  assert.equal(result.primaryMetric, "mention");
  assert.deepEqual(result.availableMetrics, ["mention", "citation", "rank"]);
  assert.equal(result.matchedDeltaPts, 0);
  assert.equal(result.metrics.citation.matchedDeltaPts, 100);
  assert.equal(result.metrics.rank.matchedMeanDelta, -3);

  const dir = mkdtempSync(path.join(tmpdir(), "bw-check-f1-"));
  const csvPath = path.join(dir, "combined.csv");
  writeFileSync(csvPath, csv);
  const env = { ...process.env };
  delete env.GITHUB_STEP_SUMMARY;
  delete env.NODE_TEST_CONTEXT;
  const cli = spawnSync(process.execPath, [binPath, "--file", csvPath], { encoding: "utf8", env });
  assert.equal(cli.status, 0, cli.stderr);
  assert.ok(cli.stdout.includes("Citation share (separate):"), cli.stdout);
  assert.ok(cli.stdout.includes("Rank (separate, lower=better):"), cli.stdout);
});

test("noise band separates small noisy swings from large decisive swings", () => {
  const small = computePairedNoiseBand(7, 1, 0, -14.3);
  assert.equal(small.withinNoiseBand, true);

  const large = computePairedNoiseBand(100, 20, 1, -19.0);
  assert.equal(large.withinNoiseBand, false);
});

test("external engine events strictly exclude 2026-12-12 and instrument_events", () => {
  assert.equal(
    VERIFIED_EXTERNAL_ENGINE_EVENTS.some((e) => e.date === "2026-12-12" || e.endDate === "2026-12-12"),
    false,
  );
  const cleaned = sanitizeEngineOnlyEvents([
    { id: "dec12", date: "2026-12-12", engine: "ChatGPT", title: "Index switch" },
    { id: "inst", date: "2026-11-01", engine: "ChatGPT", scope: "instrument", title: "Collector" },
    { id: "dec11", date: "2026-12-11", engine: "ChatGPT", scope: "engine_only", title: "OpenAI API retirement" },
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].id, "dec11");
});

test("CLI runs --sample --json cleanly with exit code 0", () => {
  const output = execFileSync(process.execPath, [binPath, "--sample", "--json"], {
    encoding: "utf8",
  });
  const parsed = JSON.parse(output);
  assert.equal(parsed.verification_class, "Verified Calculation of Customer-Supplied Export");
  assert.equal(parsed.checker_version, REPORT_CHECKER_VERSION);
  assert.match(parsed.input_sha256, /^[a-f0-9]{64}$/);
  assert.equal(parsed.result.verdictLevel, "mixed");
});

test("public repo files contain zero vendor collection claims, zero Stripe links, and zero Dec 12 false claims", () => {
  for (const rel of ["README.md", "action.yml", "bin/bramwell-check.mjs", "lib/report-checker.mjs"]) {
    const text = readFileSync(path.join(root, rel), "utf8");
    assert.equal(text.includes("buy.stripe.com"), false, `${rel} contains buy.stripe.com`);
    assert.equal(text.includes("$49"), false, `${rel} contains $49`);
    assert.equal(/TechRadar/i.test(text), false, `${rel} mentions TechRadar`);
    assert.equal(
      /\b(?:Peec|Profound|Otterly|Conductor)\b[^.\n]{0,80}\b(?:collects?|scrapes?|uses?\s+(?:the\s+)?(?:api|app|web|browser)|switches?\s+(?:between|from))/i.test(
        text,
      ),
      false,
      `${rel} makes a claim about how a named vendor collects data`,
    );
  }
});
