import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  SAMPLE_DRIFT_REPORT_CSV,
  VERIFIED_EXTERNAL_ENGINE_EVENTS,
  analyzeReportExport,
  computePairedNoiseBand,
  generateClientMemoMarkdown,
  sanitizeEngineOnlyEvents,
} from "../lib/report-checker.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const binPath = path.join(root, "bin/bramwell-check.mjs");

test("separates route/model drift, computes 95% noise band, and matches verified external engine events", () => {
  const result = analyzeReportExport({ combinedText: SAMPLE_DRIFT_REPORT_CSV });
  assert.equal(result.vendor, "generic");
  assert.equal(result.periodALabel, "2026-12-03");
  assert.equal(result.periodBLabel, "2026-12-15");
  assert.ok(result.rawDeltaPts < -25);
  assert.ok(
    result.matchedDeltaPts !== null && Math.abs(result.matchedDeltaPts) < Math.abs(result.rawDeltaPts),
  );
  assert.equal(result.driftAffectedCount, 3);
  assert.equal(result.panelTurnoverCount, 2);
  assert.equal(result.verdictLevel, "noise_dominant");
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
  assert.equal(result.realDropsCount, 1);
  assert.equal(result.verdictLevel, "real_change");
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
  assert.match(parsed.input_sha256, /^[a-f0-9]{64}$/);
  assert.equal(parsed.result.verdictLevel, "noise_dominant");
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
