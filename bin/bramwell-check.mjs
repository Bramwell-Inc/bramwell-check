#!/usr/bin/env node
/**
 * bramwell-check CLI — Zero-dependency apples-to-apples AI visibility report checker.
 *
 * Runs locally or in GitHub Actions with zero network calls by default.
 *
 * Usage:
 *   bramwell-check --file export.csv [--fail-on-real-drop 5] [--json] [--markdown out.md]
 *   bramwell-check --before w1.csv --after w2.csv [--fail-on-real-drop 5]
 *   bramwell-check --sample
 */

import { createHash } from "node:crypto";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import {
  REPORT_CHECKER_VERSION,
  SAMPLE_DRIFT_REPORT_CSV,
  analyzeReportExport,
  generateClientMemoMarkdown,
  sanitizeEngineOnlyEvents,
} from "../lib/report-checker.mjs";

function argValue(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return null;
  return process.argv[idx + 1] ?? null;
}

function hasFlag(flag) {
  return process.argv.includes(flag);
}

if (hasFlag("--version") || hasFlag("-v")) {
  console.log(`bramwell-check v${REPORT_CHECKER_VERSION}`);
  process.exit(0);
}

if (hasFlag("--help") || hasFlag("-h")) {
  console.log(`bramwell-check v${REPORT_CHECKER_VERSION} — Zero-dependency AI visibility report checker

Usage:
  bramwell-check --file <export.csv|json> [options]
  bramwell-check --before <period-a.csv|json> --after <period-b.csv|json> [options]
  bramwell-check --sample [options]

Options:
  --file <path>              Combined two-period CSV or JSON export
  --before <path>            Period A (before) CSV or JSON export
  --after <path>             Period B (after) CSV or JSON export
  --sample                   Run on the built-in synthetic sample export
  --engine-events <path>     Optional local JSON file containing external engine_events
  --fail-on-real-drop <pts>  Exit 1 if matched apples-to-apples drop >= threshold (pts)
  --json                     Print structured JSON output
  --markdown <path>          Write reconciliation memo Markdown to file
  --version, -v              Print checker version
  --help, -h                 Print this help message

Browser version (zero-upload): https://bramwell.ai/check/
Engine Change Log:             https://machinerelations.ai/index/engine-changes
`);
  process.exit(0);
}

const file = argValue("--file");
const beforeFile = argValue("--before");
const afterFile = argValue("--after");
const engineEventsFile = argValue("--engine-events");
const useSample = hasFlag("--sample");
const asJson = hasFlag("--json");
const markdownOut = argValue("--markdown");
const failDropRaw = argValue("--fail-on-real-drop");
const failDropThreshold = failDropRaw !== null ? Number(failDropRaw) : null;

if (!file && !(beforeFile && afterFile) && !useSample) {
  console.error(
    "Usage: bramwell-check --file <export.csv|json> | --before <a.csv> --after <b.csv> | --sample [--fail-on-real-drop 5] [--json] [--markdown memo.md]",
  );
  process.exit(2);
}

let combinedText = "";
let beforeText = "";
let afterText = "";

if (useSample) {
  combinedText = SAMPLE_DRIFT_REPORT_CSV;
} else if (beforeFile && afterFile) {
  beforeText = readFileSync(beforeFile, "utf8");
  afterText = readFileSync(afterFile, "utf8");
} else if (file) {
  combinedText = readFileSync(file, "utf8");
}

let customEngineEvents;
if (engineEventsFile) {
  const parsed = JSON.parse(readFileSync(engineEventsFile, "utf8"));
  customEngineEvents = sanitizeEngineOnlyEvents(
    Array.isArray(parsed) ? parsed : parsed.engine_events,
  );
}

const rawForHash = beforeText && afterText ? `${beforeText}\n---\n${afterText}` : combinedText;
const inputSha256 = createHash("sha256").update(rawForHash, "utf8").digest("hex");

const result = analyzeReportExport({
  combinedText,
  beforeText,
  afterText,
  ...(customEngineEvents ? { engineEvents: customEngineEvents } : {}),
});
const memo = generateClientMemoMarkdown(result, inputSha256);

if (markdownOut) {
  writeFileSync(markdownOut, memo, "utf8");
}

if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${memo}\n`, "utf8");
}

if (asJson) {
  console.log(
    JSON.stringify(
      {
        verification_class: "Verified Calculation of Customer-Supplied Export",
        checker_version: REPORT_CHECKER_VERSION,
        input_sha256: inputSha256,
        result,
      },
      null,
      2,
    ),
  );
} else {
  const sign = (n) => (n === null ? "n/a" : `${n > 0 ? "+" : ""}${n} pts`);
  console.log(
    `bramwell-check v${REPORT_CHECKER_VERSION} — ${result.vendor.toUpperCase()} (${result.periodALabel} -> ${result.periodBLabel})`,
  );
  console.log(`Verdict: ${result.verdictHeadline}`);
  console.log(
    `  Raw headline delta:       ${sign(result.rawDeltaPts)} (${result.rawRateA}% -> ${result.rawRateB}%)`,
  );
  console.log(
    `  Matched apples-to-apples: ${sign(result.matchedDeltaPts)} (${result.matchedRateA ?? "n/a"}% -> ${result.matchedRateB ?? "n/a"}%)`,
  );
  console.log(
    `  95% sampling noise band:  ${
      result.noiseBand.halfWidthPts !== null
        ? `+/-${result.noiseBand.halfWidthPts.toFixed(1)} pts (${result.noiseBand.withinNoiseBand ? "inside" : "outside"} band)`
        : "n/a"
    }`,
  );
  console.log(
    `  Comparable coverage:      ${result.comparableCoveragePct}% (${result.matchedCount} matched, ${result.driftAffectedCount} route/model drift, ${result.panelTurnoverCount} swaps)`,
  );
  if (result.matchedEngineEvents.length > 0) {
    console.log(
      `  External engine events:   ${result.matchedEngineEvents
        .map((e) => `${e.date} ${e.engine} (${e.title})`)
        .join("; ")}`,
    );
  }
  console.log(`  Input SHA-256:            ${inputSha256}`);
}

if (
  failDropThreshold !== null &&
  !Number.isNaN(failDropThreshold) &&
  result.matchedDeltaPts !== null &&
  result.matchedDeltaPts <= -Math.abs(failDropThreshold)
) {
  console.error(
    `FAIL: Observed apples-to-apples drop (${result.matchedDeltaPts} pts) exceeded threshold (-${Math.abs(failDropThreshold)} pts).`,
  );
  process.exit(1);
}
