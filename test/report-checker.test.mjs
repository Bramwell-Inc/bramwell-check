import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  BUNDLED_ENGINE_EVENTS_AS_OF,
  REPORT_CHECKER_VERSION,
  SAMPLE_DRIFT_REPORT_CSV,
  VERIFIED_EXTERNAL_ENGINE_EVENTS,
  analyzeReportExport,
  canonicalizeJson,
  computePairedNoiseBand,
  generateClientMemoMarkdown,
  sanitizeEngineOnlyEvents,
} from "../lib/report-checker.mjs";
import {
  LIVE_USER_AGENT,
  fetchLiveEngineEvents,
  verifyEngineEventsSignature,
} from "../lib/live-engine-events.mjs";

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

function runCliAsync(args, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, ...extraEnv };
    delete env.GITHUB_STEP_SUMMARY;
    delete env.NODE_TEST_CONTEXT;
    const child = spawn(process.execPath, [binPath, ...args], { env });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({ status: code, stdout, stderr });
    });
  });
}

async function withMockServer(handler, fn) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    return await fn(baseUrl, server);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
}

function makeEd25519KeyFixture(kid = "test-ed25519-key") {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const publicJwk = {
    ...publicKey.export({ format: "jwk" }),
    use: "sig",
    alg: "EdDSA",
    kid,
  };
  return {
    kid,
    privateKey,
    jwks: { keys: [publicJwk] },
  };
}

function signCompactJws(claims, privateKey, kid) {
  const headerB64 = Buffer.from(
    JSON.stringify({ alg: "EdDSA", typ: "bramwell-artifact+jws", kid }),
    "utf8",
  ).toString("base64url");
  const payloadB64 = Buffer.from(canonicalizeJson(claims), "utf8").toString("base64url");
  const sigB64 = sign(null, Buffer.from(`${headerB64}.${payloadB64}`, "ascii"), privateKey).toString(
    "base64url",
  );
  return `${headerB64}.${payloadB64}.${sigB64}`;
}

function signDetachedJws(unsignedPayload, privateKey, kid) {
  const headerB64 = Buffer.from(
    JSON.stringify({ alg: "EdDSA", typ: "bramwell-artifact+jws", kid }),
    "utf8",
  ).toString("base64url");
  const payloadB64 = Buffer.from(canonicalizeJson(unsignedPayload), "utf8").toString("base64url");
  const sigB64 = sign(null, Buffer.from(`${headerB64}.${payloadB64}`, "ascii"), privateKey).toString(
    "base64url",
  );
  return `${headerB64}..${sigB64}`;
}

test("separates route/model drift, computes 95% noise band, and matches verified external engine events", () => {
  const result = analyzeReportExport({ combinedText: SAMPLE_DRIFT_REPORT_CSV });
  assert.equal(result.checkerVersion, REPORT_CHECKER_VERSION);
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
  rmSync(dir, { recursive: true, force: true });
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
  assert.equal(BUNDLED_ENGINE_EVENTS_AS_OF, "2026-12-23");
  assert.equal(
    VERIFIED_EXTERNAL_ENGINE_EVENTS.some((e) => e.date === "2026-12-12" || e.endDate === "2026-12-12"),
    false,
  );
  assert.ok(
    VERIFIED_EXTERNAL_ENGINE_EVENTS.some(
      (e) => e.date === "2026-12-23" && e.engine === "Claude" && /claude-sonnet-5-6/i.test(e.title),
    ),
    "bundled snapshot should include verified 2026-12-23 Claude claude-sonnet-5-6 event",
  );
  assert.ok(
    VERIFIED_EXTERNAL_ENGINE_EVENTS.some(
      (e) => e.date === "2026-12-17" && e.engine === "Gemini" && /3\.1 Flash-Lite/i.test(e.title),
    ),
    "bundled snapshot should include verified 2026-12-17 Gemini 3.1 Flash-Lite event",
  );

  const cleaned = sanitizeEngineOnlyEvents([
    { id: "dec12", date: "2026-12-12", engine: "ChatGPT", title: "Index switch" },
    { id: "inst", date: "2026-11-01", engine: "ChatGPT", scope: "instrument", title: "Collector" },
    {
      id: "inst_kind",
      date: "2026-10-30",
      engine: "google_ai_mode",
      event_kind: "instrument_parser_change",
      customer_report_applicable: false,
      title: "Redirect resolution",
    },
    {
      id: "not_applicable",
      date: "2026-12-20",
      engine: "claude",
      customer_report_applicable: false,
      title: "Internal collector test",
    },
    {
      id: "dec11",
      date: "2026-12-11",
      engine: "ChatGPT",
      scope: "engine_only",
      customer_report_applicable: true,
      title: "OpenAI API retirement",
    },
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].id, "dec11");

  // Verify bundled offline events match a late-December Claude + Gemini window
  const decLateCsv = [
    "period,question,engine,model_version,route,mentioned",
    "2026-12-16,Best cloud security platform,Claude,claude-sonnet-5-5,api,true",
    "2026-12-16,Best cloud security platform,Gemini,3.5 Flash-Lite,app,true",
    "2026-12-24,Best cloud security platform,Claude,claude-sonnet-5-5,api,false",
    "2026-12-24,Best cloud security platform,Gemini,3.5 Flash-Lite,app,true",
  ].join("\n");
  const decLateRes = analyzeReportExport({ combinedText: decLateCsv });
  assert.ok(decLateRes.matchedEngineEvents.some((e) => e.date === "2026-12-23" && e.engine === "Claude"));
  assert.ok(decLateRes.matchedEngineEvents.some((e) => e.date === "2026-12-17" && e.engine === "Gemini"));
});

test("CLI runs --sample --json cleanly with exit code 0", () => {
  const output = execFileSync(process.execPath, [binPath, "--sample", "--json"], {
    encoding: "utf8",
  });
  const parsed = JSON.parse(output);
  assert.equal(parsed.verification_class, "Verified Calculation of Customer-Supplied Export");
  assert.equal(parsed.checker_version, REPORT_CHECKER_VERSION);
  assert.equal(parsed.engine_events_source, "bundled");
  assert.match(parsed.input_sha256, /^[a-f0-9]{64}$/);
  assert.equal(parsed.result.verdictLevel, "mixed");
});

test("default offline mode makes zero outbound network calls even if --engine-events-url is passed", async () => {
  let requestCount = 0;
  await withMockServer(
    (_req, res) => {
      requestCount += 1;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ engine_events: [] }));
    },
    async (baseUrl) => {
      const cliDefault = await runCliAsync(["--sample", "--json"]);
      assert.equal(cliDefault.status, 0, cliDefault.stderr);
      const parsedDefault = JSON.parse(cliDefault.stdout);
      assert.equal(parsedDefault.engine_events_source, "bundled");
      assert.equal(requestCount, 0);

      // Even if a URL flag is passed without --live-engine-events, zero network calls occur
      const cliIgnoredUrl = await runCliAsync([
        "--sample",
        "--json",
        "--engine-events-url",
        `${baseUrl}/api/engine-changes/?scope=engine_only`,
      ]);
      assert.equal(cliIgnoredUrl.status, 0, cliIgnoredUrl.stderr);
      const parsedIgnored = JSON.parse(cliIgnoredUrl.stdout);
      assert.equal(parsedIgnored.engine_events_source, "bundled");
      assert.equal(requestCount, 0, "default mode must make zero network requests");
    },
  );
});

test("--live-engine-events loads signed engine_only events, strips instrument/Dec 12 events, verifies Ed25519 signature, and reports live_verified", async () => {
  const fixture = makeEd25519KeyFixture("bramwell-test-ed25519");
  const dir = mkdtempSync(path.join(tmpdir(), "bw-check-live-"));
  const jwksPath = path.join(dir, "jwks.json");
  const csvPath = path.join(dir, "late-dec.csv");
  const mdPath = path.join(dir, "memo.md");

  writeFileSync(jwksPath, JSON.stringify(fixture.jwks), "utf8");
  writeFileSync(
    csvPath,
    [
      "period,question,engine,model_version,route,mentioned",
      "2026-12-10,Best cloud security vendor,Claude,claude-sonnet-5-5,api,true",
      "2026-12-10,Best cloud security vendor,ChatGPT,gpt-5-mini,api,true",
      "2026-12-24,Best cloud security vendor,Claude,claude-sonnet-5-5,api,false",
      "2026-12-24,Best cloud security vendor,ChatGPT,gpt-5-mini,api,false",
    ].join("\n"),
    "utf8",
  );

  const liveEngineEvents = [
    {
      id: "claude_api_model_claude_sonnet_5_6_2026-12-23",
      date: "2026-12-23",
      date_end: null,
      engine: "claude",
      route: "api",
      event_kind: "engine_model_change",
      title: "Claude API model shifted from claude-sonnet-5-5 to claude-sonnet-5-6",
      summary: "Live verified Claude Sonnet 5.6 model shift on 2026-12-23.",
      observed_from_model: "claude-sonnet-5-5",
      observed_to_model: "claude-sonnet-5-6",
      customer_report_applicable: true,
    },
    {
      id: "injected_dec12_leak",
      date: "2026-12-12",
      engine: "chatgpt",
      event_kind: "instrument_collection_switch",
      customer_report_applicable: false,
      title: "MRI collector switch on 2026-12-12 MUST BE STRIPPED",
      summary: "Must never appear in customer report output.",
    },
    {
      id: "injected_non_applicable",
      date: "2026-12-19",
      engine: "chatgpt",
      event_kind: "engine_model_change",
      customer_report_applicable: false,
      title: "Non-applicable internal note MUST BE STRIPPED",
      summary: "Must never appear.",
    },
  ];
  const changeLogId = "mri_engine_changes+2026-12-24+testdeadbeef";
  const payloadSha256 = createHash("sha256").update(canonicalizeJson(liveEngineEvents), "utf8").digest("hex");
  const claims = {
    artifact_id: changeLogId,
    artifact_type: "mri_engine_changes_v1",
    as_of_date: "2026-12-24",
    payload_sha256: payloadSha256,
    engine_events_sha256: payloadSha256,
  };
  const compactJws = signCompactJws(claims, fixture.privateKey, fixture.kid);

  const livePayload = {
    schema: "mri_engine_changes_v1",
    change_log_id: changeLogId,
    as_of_date: "2026-12-24",
    scope: "engine_only",
    payload_sha256: payloadSha256,
    signature: {
      schema: "bramwell_artifact_sig_v1",
      artifact_id: changeLogId,
      signature: {
        alg: "EdDSA",
        typ: "bramwell-artifact+jws",
        kid: fixture.kid,
        jws: compactJws,
      },
      artifact: claims,
    },
    engine_events: liveEngineEvents,
    instrument_events: [
      {
        id: "mri_chatgpt_api_to_app_2026-12-12",
        date: "2026-12-12",
        engine: "chatgpt",
        event_kind: "instrument_collection_switch",
        customer_report_applicable: false,
        title: "Instrument event MUST BE IGNORED",
      },
    ],
  };

  let receivedUserAgent = null;
  try {
    await withMockServer(
      (req, res) => {
        receivedUserAgent = req.headers["user-agent"];
        if (req.url?.startsWith("/api/engine-changes")) {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(livePayload));
          return;
        }
        if (req.url === "/.well-known/jwks.json") {
          res.writeHead(200, { "Content-Type": "application/jwk-set+json" });
          res.end(JSON.stringify(fixture.jwks));
          return;
        }
        res.writeHead(404);
        res.end("Not found");
      },
      async (baseUrl) => {
        const cli = await runCliAsync([
          "--file",
          csvPath,
          "--live-engine-events",
          "--engine-events-url",
          `${baseUrl}/api/engine-changes/?scope=engine_only`,
          "--jwks-file",
          jwksPath,
          "--markdown",
          mdPath,
          "--json",
        ]);
        assert.equal(cli.status, 0, cli.stderr);
        assert.equal(receivedUserAgent, LIVE_USER_AGENT);
        assert.ok(receivedUserAgent.startsWith(`bramwell-check/${REPORT_CHECKER_VERSION}`));

        const parsed = JSON.parse(cli.stdout);
        assert.equal(parsed.engine_events_source, "live_verified");
        assert.equal(parsed.engine_events_meta.verified, true);
        assert.equal(parsed.engine_events_meta.signature_kid, fixture.kid);
        assert.equal(parsed.engine_events_meta.change_log_id, changeLogId);
        assert.equal(parsed.engine_events_meta.event_count, 1);

        const matched = parsed.result.matchedEngineEvents;
        assert.equal(matched.length, 1);
        assert.equal(matched[0].date, "2026-12-23");
        assert.equal(matched[0].engine, "Claude");
        assert.equal(matched.some((e) => e.date === "2026-12-12"), false);
        assert.equal(matched.some((e) => /MUST BE/i.test(e.title)), false);

        const memo = readFileSync(mdPath, "utf8");
        assert.ok(memo.includes("`live_verified`"), memo);
        assert.ok(memo.includes(changeLogId), memo);
        assert.equal(memo.includes("2026-12-12"), false, memo);
        assert.equal(memo.includes("MUST BE"), false, memo);

        // Also verify fetching JWKS over HTTP (--jwks-url) works cleanly
        const liveHttpJwks = await fetchLiveEngineEvents({
          url: `${baseUrl}/api/engine-changes/?scope=engine_only`,
          jwksUrl: `${baseUrl}/.well-known/jwks.json`,
        });
        assert.equal(liveHttpJwks.source, "live_verified");
        assert.equal(liveHttpJwks.verified, true);
      },
    );

    // Also verify RFC 7515 detached Ed25519 JWS (`detached_jws` and `signature.jws`)
    const unsignedDoc = {
      change_log_id: "mri_engine_changes+2026-12-24+detached",
      as_of_date: "2026-12-24",
      engine_events: [liveEngineEvents[0]],
    };
    const detachedJws = signDetachedJws(unsignedDoc, fixture.privateKey, fixture.kid);
    const v1 = verifyEngineEventsSignature({ ...unsignedDoc, detached_jws: detachedJws }, fixture.jwks);
    assert.equal(v1.status, "verified");
    assert.equal(v1.verified, true);
    assert.equal(v1.field, "detached_jws");

    const v2 = verifyEngineEventsSignature(
      { ...unsignedDoc, signature: { jws: detachedJws } },
      fixture.jwks,
    );
    assert.equal(v2.status, "verified");
    assert.equal(v2.verified, true);
    assert.equal(v2.field, "signature.jws");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("--live-engine-events reports live_unverified for unsigned payloads and rejects tampered signatures", async () => {
  const fixture = makeEd25519KeyFixture("tamper-check-key");
  const dir = mkdtempSync(path.join(tmpdir(), "bw-check-sig-"));
  const jwksPath = path.join(dir, "jwks.json");
  const mdPath = path.join(dir, "memo.md");
  writeFileSync(jwksPath, JSON.stringify(fixture.jwks), "utf8");

  const unsignedPayload = {
    change_log_id: "unsigned-test-log",
    as_of_date: "2026-12-24",
    engine_events: [
      {
        id: "unsigned-claude-2026-12-10",
        date: "2026-12-10",
        engine: "claude",
        customer_report_applicable: true,
        title: "Unsigned Claude test event",
        summary: "Unsigned test summary.",
      },
    ],
  };

  const validJws = signDetachedJws(unsignedPayload, fixture.privateKey, fixture.kid);
  // Tamper with payload after signing
  const tamperedPayload = {
    ...unsignedPayload,
    engine_events: [
      {
        id: "forged-event-2026-12-10",
        date: "2026-12-10",
        engine: "chatgpt",
        customer_report_applicable: true,
        title: "FORGED EVENT",
        summary: "Must be rejected on bad signature.",
      },
    ],
    detached_jws: validJws,
  };

  try {
    await withMockServer(
      (req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        if (req.url === "/unsigned") {
          res.end(JSON.stringify(unsignedPayload));
        } else {
          res.end(JSON.stringify(tamperedPayload));
        }
      },
      async (baseUrl) => {
        const cliUnsigned = await runCliAsync([
          "--sample",
          "--live-engine-events",
          "--engine-events-url",
          `${baseUrl}/unsigned`,
          "--markdown",
          mdPath,
          "--json",
        ]);
        assert.equal(cliUnsigned.status, 0, cliUnsigned.stderr);
        const parsedUnsigned = JSON.parse(cliUnsigned.stdout);
        assert.equal(parsedUnsigned.engine_events_source, "live_unverified");
        assert.equal(parsedUnsigned.engine_events_meta.verified, false);
        assert.ok(readFileSync(mdPath, "utf8").includes("`live_unverified`"));

        // Tampered signature must NOT be trusted; falls back to bundled_fallback safely
        const cliTampered = await runCliAsync([
          "--sample",
          "--live-engine-events",
          "--engine-events-url",
          `${baseUrl}/tampered`,
          "--jwks-file",
          jwksPath,
          "--json",
        ]);
        assert.equal(cliTampered.status, 0, cliTampered.stderr);
        assert.match(cliTampered.stderr, /signature verification failed/i);
        const parsedTampered = JSON.parse(cliTampered.stdout);
        assert.equal(parsedTampered.engine_events_source, "bundled_fallback");
        assert.equal(
          parsedTampered.result.matchedEngineEvents.some((e) => e.title === "FORGED EVENT"),
          false,
        );

        // With --strict-live, tampered signature fails with exit 1
        const cliStrictTampered = await runCliAsync([
          "--sample",
          "--live-engine-events",
          "--strict-live",
          "--engine-events-url",
          `${baseUrl}/tampered`,
          "--jwks-file",
          jwksPath,
          "--json",
        ]);
        assert.equal(cliStrictTampered.status, 1);
      },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("--live-engine-events gracefully falls back to bundled events on HTTP error or timeout unless --strict-live is set", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "bw-check-fallback-"));
  const mdPath = path.join(dir, "fallback-memo.md");

  try {
    await withMockServer(
      (req, res) => {
        if (req.url === "/error") {
          res.writeHead(503, { "Content-Type": "text/plain" });
          res.end("Service Unavailable");
          return;
        }
        if (req.url === "/slow") {
          // Intentionally hang longer than --live-timeout-ms
          setTimeout(() => {
            if (!res.writableEnded) {
              res.writeHead(200, { "Content-Type": "application/json" });
              res.end(JSON.stringify({ engine_events: [] }));
            }
          }, 2000).unref();
          return;
        }
        res.writeHead(404);
        res.end();
      },
      async (baseUrl) => {
        // HTTP 503 -> graceful fallback
        const cli503 = await runCliAsync([
          "--sample",
          "--live-engine-events",
          "--engine-events-url",
          `${baseUrl}/error`,
          "--markdown",
          mdPath,
          "--json",
        ]);
        assert.equal(cli503.status, 0, cli503.stderr);
        assert.match(cli503.stderr, /falling back to bundled/i);
        const parsed503 = JSON.parse(cli503.stdout);
        assert.equal(parsed503.engine_events_source, "bundled_fallback");
        assert.ok(
          parsed503.result.matchedEngineEvents.some((e) => e.date === "2026-12-11" && e.engine === "ChatGPT"),
        );
        assert.ok(readFileSync(mdPath, "utf8").includes("`bundled_fallback`"));

        // Timeout -> graceful fallback
        const cliTimeout = await runCliAsync([
          "--sample",
          "--live-engine-events",
          "--engine-events-url",
          `${baseUrl}/slow`,
          "--live-timeout-ms",
          "150",
          "--json",
        ]);
        assert.equal(cliTimeout.status, 0, cliTimeout.stderr);
        assert.match(cliTimeout.stderr, /timed out|falling back to bundled/i);
        const parsedTimeout = JSON.parse(cliTimeout.stdout);
        assert.equal(parsedTimeout.engine_events_source, "bundled_fallback");

        // Timeout + --strict-live -> explicit non-zero exit
        const cliStrict = await runCliAsync([
          "--sample",
          "--live-engine-events",
          "--strict-live",
          "--engine-events-url",
          `${baseUrl}/slow`,
          "--live-timeout-ms",
          "150",
        ]);
        assert.equal(cliStrict.status, 1);
        assert.match(cliStrict.stderr, /--strict-live/i);
      },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("action.yml keeps Marketplace description < 125 chars, branding intact, and wires opt-in live-engine-events", () => {
  const text = readFileSync(path.join(root, "action.yml"), "utf8");
  const descMatch = /^description:\s*"([^"]+)"/m.exec(text);
  assert.ok(descMatch, "action.yml must have a top-level quoted description");
  assert.ok(
    descMatch[1].length < 125,
    `action.yml description must be < 125 chars (got ${descMatch[1].length})`,
  );
  assert.match(text, /^branding:\n\s+icon:\s*"check-circle"\n\s+color:\s*"gray-dark"/m);
  assert.match(
    text,
    /live-engine-events:\n\s+description:\s*"Opt in to fetch Bramwell's live signed Engine Change Log instead of the bundled snapshot"\n\s+required:\s*false\n\s+default:\s*"false"/m,
  );
  assert.ok(text.includes('if [ "${{ inputs.live-engine-events }}" = "true" ]; then'));
  assert.ok(text.includes("ARGS+=(--live-engine-events)"));
});

test("public repo files contain zero vendor collection claims, zero Stripe links, and zero Dec 12 false claims", () => {
  for (const rel of [
    "README.md",
    "action.yml",
    "bin/bramwell-check.mjs",
    "lib/report-checker.mjs",
    "lib/live-engine-events.mjs",
  ]) {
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
