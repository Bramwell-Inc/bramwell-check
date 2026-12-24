#!/usr/bin/env node
/**
 * bramwell-check CLI — Zero-dependency apples-to-apples AI visibility report checker.
 *
 * Runs locally or in GitHub Actions with zero network calls by default.
 * Pass --live-engine-events to opt in to fetching and verifying Bramwell's
 * live signed engine_only Engine & Route Change Log over HTTPS.
 *
 * Usage:
 *   bramwell-check --file export.csv [--fail-on-real-drop 5] [--json] [--markdown out.md]
 *   bramwell-check --before w1.csv --after w2.csv [--live-engine-events] [--fail-on-real-drop 5]
 *   bramwell-check --sample
 */

import { createHash } from "node:crypto";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import {
  BUNDLED_ENGINE_EVENTS_AS_OF,
  REPORT_CHECKER_VERSION,
  SAMPLE_DRIFT_REPORT_CSV,
  VERIFIED_EXTERNAL_ENGINE_EVENTS,
  analyzeReportExport,
  generateClientMemoMarkdown,
  sanitizeEngineOnlyEvents,
} from "../lib/report-checker.mjs";

function argValue(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return null;
  const next = process.argv[idx + 1];
  if (next === undefined || next.startsWith("--")) return null;
  return next;
}

function hasFlag(flag) {
  return process.argv.includes(flag);
}

async function main() {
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
  --live-engine-events       Opt in to fetch & Ed25519-verify the live signed engine_only Change Log
  --engine-events-url <url>  Optional override URL for --live-engine-events
  --jwks-file <path>         Optional local JWKS JSON file for Ed25519 signature verification
  --jwks-url <url>           Optional JWKS URL override (default https://bramwell.ai/.well-known/jwks.json)
  --strict-live              Fail (exit 1) if --live-engine-events cannot fetch/verify live events
  --live-timeout-ms <ms>     Fetch timeout in milliseconds for --live-engine-events (default 8000)
  --fail-on-real-drop <pts>  Exit 1 if matched apples-to-apples drop >= threshold (pts)
  --json                     Print structured JSON output
  --markdown <path>          Write reconciliation memo Markdown to file
  --version, -v              Print checker version
  --help, -h                 Print this help message

Default mode makes ZERO outbound network requests (bundled snapshot as of ${BUNDLED_ENGINE_EVENTS_AS_OF}).
Browser version (zero-upload): https://bramwell.ai/check/
Engine Change Log:             https://machinerelations.ai/index/engine-changes
`);
    process.exit(0);
  }

  const file = argValue("--file");
  const beforeFile = argValue("--before");
  const afterFile = argValue("--after");
  const engineEventsFile = argValue("--engine-events");
  const liveEngineEvents = hasFlag("--live-engine-events");
  const engineEventsUrl = argValue("--engine-events-url");
  const jwksFile = argValue("--jwks-file");
  const jwksUrl = argValue("--jwks-url");
  const strictLive = hasFlag("--strict-live");
  const liveTimeoutRaw = argValue("--live-timeout-ms");
  const useSample = hasFlag("--sample");
  const asJson = hasFlag("--json");
  const markdownOut = argValue("--markdown");
  const failDropRaw = argValue("--fail-on-real-drop");
  const failDropThreshold = failDropRaw !== null ? Number(failDropRaw) : null;

  if (!file && !(beforeFile && afterFile) && !useSample) {
    console.error(
      "Usage: bramwell-check --file <export.csv|json> | --before <a.csv> --after <b.csv> | --sample [--live-engine-events] [--fail-on-real-drop 5] [--json] [--markdown memo.md]",
    );
    process.exit(2);
  }

  if (engineEventsFile && liveEngineEvents) {
    console.error("Error: Cannot combine --engine-events <path> and --live-engine-events.");
    process.exit(2);
  }

  if (strictLive && !liveEngineEvents) {
    console.error("Error: --strict-live requires --live-engine-events.");
    process.exit(2);
  }

  let liveTimeoutMs;
  if (liveTimeoutRaw !== null) {
    const parsedTimeout = Number(liveTimeoutRaw);
    if (!Number.isFinite(parsedTimeout) || parsedTimeout <= 0) {
      console.error(`Error: Invalid --live-timeout-ms value: ${liveTimeoutRaw}`);
      process.exit(2);
    }
    liveTimeoutMs = parsedTimeout;
  }

  if (engineEventsUrl && !liveEngineEvents) {
    console.error(
      "Warning: --engine-events-url ignored because --live-engine-events was not passed (zero-network default preserved).",
    );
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
  let engineEventsSource = "bundled";
  let engineEventsMeta = {
    source: "bundled",
    as_of_date: BUNDLED_ENGINE_EVENTS_AS_OF,
    change_log_id: null,
    endpoint_url: null,
    verified: false,
    signature_kid: null,
    event_count: VERIFIED_EXTERNAL_ENGINE_EVENTS.length,
    warning: null,
  };

  if (engineEventsFile) {
    const parsed = JSON.parse(readFileSync(engineEventsFile, "utf8"));
    customEngineEvents = sanitizeEngineOnlyEvents(
      Array.isArray(parsed) ? parsed : parsed.engine_events,
    );
    engineEventsSource = "local_file";
    engineEventsMeta = {
      source: "local_file",
      as_of_date: !Array.isArray(parsed) && typeof parsed?.as_of_date === "string" ? parsed.as_of_date : null,
      change_log_id:
        !Array.isArray(parsed) && typeof parsed?.change_log_id === "string" ? parsed.change_log_id : null,
      endpoint_url: null,
      verified: false,
      signature_kid: null,
      event_count: customEngineEvents.length,
      warning: null,
    };
  } else if (liveEngineEvents) {
    const { fetchLiveEngineEvents } = await import("../lib/live-engine-events.mjs");
    const live = await fetchLiveEngineEvents({
      ...(engineEventsUrl ? { url: engineEventsUrl } : {}),
      ...(jwksFile ? { jwksFile } : {}),
      ...(jwksUrl ? { jwksUrl } : {}),
      ...(liveTimeoutMs !== undefined ? { timeoutMs: liveTimeoutMs } : {}),
    });

    if (live.warning) {
      console.error(`Warning: ${live.warning}`);
    }

    if (strictLive && live.source === "bundled_fallback") {
      console.error(
        "FAIL: --strict-live is enabled and live engine events could not be fetched/verified.",
      );
      process.exit(1);
    }

    customEngineEvents = live.events;
    engineEventsSource = live.source;
    engineEventsMeta = {
      source: live.source,
      as_of_date: live.asOfDate,
      change_log_id: live.changeLogId,
      endpoint_url: live.endpointUrl,
      verified: live.verified,
      signature_kid: live.signatureKid,
      event_count: live.events.length,
      warning: live.warning,
    };
  }

  const rawForHash = beforeText && afterText ? `${beforeText}\n---\n${afterText}` : combinedText;
  const inputSha256 = createHash("sha256").update(rawForHash, "utf8").digest("hex");

  const result = analyzeReportExport({
    combinedText,
    beforeText,
    afterText,
    ...(customEngineEvents ? { engineEvents: customEngineEvents } : {}),
  });
  const memo = generateClientMemoMarkdown(result, inputSha256, {
    engineLogVersion: engineEventsMeta.change_log_id,
    engineEventsSource,
    engineEventsAsOf: engineEventsMeta.as_of_date,
    signatureKid: engineEventsMeta.signature_kid,
  });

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
          engine_events_source: engineEventsSource,
          engine_events_meta: engineEventsMeta,
          input_sha256: inputSha256,
          result,
        },
        null,
        2,
      ),
    );
  } else {
    const sign = (n) => (n === null ? "n/a" : `${n > 0 ? "+" : ""}${n} pts`);
    const signPos = (n) => (n === null ? "n/a" : `${n > 0 ? "+" : ""}${n} pos`);
    const rate = (n) => (n === null ? "unknown" : `${n}%`);
    const rank = (n) => (n === null ? "unknown" : `#${n}`);
    const metricName =
      result.primaryMetric === "citation"
        ? "citation share (mention column absent — mention held)"
        : result.primaryMetric === "rank"
          ? "rank (lower is better; mention column absent — mention held)"
          : "mention share";

    console.log(
      `bramwell-check v${REPORT_CHECKER_VERSION} — ${result.vendor.toUpperCase()} (${result.periodALabel} -> ${result.periodBLabel})`,
    );
    console.log(`Metric:  ${metricName}`);
    console.log(`Verdict: ${result.verdictHeadline}`);
    console.log(`  ${result.verdictDetail}`);
    if (result.primaryMetric === "rank") {
      const r = result.metrics.rank;
      console.log(
        `  Raw headline mean rank:   ${signPos(r.rawMeanDelta)} (${rank(r.rawMeanA)} -> ${rank(r.rawMeanB)}; median ${rank(r.rawMedianA)} -> ${rank(r.rawMedianB)})`,
      );
      console.log(
        `  Matched apples-to-apples: ${signPos(r.matchedMeanDelta)} (${rank(r.matchedMeanA)} -> ${rank(r.matchedMeanB)}; median ${rank(r.matchedMedianA)} -> ${rank(r.matchedMedianB)})`,
      );
    } else {
      const label = result.primaryMetric === "citation" ? "citation" : "headline";
      console.log(
        `  Raw ${label} delta:       ${sign(result.rawDeltaPts)} (${rate(result.rawRateA)} -> ${rate(result.rawRateB)})`,
      );
      console.log(
        `  Matched apples-to-apples: ${sign(result.matchedDeltaPts)} (${rate(result.matchedRateA)} -> ${rate(result.matchedRateB)})`,
      );
    }
    if (result.primaryMetric !== "citation" && result.metrics.citation.present) {
      const c = result.metrics.citation;
      console.log(
        `  Citation share (separate): raw ${sign(c.rawDeltaPts)} (${rate(c.rawRateA)} -> ${rate(c.rawRateB)}); matched ${sign(c.matchedDeltaPts)} (${rate(c.matchedRateA)} -> ${rate(c.matchedRateB)}, n=${c.matchedCount})`,
      );
    }
    if (result.primaryMetric !== "rank" && result.metrics.rank.present) {
      const r = result.metrics.rank;
      console.log(
        `  Rank (separate, lower=better): raw ${signPos(r.rawMeanDelta)} (${rank(r.rawMeanA)} -> ${rank(r.rawMeanB)}); matched ${signPos(r.matchedMeanDelta)} (${rank(r.matchedMeanA)} -> ${rank(r.matchedMeanB)}, n=${r.matchedCount})`,
      );
    }
    console.log(
      `  95% sampling noise band:  ${
        result.noiseBand.halfWidthPts !== null
          ? `+/-${result.noiseBand.halfWidthPts.toFixed(1)} pts (${result.noiseBand.withinNoiseBand ? "inside" : "outside"} band)`
          : `n/a (${result.noiseBand.summary})`
      }`,
    );
    console.log(
      `  Comparable coverage:      ${result.comparableCoveragePct}% (${result.matchedCount} matched, ${result.driftAffectedCount} route/model drift, ${result.provenanceUnknownCount} unknown provenance, ${result.metricUnknownCount} unknown metric, ${result.panelTurnoverCount} swaps)`,
    );
    if (result.repeatedCellCount > 0) {
      const repeatedMetric =
        result.primaryMetric === "citation"
          ? "citation share"
          : result.primaryMetric === "rank"
            ? "mean rank"
            : "mention share";
      console.log(
        `  Cells with repeated runs: ${result.repeatedCellCount} (${repeatedMetric} across all runs)`,
      );
    }
    if (result.matchedEngineEvents.length > 0) {
      console.log(
        `  External engine events:   ${result.matchedEngineEvents
          .map((e) => `${e.date} ${e.engine} (${e.title})`)
          .join("; ")}`,
      );
    }
    const sourceDetail = engineEventsMeta.change_log_id
      ? `${engineEventsSource} (${engineEventsMeta.change_log_id})`
      : engineEventsMeta.as_of_date
        ? `${engineEventsSource} (snapshot ${engineEventsMeta.as_of_date})`
        : engineEventsSource;
    console.log(`  Engine events source:     ${sourceDetail}`);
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
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
