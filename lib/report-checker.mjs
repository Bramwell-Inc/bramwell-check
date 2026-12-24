/**
 * Zero-dependency, deterministic apples-to-apples AI visibility report checker.
 *
 * Synced with https://bramwell.ai/check/ — separates matched (question, engine,
 * model, route) movement from model/route metadata changes, prompt turnover,
 * unknown provenance, unknown metrics, 95% paired sampling noise, and documented
 * external answer-engine events.
 *
 * Strictly zero network calls. Makes zero claims about how any named third-party
 * vendor collects data.
 *
 * Metric honesty invariants (F1):
 * - A missing mention value is unknown (`null`), never coerced to `false`.
 * - Citation and rank are tracked and reported strictly under their own names
 *   and are never aliased or coerced into `mentioned`.
 */

export const REPORT_CHECKER_VERSION = "0.3.2";
export const REPORT_CHECKER_ID = `bramwell-check@${REPORT_CHECKER_VERSION}`;
export const BUNDLED_ENGINE_EVENTS_AS_OF = "2026-12-23";

export const ENGINE_CHANGES_PAGE_URL =
  "https://machinerelations.ai/index/engine-changes";

/**
 * Verified external answer-engine events ONLY (bundled offline snapshot as of 2026-12-23).
 * Strictly excludes index instrument switches (including 2026-12-12) and makes
 * zero claims about how any third-party product collects data.
 */
export const VERIFIED_EXTERNAL_ENGINE_EVENTS = Object.freeze([
  {
    id: "perplexity-api-citation-shift-2026-07-14",
    date: "2026-07-14",
    endDate: null,
    engine: "Perplexity",
    title: "Perplexity API citation-count shift",
    summary: "Observed step change in Perplexity API returned citation counts on 2026-07-14.",
    eventType: "citation_shift",
    rolling: false,
    sourceUrl: ENGINE_CHANGES_PAGE_URL,
  },
  {
    id: "perplexity-api-citation-shift-2026-07-31",
    date: "2026-07-31",
    endDate: null,
    engine: "Perplexity",
    title: "Perplexity API citation-count shift",
    summary: "Observed shift in Perplexity API returned citation-count distribution on 2026-07-31.",
    eventType: "citation_shift",
    rolling: false,
    sourceUrl: ENGINE_CHANGES_PAGE_URL,
  },
  {
    id: "google-ai-mode-citation-drop-2026-08-10",
    date: "2026-08-10",
    endDate: "2026-08-30",
    engine: "Google AI Mode",
    title: "Google AI Mode citation-count drop",
    summary:
      "Observed drop in Google AI Mode returned citation counts between 2026-08-10 and 2026-08-30.",
    eventType: "citation_shift",
    rolling: false,
    sourceUrl: ENGINE_CHANGES_PAGE_URL,
  },
  {
    id: "perplexity-api-citation-shift-2026-10-06",
    date: "2026-10-06",
    endDate: "2026-10-07",
    engine: "Perplexity",
    title: "Perplexity API citation-count shift",
    summary:
      "Observed shift in Perplexity API returned citation counts across 2026-10-06 and 2026-10-07.",
    eventType: "citation_shift",
    rolling: false,
    sourceUrl: ENGINE_CHANGES_PAGE_URL,
  },
  {
    id: "openai-gpt5-mini-retirement-2026-12-11",
    date: "2026-12-11",
    endDate: null,
    engine: "ChatGPT",
    title: "OpenAI API retirement of gpt-5-mini-2025-08-07",
    summary: "OpenAI retired API model snapshot gpt-5-mini-2025-08-07 on 2026-12-11.",
    eventType: "model_retirement",
    rolling: false,
    sourceUrl: ENGINE_CHANGES_PAGE_URL,
  },
  {
    id: "gemini-app-multimodel-routing-2026-12-13",
    date: "2026-12-13",
    endDate: null,
    engine: "Gemini",
    title: "Gemini app multi-model routing observed (3.5 Flash-Lite and 4 Hydrogen)",
    summary:
      "Starting 2026-12-13, live Gemini app answers reported multiple concurrent provider models (3.5 Flash-Lite and 4 Hydrogen).",
    eventType: "engine_update",
    rolling: false,
    sourceUrl: ENGINE_CHANGES_PAGE_URL,
  },
  {
    id: "gemini-app-model-3-1-flash-lite-2026-12-17",
    date: "2026-12-17",
    endDate: null,
    engine: "Gemini",
    title: "Gemini app observed 3.1 Flash-Lite alongside 3.5 Flash-Lite",
    summary:
      "On 2026-12-17, live Gemini app answers observed 3.1 Flash-Lite alongside 3.5 Flash-Lite.",
    eventType: "engine_update",
    rolling: false,
    sourceUrl: ENGINE_CHANGES_PAGE_URL,
  },
  {
    id: "claude-api-model-claude-sonnet-5-6-2026-12-23",
    date: "2026-12-23",
    endDate: null,
    engine: "Claude",
    title: "Claude API model shifted from claude-sonnet-5-5 to claude-sonnet-5-6",
    summary:
      "On 2026-12-23, Claude API answers shifted from claude-sonnet-5-5 to claude-sonnet-5-6.",
    eventType: "engine_update",
    rolling: false,
    sourceUrl: ENGINE_CHANGES_PAGE_URL,
  },
  {
    id: "gemini-flash-latest-model-resolutions",
    date: "2026-05-10",
    endDate: null,
    engine: "Gemini",
    title: "Gemini gemini-flash-latest model resolutions",
    summary:
      "Google Gemini's gemini-flash-latest alias resolves across upstream snapshots over time; compare exact resolved model versions when auditing Gemini windows.",
    eventType: "model_resolution",
    rolling: true,
    sourceUrl: ENGINE_CHANGES_PAGE_URL,
  },
]);

/** Canonical deterministic JSON serialization with recursively sorted object keys (browser + Node safe). */
export function canonicalizeJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? "null" : canonicalizeJson(item))).join(",")}]`;
  }
  const entries = Object.entries(value)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalizeJson(v)}`).join(",")}}`;
}

export function buildCanonicalReportExportJson(input) {
  return canonicalizeJson({
    verification_class: "Verified Calculation of Customer-Supplied Export",
    evidence_origin: "customer_supplied",
    independently_collected_by_bramwell: false,
    bramwell_verified_underlying_csv: false,
    computed_in_browser: true,
    checker_version: REPORT_CHECKER_ID,
    engine_change_log_id: input.engineChangeLogId,
    input_sha256: input.inputSha256,
    generated_at: input.generatedAt,
    result: input.result,
  });
}

export function buildAttestFragmentHref(input) {
  const params = new URLSearchParams({
    sha256: input.exportSha256.trim().toLowerCase(),
    checker: (input.checkerVersion ?? REPORT_CHECKER_ID).trim(),
    changelog: input.engineChangeLogId.trim(),
  });
  return `/attest/#${params.toString()}`;
}

const COLUMN_ALIASES = {
  period: [
    "period",
    "snapshot_date",
    "run_date",
    "observed_at",
    "date",
    "week",
    "window",
    "batch",
    "timestamp",
    "run",
  ],
  question: [
    "prompt_text",
    "search_prompt",
    "question",
    "prompt",
    "query",
    "buyer_question",
    "topic_prompt",
    "keyword",
  ],
  engine: [
    "answer_engine",
    "ai_engine",
    "engine",
    "platform",
    "provider",
    "surface",
    "source",
  ],
  model: ["model_version", "model", "llm_model", "model_id", "engine_model"],
  route: ["route", "access_route", "collection_route", "channel", "mode", "interface"],
  mentioned: [
    "brand_mentioned",
    "brand_present",
    "mentioned",
    "is_mentioned",
    "brand_visible",
    "visible",
    "visibility",
    "brand_named",
    "named",
    "present",
    "appears",
    "appear",
    "appeared",
  ],
  cited: [
    "brand_cited",
    "domain_cited",
    "own_domain_cited",
    "link_citation",
    "is_cited",
    "cited",
    "has_citation",
    "citation",
    "citation_count",
    "citations_count",
    "cited_urls",
    "cited_url",
    "citation_urls",
    "citation_url",
  ],
  rank: [
    "rank",
    "position",
    "avg_rank",
    "average_rank",
    "mean_rank",
    "median_rank",
    "mention_rank",
    "citation_rank",
    "brand_rank",
    "brand_position",
    "mention_position",
    "citation_position",
  ],
};

/** RFC 4180 CSV parser supporting quoted commas, escaped quotes, and UTF-8 BOM. */
export function parseCsv(input) {
  const clean = input.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r") {
      if (clean[i + 1] === "\n") i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell !== "")) rows.push(row);

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const records = [];
  for (let r = 1; r < rows.length; r += 1) {
    const values = rows[r];
    const obj = {};
    for (let c = 0; c < headers.length; c += 1) {
      const key = headers[c];
      if (key) obj[key] = values[c] ?? "";
    }
    records.push(obj);
  }
  return records;
}

export function parseInputRecords(rawText) {
  const trimmed = rawText.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return parsed.filter((item) => Boolean(item && typeof item === "object"));
    }
    if (parsed && typeof parsed === "object") {
      for (const key of ["rows", "data", "results", "observations", "records", "items"]) {
        if (Array.isArray(parsed[key])) {
          return parsed[key].filter((item) => Boolean(item && typeof item === "object"));
        }
      }
    }
    return [];
  }
  return parseCsv(trimmed);
}

function normalizeHeader(header) {
  return header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function findColumn(headers, candidates, options) {
  const exclude = options?.excludeHeaders;
  const forbidden = options?.forbiddenSubstrings ?? [];
  const sortedHeaders = [...headers].sort();
  const map = new Map();
  for (const h of sortedHeaders) {
    if (exclude?.has(h)) continue;
    const norm = normalizeHeader(h);
    if (!map.has(norm)) map.set(norm, h);
  }
  for (const candidate of candidates) {
    const exact = map.get(candidate);
    if (exact) return exact;
  }
  for (const candidate of candidates) {
    for (const [norm, orig] of map.entries()) {
      if (forbidden.some((token) => norm.includes(token))) continue;
      if (norm.includes(candidate)) return orig;
    }
  }
  return null;
}

/**
 * Column-header schema detection strictly for spreadsheet parsing convenience.
 * Never asserts or implies how any external product collects its data.
 */
export function detectVendor(headers) {
  const norms = new Set(headers.map(normalizeHeader));
  if (norms.has("prompt_text") || norms.has("answer_engine") || norms.has("snapshot_date")) {
    return "profound";
  }
  if (norms.has("search_prompt") || norms.has("brand_present") || norms.has("link_citation")) {
    return "otterly";
  }
  if (norms.has("brand_mentioned") && (norms.has("domain_cited") || norms.has("prompt"))) {
    return "peec";
  }
  return "generic";
}

function normalizeQuestion(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[?!.]+$/g, "")
    .replace(/\s+/g, " ");
}

/** Values that name no engine, model or route. Two identical placeholders prove nothing. */
const UNKNOWN = "unspecified";
const UNKNOWN_VALUES = new Set(["", "unknown", UNKNOWN, "n/a", "na", "none", "null", "undefined", "-", "?"]);

/** Values that represent a missing or unrecorded metric value — always `null` (unknown), never `false`. */
const UNKNOWN_METRIC_VALUES = new Set([
  "",
  "unknown",
  UNKNOWN,
  "n/a",
  "na",
  "null",
  "undefined",
  "-",
  "—",
  "?",
]);

function normalizeEngine(raw) {
  const clean = raw.trim().toLowerCase();
  if (UNKNOWN_VALUES.has(clean)) return UNKNOWN;
  if (clean.includes("chatgpt") || clean.includes("openai") || clean.startsWith("gpt")) return "ChatGPT";
  if (clean.includes("claude") || clean.includes("anthropic")) return "Claude";
  if (clean.includes("perplexity") || clean.includes("sonar")) return "Perplexity";
  if (clean.includes("ai overview") || clean.includes("ai_overview") || clean.includes("aio")) {
    return "Google AI Overviews";
  }
  if (clean.includes("ai mode") || clean.includes("ai_mode")) return "Google AI Mode";
  if (clean.includes("gemini") || clean.includes("google")) return "Gemini";
  if (clean.includes("copilot") || clean.includes("bing")) return "Copilot";
  return raw.trim();
}

function normalizeModel(raw) {
  const clean = raw.trim().toLowerCase();
  return UNKNOWN_VALUES.has(clean) ? UNKNOWN : clean;
}

function normalizeRoute(raw) {
  const clean = raw.trim().toLowerCase();
  if (UNKNOWN_VALUES.has(clean)) return UNKNOWN;
  if (clean.includes("api")) return "api";
  if (clean.includes("app") || clean.includes("web") || clean.includes("ui") || clean.includes("browser")) {
    return "app";
  }
  return clean;
}

function parseMentionValue(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return Number.isFinite(val) ? val > 0 : null;
  if (typeof val !== "string") return null;
  const s = val.trim().toLowerCase();
  if (!s || UNKNOWN_METRIC_VALUES.has(s)) return null;
  if (
    ["true", "1", "yes", "y", "present", "mentioned", "visible", "pass", "appears", "appear", "appeared", "named"].includes(
      s,
    )
  ) {
    return true;
  }
  if (
    ["false", "0", "no", "n", "absent", "none", "not_mentioned", "not mentioned", "unmentioned", "hidden", "fail"].includes(
      s,
    )
  ) {
    return false;
  }
  const num = Number(s.replace(/%$/, ""));
  if (!Number.isNaN(num) && Number.isFinite(num)) return num > 0;
  return null;
}

function parseCitationValue(val, isUrlColumn) {
  if (val === null || val === undefined) return null;
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return Number.isFinite(val) ? val > 0 : null;
  if (Array.isArray(val)) {
    return val.some((item) => typeof item === "string" && item.trim() !== "" && !UNKNOWN_METRIC_VALUES.has(item.trim().toLowerCase()));
  }
  if (typeof val !== "string") return null;
  const raw = val.trim();
  const s = raw.toLowerCase();
  if (!s || UNKNOWN_METRIC_VALUES.has(s)) return null;
  if (["true", "1", "yes", "y", "present", "cited", "visible", "pass"].includes(s)) {
    return true;
  }
  if (["false", "0", "no", "n", "absent", "none", "not_cited", "not cited", "uncited", "hidden", "fail", "[]"].includes(s)) {
    return false;
  }
  const num = Number(s.replace(/%$/, ""));
  if (!Number.isNaN(num) && Number.isFinite(num)) return num > 0;
  if (isUrlColumn) {
    if (raw.startsWith("[")) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.some((item) => typeof item === "string" && item.trim() !== "");
        }
      } catch {
        // Fall through to URL string test
      }
    }
    if (/^https?:\/\//i.test(raw) || /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(raw)) {
      return true;
    }
  }
  return null;
}

function parseRank(val) {
  if (val === null || val === undefined || typeof val === "boolean") return null;
  if (typeof val === "number") {
    return Number.isFinite(val) && val > 0 ? val : null;
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed || UNKNOWN_METRIC_VALUES.has(trimmed.toLowerCase())) return null;
    const cleaned = trimmed.replace(/^#/, "");
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function pct(hits, total) {
  if (total === 0) return 0;
  return round1((hits / total) * 100);
}

function mean(values) {
  if (values.length === 0) return null;
  return round1(values.reduce((acc, v) => acc + v, 0) / values.length);
}

function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const raw = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return round1(raw);
}

function extractIsoDate(label) {
  const match = /(\d{4}-\d{2}-\d{2})/.exec(label);
  return match ? match[1] : null;
}

function normalizeEngineLabelForEvent(raw) {
  const clean = raw.trim().toLowerCase();
  if (clean.includes("chatgpt") || clean.includes("openai") || clean.startsWith("gpt")) return "ChatGPT";
  if (clean.includes("claude") || clean.includes("anthropic")) return "Claude";
  if (clean.includes("perplexity") || clean.includes("sonar")) return "Perplexity";
  if (clean.includes("ai_mode") || clean.includes("ai mode")) return "Google AI Mode";
  if (clean.includes("ai_overview") || clean.includes("ai overview") || clean.includes("aio")) {
    return "Google AI Overviews";
  }
  if (clean.includes("gemini")) return "Gemini";
  return raw.trim() || "Unspecified";
}

function asIsoDate(val) {
  if (typeof val !== "string") return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(val.trim());
  return match ? match[1] : null;
}

/**
 * Defensive sanitizer: strictly keeps verified external `engine_events`,
 * strips any instrument-classified or `customer_report_applicable === false` event,
 * and never allows 2026-12-12.
 */
export function sanitizeEngineOnlyEvents(rawList) {
  if (!Array.isArray(rawList)) return [];
  const cleaned = [];

  for (const item of rawList) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    if (
      item.customer_report_applicable === false ||
      String(item.customer_report_applicable ?? "").trim().toLowerCase() === "false"
    ) {
      continue;
    }

    const scopeFields = [
      item.scope,
      item.event_class,
      item.category,
      item.kind,
      item.layer,
      item.event_kind,
      item.event_type,
      item.type,
    ]
      .filter((v) => typeof v === "string")
      .join(" ")
      .toLowerCase();
    if (scopeFields.includes("instrument")) continue;

    const date = asIsoDate(item.date ?? item.event_date ?? item.start_date ?? item.effective_date);
    if (!date || date === "2026-12-12") continue;

    const endDate = asIsoDate(item.end_date ?? item.date_end ?? item.endDate);
    if (endDate === "2026-12-12") continue;

    const engine = normalizeEngineLabelForEvent(String(item.engine ?? item.provider ?? ""));
    const title = String(item.title ?? item.headline ?? item.event ?? `${engine} external event`).trim();
    const summary = String(item.summary ?? item.description ?? item.detail ?? title).trim();
    const id = String(item.id ?? item.event_id ?? `${engine.toLowerCase()}-${date}`).trim();
    const rawType = String(item.event_type ?? item.event_kind ?? item.type ?? "").toLowerCase();

    let eventType = "engine_update";
    if (rawType.includes("retire") || title.toLowerCase().includes("retire")) {
      eventType = "model_retirement";
    } else if (rawType.includes("citation") || title.toLowerCase().includes("citation")) {
      eventType = "citation_shift";
    } else if (rawType.includes("resolution") || title.toLowerCase().includes("resolution")) {
      eventType = "model_resolution";
    }

    const hasExplicitModelTransition =
      Boolean(item.observed_from_model) || Boolean(item.observed_to_model);
    const rolling =
      item.rolling === true ||
      rawType.includes("rolling") ||
      (!hasExplicitModelTransition && title.toLowerCase().includes("latest"));

    cleaned.push({
      id,
      date,
      endDate,
      engine,
      title,
      summary,
      eventType,
      rolling,
      sourceUrl:
        typeof item.source_url === "string" && item.source_url.startsWith("https://")
          ? item.source_url
          : ENGINE_CHANGES_PAGE_URL,
    });
  }

  return cleaned;
}

function noiseBandNotEstimated(summary) {
  return {
    confidenceLevel: 0.95,
    method: "paired_agresti_min",
    matchedSampleSize: 0,
    flippedCells: 0,
    standardErrorPts: null,
    halfWidthPts: null,
    ciLowPts: null,
    ciHighPts: null,
    withinNoiseBand: null,
    summary,
  };
}

/**
 * Paired 95% confidence / sampling noise band (Agresti-Min +0.5 paired proportion interval)
 * over matched apples-to-apples cells, each one run per period.
 */
export function computePairedNoiseBand(
  matchedCount,
  observedDropsCount,
  observedGainsCount,
  matchedDeltaPts,
) {
  const flippedCells = observedDropsCount + observedGainsCount;
  if (matchedCount === 0 || matchedDeltaPts === null) {
    return noiseBandNotEstimated("Insufficient matched cells to estimate a 95% sampling noise band.");
  }

  const bAdj = observedDropsCount + 0.5;
  const cAdj = observedGainsCount + 0.5;
  const nAdj = matchedCount + 1;
  const dAdj = (cAdj - bAdj) / nAdj;
  const variance = Math.max(0, (bAdj + cAdj) / nAdj - dAdj * dAdj) / nAdj;
  const standardErrorPts = round1(Math.sqrt(variance) * 100);
  const halfWidthPts = round1(1.96 * Math.sqrt(variance) * 100);
  const ciLowPts = round1(Math.max(-100, matchedDeltaPts - halfWidthPts));
  const ciHighPts = round1(Math.min(100, matchedDeltaPts + halfWidthPts));
  const withinNoiseBand = Math.abs(matchedDeltaPts) <= halfWidthPts;

  const summary = withinNoiseBand
    ? `Within 95% sampling noise band (±${halfWidthPts.toFixed(1)} pts across n=${matchedCount} matched cells; 95% CI ${ciLowPts > 0 ? "+" : ""}${ciLowPts.toFixed(1)} to ${ciHighPts > 0 ? "+" : ""}${ciHighPts.toFixed(1)} pts).`
    : `Exceeds 95% sampling noise band (±${halfWidthPts.toFixed(1)} pts across n=${matchedCount} matched cells; 95% CI ${ciLowPts > 0 ? "+" : ""}${ciLowPts.toFixed(1)} to ${ciHighPts > 0 ? "+" : ""}${ciHighPts.toFixed(1)} pts).`;

  return {
    confidenceLevel: 0.95,
    method: "paired_agresti_min",
    matchedSampleSize: matchedCount,
    flippedCells,
    standardErrorPts,
    halfWidthPts,
    ciLowPts,
    ciHighPts,
    withinNoiseBand,
    summary,
  };
}

/**
 * Matches verified external `engine_events` ONLY against the compared export date window
 * and engines present in the export. Never includes instrument events or 2026-12-12.
 */
export function matchEngineEventsForWindow(
  periodALabel,
  periodBLabel,
  enginesInExport,
  normalizedRows,
  candidateEvents,
) {
  const safeEvents = sanitizeEngineOnlyEvents(candidateEvents);
  const engineSet = new Set(enginesInExport.map((e) => e.toLowerCase()));
  const dateA = extractIsoDate(periodALabel);
  const dateB = extractIsoDate(periodBLabel);
  const [windowStart, windowEnd] =
    dateA && dateB ? (dateA <= dateB ? [dateA, dateB] : [dateB, dateA]) : [null, null];

  const matched = [];
  for (const ev of safeEvents) {
    if (!engineSet.has(ev.engine.toLowerCase())) continue;

    if (ev.rolling) {
      const hasAliasOrUnspecified = normalizedRows.some(
        (r) =>
          r.engine.toLowerCase() === ev.engine.toLowerCase() &&
          (r.model.includes("latest") || r.model === "unspecified"),
      );
      if (hasAliasOrUnspecified) matched.push(ev);
      continue;
    }

    if (!windowStart || !windowEnd) continue;
    const evStart = ev.date;
    const evEnd = ev.endDate ?? ev.date;
    if (evStart <= windowEnd && evEnd >= windowStart) {
      matched.push(ev);
    }
  }
  return matched;
}

function metricDisplayName(metric) {
  if (metric === "citation") return "citation share";
  if (metric === "rank") return "rank";
  return "mention share";
}

function metricNoun(metric) {
  if (metric === "citation") return "citation";
  if (metric === "rank") return "rank";
  return "mention";
}

function formatRankDelta(delta) {
  if (delta === null) return "n/a";
  return `${delta > 0 ? "+" : ""}${delta} pos`;
}

/**
 * Analyze either:
 * - One combined two-period export (with a date/period column containing >=2 distinct periods), OR
 * - Two separate single-period exports (`beforeText` and `afterText`).
 */
export function analyzeReportExport(input = {}) {
  const warnings = [];
  let rawRecords = [];

  if (input.beforeText?.trim() && input.afterText?.trim()) {
    const before = parseInputRecords(input.beforeText);
    const after = parseInputRecords(input.afterText);
    rawRecords = [
      ...before.map((record) => ({ record, forcedPeriod: "Period A (Before)" })),
      ...after.map((record) => ({ record, forcedPeriod: "Period B (After)" })),
    ];
  } else if (input.combinedText?.trim()) {
    const combined = parseInputRecords(input.combinedText);
    rawRecords = combined.map((record) => ({ record }));
  }

  if (rawRecords.length === 0) {
    throw new Error(
      "No valid rows found. Load a CSV or JSON export with question, engine, period/date, and mention, citation, or rank columns.",
    );
  }

  const headers = [...new Set(rawRecords.flatMap((entry) => Object.keys(entry.record)))];
  const vendor = detectVendor(headers);

  const periodCol = findColumn(headers, COLUMN_ALIASES.period);
  const questionCol = findColumn(headers, COLUMN_ALIASES.question);
  const engineCol = findColumn(headers, COLUMN_ALIASES.engine);
  const modelCol = findColumn(headers, COLUMN_ALIASES.model);
  const routeCol = findColumn(headers, COLUMN_ALIASES.route);

  // Detect metric channels strictly without cross-channel aliasing:
  // rank columns (e.g. mention_rank, citation_rank) are claimed first so they never match mention/citation.
  const claimedMetricCols = new Set();
  const rankCol = findColumn(headers, COLUMN_ALIASES.rank);
  if (rankCol) claimedMetricCols.add(rankCol);
  const citedCol = findColumn(headers, COLUMN_ALIASES.cited, {
    excludeHeaders: claimedMetricCols,
    forbiddenSubstrings: ["rank", "position"],
  });
  if (citedCol) claimedMetricCols.add(citedCol);
  const mentionedCol = findColumn(headers, COLUMN_ALIASES.mentioned, {
    excludeHeaders: claimedMetricCols,
    forbiddenSubstrings: ["rank", "position", "cit"],
  });

  if (!questionCol) {
    throw new Error("Could not find a question/prompt column (e.g. prompt, query, question).");
  }
  if (!mentionedCol && !citedCol && !rankCol) {
    throw new Error(
      "Could not find a visibility column (e.g. mentioned, brand_mentioned, visible, cited, or rank).",
    );
  }

  const availableMetrics = [];
  if (mentionedCol) availableMetrics.push("mention");
  if (citedCol) availableMetrics.push("citation");
  if (rankCol) availableMetrics.push("rank");
  const primaryMetric = availableMetrics[0];

  const isCitedUrlCol = citedCol ? /url|link|domain/.test(normalizeHeader(citedCol)) : false;

  if (!engineCol) {
    warnings.push(
      "No engine column present — answers from different engines cannot be told apart, so no cell is a strict match.",
    );
  }
  if (!modelCol) {
    warnings.push(
      "No model version column present — model changes, if any, cannot be separated from brand movement, so no cell is a strict match.",
    );
  }
  if (!routeCol) {
    warnings.push(
      "No route/surface column present — access route changes, if any, cannot be ruled out, so no cell is a strict match.",
    );
  }
  if (!mentionedCol) {
    warnings.push(
      `No mention column present — mention conclusions are held (not inferred from ${metricNoun(primaryMetric)}); this report analyzes ${metricDisplayName(primaryMetric)} under its own name.`,
    );
  }

  const normalized = [];
  for (let i = 0; i < rawRecords.length; i += 1) {
    const { record, forcedPeriod } = rawRecords[i];
    const questionRaw = String(record[questionCol] ?? "").trim();
    if (!questionRaw) continue;

    const periodRaw = forcedPeriod ?? (periodCol ? String(record[periodCol] ?? "").trim() : "");
    const engineRaw = engineCol ? String(record[engineCol] ?? "") : "";
    const modelRaw = modelCol ? String(record[modelCol] ?? "") : "";
    const routeRaw = routeCol ? String(record[routeCol] ?? "").trim() : "";

    // Strict metric separation (F1): each channel parses ONLY its own column.
    // Missing/blank/placeholder mention is `null` (unknown), never `false`, never aliased from cited or rank.
    const mentioned = mentionedCol ? parseMentionValue(record[mentionedCol]) : null;
    const cited = citedCol ? parseCitationValue(record[citedCol], isCitedUrlCol) : null;
    const rank = rankCol ? parseRank(record[rankCol]) : null;

    normalized.push({
      rowIndex: i + 1,
      period: periodRaw || "Unspecified",
      question: questionRaw,
      questionKey: normalizeQuestion(questionRaw),
      engine: normalizeEngine(engineRaw),
      model: normalizeModel(modelRaw),
      route: normalizeRoute(routeRaw),
      mentioned,
      cited,
      rank,
    });
  }

  const distinctPeriods = [...new Set(normalized.map((r) => r.period))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
  if (distinctPeriods.length < 2) {
    throw new Error(
      "Only one period found. Load a combined export with two dates/periods, or load separate Before and After files.",
    );
  }

  const periodALabel = distinctPeriods[0];
  const periodBLabel = distinctPeriods[distinctPeriods.length - 1];
  if (distinctPeriods.length > 2) {
    warnings.push(
      `Found ${distinctPeriods.length} periods in this file — comparing earliest (${periodALabel}) against latest (${periodBLabel}).`,
    );
  }

  const rowsA = normalized.filter((r) => r.period === periodALabel);
  const rowsB = normalized.filter((r) => r.period === periodBLabel);

  // Raw per-channel statistics (unknown values are NEVER counted in denominators).
  const mentionKnownA = rowsA.filter((r) => r.mentioned !== null);
  const mentionKnownB = rowsB.filter((r) => r.mentioned !== null);
  const mentionUnknownRowsA = rowsA.length - mentionKnownA.length;
  const mentionUnknownRowsB = rowsB.length - mentionKnownB.length;
  const mentionRawRateA =
    mentionKnownA.length > 0
      ? pct(mentionKnownA.filter((r) => r.mentioned === true).length, mentionKnownA.length)
      : null;
  const mentionRawRateB =
    mentionKnownB.length > 0
      ? pct(mentionKnownB.filter((r) => r.mentioned === true).length, mentionKnownB.length)
      : null;
  const mentionRawDeltaPts =
    mentionRawRateA !== null && mentionRawRateB !== null ? round1(mentionRawRateB - mentionRawRateA) : null;

  const citationKnownA = rowsA.filter((r) => r.cited !== null);
  const citationKnownB = rowsB.filter((r) => r.cited !== null);
  const citationUnknownRowsA = rowsA.length - citationKnownA.length;
  const citationUnknownRowsB = rowsB.length - citationKnownB.length;
  const citationRawRateA =
    citationKnownA.length > 0
      ? pct(citationKnownA.filter((r) => r.cited === true).length, citationKnownA.length)
      : null;
  const citationRawRateB =
    citationKnownB.length > 0
      ? pct(citationKnownB.filter((r) => r.cited === true).length, citationKnownB.length)
      : null;
  const citationRawDeltaPts =
    citationRawRateA !== null && citationRawRateB !== null ? round1(citationRawRateB - citationRawRateA) : null;

  const rankValuesA = rowsA.map((r) => r.rank).filter((v) => v !== null);
  const rankValuesB = rowsB.map((r) => r.rank).filter((v) => v !== null);
  const rankUnknownRowsA = rowsA.length - rankValuesA.length;
  const rankUnknownRowsB = rowsB.length - rankValuesB.length;
  const rankRawMeanA = mean(rankValuesA);
  const rankRawMeanB = mean(rankValuesB);
  const rankRawMeanDelta =
    rankRawMeanA !== null && rankRawMeanB !== null ? round1(rankRawMeanB - rankRawMeanA) : null;
  const rankRawMedianA = median(rankValuesA);
  const rankRawMedianB = median(rankValuesB);
  const rankRawMedianDelta =
    rankRawMedianA !== null && rankRawMedianB !== null ? round1(rankRawMedianB - rankRawMedianA) : null;

  if (mentionedCol && (mentionUnknownRowsA > 0 || mentionUnknownRowsB > 0)) {
    const parts = [];
    if (mentionUnknownRowsA > 0) parts.push(`${mentionUnknownRowsA} in ${periodALabel}`);
    if (mentionUnknownRowsB > 0) parts.push(`${mentionUnknownRowsB} in ${periodBLabel}`);
    warnings.push(
      `Missing mention values (${parts.join(", ")}) were treated as unknown (null), never false, and excluded from mention denominators.`,
    );
  }
  if (citedCol && (citationUnknownRowsA > 0 || citationUnknownRowsB > 0)) {
    const parts = [];
    if (citationUnknownRowsA > 0) parts.push(`${citationUnknownRowsA} in ${periodALabel}`);
    if (citationUnknownRowsB > 0) parts.push(`${citationUnknownRowsB} in ${periodBLabel}`);
    warnings.push(
      `Missing citation values (${parts.join(", ")}) were treated as unknown (null), never false, and excluded from citation denominators.`,
    );
  }
  if (rankCol && (rankUnknownRowsA > 0 || rankUnknownRowsB > 0)) {
    const parts = [];
    if (rankUnknownRowsA > 0) parts.push(`${rankUnknownRowsA} in ${periodALabel}`);
    if (rankUnknownRowsB > 0) parts.push(`${rankUnknownRowsB} in ${periodBLabel}`);
    warnings.push(
      `Missing rank values (${parts.join(", ")}) were treated as unknown (null), never coerced to unmentioned or a numeric rank.`,
    );
  }

  // Fold every run of a question on an engine into one cell per period, so repeats
  // count in full and the result never depends on row order.
  const collectCells = (rows) => {
    const cells = new Map();
    for (const row of rows) {
      const key = `${row.questionKey}|||${row.engine}`;
      let cell = cells.get(key);
      if (!cell) {
        cell = {
          question: row.question,
          engine: row.engine,
          runs: 0,
          mentions: 0,
          mentionKnownRuns: 0,
          mentionUnknownRuns: 0,
          citations: 0,
          citationKnownRuns: 0,
          citationUnknownRuns: 0,
          ranks: [],
          rankSum: 0,
          rankKnownRuns: 0,
          rankUnknownRuns: 0,
          models: new Set(),
          routes: new Set(),
        };
        cells.set(key, cell);
      }
      if (row.question < cell.question) cell.question = row.question;
      cell.runs += 1;

      if (row.mentioned === null) {
        cell.mentionUnknownRuns += 1;
      } else {
        cell.mentionKnownRuns += 1;
        if (row.mentioned) cell.mentions += 1;
      }

      if (row.cited === null) {
        cell.citationUnknownRuns += 1;
      } else {
        cell.citationKnownRuns += 1;
        if (row.cited) cell.citations += 1;
      }

      if (row.rank === null) {
        cell.rankUnknownRuns += 1;
      } else {
        cell.rankKnownRuns += 1;
        cell.ranks.push(row.rank);
        cell.rankSum += row.rank;
      }

      cell.models.add(row.model);
      cell.routes.add(row.route);
    }
    return cells;
  };

  const cellsA = collectCells(rowsA);
  const cellsB = collectCells(rowsB);
  const joined = (values) => [...values].sort().join(", ");
  const knownProvenance = (cell) =>
    cell.engine !== UNKNOWN && !cell.models.has(UNKNOWN) && !cell.routes.has(UNKNOWN);
  const shareRunCount = (hits, runs) => `${hits} of ${runs} run${runs === 1 ? "" : "s"}`;

  const allKeys = [...new Set([...cellsA.keys(), ...cellsB.keys()])].sort();

  const diagnostics = [];
  let driftAffectedCount = 0;
  let provenanceUnknownCount = 0;
  let panelTurnoverCount = 0;
  let repeatedCellCount = 0;
  let runCountChangedCount = 0;
  let repeatedMatchedCount = 0;

  let mentionMatchedCount = 0;
  let mentionMatchedShareA = 0;
  let mentionMatchedShareB = 0;
  let mentionUnknownCellCount = 0;
  let mentionObservedDrops = 0;
  let mentionObservedGains = 0;
  let mentionUnchanged = 0;

  let citationMatchedCount = 0;
  let citationMatchedShareA = 0;
  let citationMatchedShareB = 0;
  let citationUnknownCellCount = 0;
  let citationObservedDrops = 0;
  let citationObservedGains = 0;
  let citationUnchanged = 0;

  let rankMatchedCount = 0;
  const rankMatchedCellMeansA = [];
  const rankMatchedCellMeansB = [];
  let rankUnknownCellCount = 0;
  let rankObservedDrops = 0;
  let rankObservedGains = 0;
  let rankUnchanged = 0;

  const engineMatchedMap = new Map();
  const getEngineAcc = (engine) => {
    let acc = engineMatchedMap.get(engine);
    if (!acc) {
      acc = { matchedCount: 0, shareA: 0, shareB: 0, rankCellMeansA: [], rankCellMeansB: [] };
      engineMatchedMap.set(engine, acc);
    }
    return acc;
  };

  for (const key of allKeys) {
    const a = cellsA.get(key);
    const b = cellsB.get(key);
    const cell = b ?? a;
    if ((a?.runs ?? 0) > 1 || (b?.runs ?? 0) > 1) repeatedCellCount += 1;

    const aRankMean = a && a.rankKnownRuns > 0 ? round1(a.rankSum / a.rankKnownRuns) : null;
    const bRankMean = b && b.rankKnownRuns > 0 ? round1(b.rankSum / b.rankKnownRuns) : null;
    const aRankMedian = a ? median(a.ranks) : null;
    const bRankMedian = b ? median(b.ranks) : null;

    const row = {
      id: key,
      question: cell.question,
      engine: cell.engine,
      periodAModel: a ? joined(a.models) : null,
      periodBModel: b ? joined(b.models) : null,
      periodARoute: a ? joined(a.routes) : null,
      periodBRoute: b ? joined(b.routes) : null,
      periodARuns: a?.runs ?? 0,
      periodBRuns: b?.runs ?? 0,
      periodAMentions: a && a.mentionKnownRuns > 0 ? a.mentions : null,
      periodBMentions: b && b.mentionKnownRuns > 0 ? b.mentions : null,
      periodAMentionKnownRuns: a?.mentionKnownRuns ?? 0,
      periodBMentionKnownRuns: b?.mentionKnownRuns ?? 0,
      periodACitations: a && a.citationKnownRuns > 0 ? a.citations : null,
      periodBCitations: b && b.citationKnownRuns > 0 ? b.citations : null,
      periodACitationKnownRuns: a?.citationKnownRuns ?? 0,
      periodBCitationKnownRuns: b?.citationKnownRuns ?? 0,
      periodARankMean: aRankMean,
      periodBRankMean: bRankMean,
      periodARankMedian: aRankMedian,
      periodBRankMedian: bRankMedian,
      periodARankKnownRuns: a?.rankKnownRuns ?? 0,
      periodBRankKnownRuns: b?.rankKnownRuns ?? 0,
    };

    if (!b) {
      panelTurnoverCount += 1;
      diagnostics.push({
        ...row,
        category: "panel_removed",
        reason: `Prompt was present in ${periodALabel} but missing from ${periodBLabel} (panel turnover).`,
      });
      continue;
    }

    if (!a) {
      panelTurnoverCount += 1;
      diagnostics.push({
        ...row,
        category: "panel_added",
        reason: `Prompt was added in ${periodBLabel} with no baseline in ${periodALabel} (panel turnover).`,
      });
      continue;
    }

    if (!knownProvenance(a) || !knownProvenance(b)) {
      provenanceUnknownCount += 1;
      const missingIn = [knownProvenance(a) ? null : periodALabel, knownProvenance(b) ? null : periodBLabel]
        .filter(Boolean)
        .join(" and ");
      diagnostics.push({
        ...row,
        category: "provenance_unknown",
        reason: `Not a strict match: engine, model or route is missing in ${missingIn}, so a silent switch cannot be ruled out.`,
      });
      continue;
    }

    const modelA = joined(a.models);
    const modelB = joined(b.models);
    const routeA = joined(a.routes);
    const routeB = joined(b.routes);

    if (modelA !== modelB || routeA !== routeB || a.models.size > 1 || a.routes.size > 1) {
      driftAffectedCount += 1;
      const changes = [];
      if (routeA !== routeB) changes.push(`route metadata changed (${routeA} → ${routeB})`);
      if (modelA !== modelB) changes.push(`model version changed (${modelA} → ${modelB})`);
      if (changes.length === 0) changes.push(`runs mix models or routes within each period (${modelA}; ${routeA})`);
      diagnostics.push({
        ...row,
        category: "route_or_model_drift",
        reason: `Not apples-to-apples: ${changes.join(" and ")}.`,
      });
      continue;
    }

    const engineAcc = getEngineAcc(b.engine);

    const mentionComplete =
      mentionedCol !== null &&
      a.mentionKnownRuns > 0 &&
      b.mentionKnownRuns > 0 &&
      a.mentionUnknownRuns === 0 &&
      b.mentionUnknownRuns === 0;
    if (mentionComplete) {
      mentionMatchedCount += 1;
      mentionMatchedShareA += a.mentions / a.mentionKnownRuns;
      mentionMatchedShareB += b.mentions / b.mentionKnownRuns;
      const mShift = b.mentions * a.mentionKnownRuns - a.mentions * b.mentionKnownRuns;
      if (mShift < 0) mentionObservedDrops += 1;
      else if (mShift > 0) mentionObservedGains += 1;
      else mentionUnchanged += 1;
    } else {
      mentionUnknownCellCount += 1;
    }

    const citationComplete =
      citedCol !== null &&
      a.citationKnownRuns > 0 &&
      b.citationKnownRuns > 0 &&
      a.citationUnknownRuns === 0 &&
      b.citationUnknownRuns === 0;
    if (citationComplete) {
      citationMatchedCount += 1;
      citationMatchedShareA += a.citations / a.citationKnownRuns;
      citationMatchedShareB += b.citations / b.citationKnownRuns;
      const cShift = b.citations * a.citationKnownRuns - a.citations * b.citationKnownRuns;
      if (cShift < 0) citationObservedDrops += 1;
      else if (cShift > 0) citationObservedGains += 1;
      else citationUnchanged += 1;
    } else if (citedCol !== null) {
      citationUnknownCellCount += 1;
    }

    const rankComplete =
      rankCol !== null &&
      a.rankKnownRuns > 0 &&
      b.rankKnownRuns > 0 &&
      a.rankUnknownRuns === 0 &&
      b.rankUnknownRuns === 0;
    if (rankComplete) {
      const cellMeanA = a.rankSum / a.rankKnownRuns;
      const cellMeanB = b.rankSum / b.rankKnownRuns;
      rankMatchedCount += 1;
      rankMatchedCellMeansA.push(cellMeanA);
      rankMatchedCellMeansB.push(cellMeanB);
      engineAcc.rankCellMeansA.push(cellMeanA);
      engineAcc.rankCellMeansB.push(cellMeanB);
      const rShift = b.rankSum * a.rankKnownRuns - a.rankSum * b.rankKnownRuns;
      if (rShift > 0) rankObservedDrops += 1;
      else if (rShift < 0) rankObservedGains += 1;
      else rankUnchanged += 1;
    } else if (rankCol !== null) {
      rankUnknownCellCount += 1;
    }

    const primaryComplete =
      primaryMetric === "mention"
        ? mentionComplete
        : primaryMetric === "citation"
          ? citationComplete
          : rankComplete;

    if (!primaryComplete) {
      const aMissing =
        primaryMetric === "mention"
          ? a.mentionUnknownRuns > 0 || a.mentionKnownRuns === 0
          : primaryMetric === "citation"
            ? a.citationUnknownRuns > 0 || a.citationKnownRuns === 0
            : a.rankUnknownRuns > 0 || a.rankKnownRuns === 0;
      const bMissing =
        primaryMetric === "mention"
          ? b.mentionUnknownRuns > 0 || b.mentionKnownRuns === 0
          : primaryMetric === "citation"
            ? b.citationUnknownRuns > 0 || b.citationKnownRuns === 0
            : b.rankUnknownRuns > 0 || b.rankKnownRuns === 0;
      const missingIn = [aMissing ? periodALabel : null, bMissing ? periodBLabel : null]
        .filter(Boolean)
        .join(" and ");
      const noun = metricNoun(primaryMetric);
      const noCoerceNote =
        primaryMetric === "rank"
          ? "a missing rank is unknown and never coerced to unmentioned or a numeric rank"
          : `a missing ${noun} value is unknown and never coerced to false`;
      diagnostics.push({
        ...row,
        category: "metric_unknown",
        reason: `Not comparable on ${metricDisplayName(primaryMetric)}: ${noun} value is missing in ${missingIn} (${noCoerceNote}).`,
      });
      continue;
    }

    if (a.runs !== b.runs) runCountChangedCount += 1;
    if (a.runs > 1 || b.runs > 1) repeatedMatchedCount += 1;
    engineAcc.matchedCount += 1;

    const onePair =
      a.runs === 1 && b.runs === 1 ? " One run per period: an observed change, not confirmed movement." : "";

    let category = "matched_unchanged";
    let reason;

    if (primaryMetric === "mention") {
      engineAcc.shareA += a.mentions / a.mentionKnownRuns;
      engineAcc.shareB += b.mentions / b.mentionKnownRuns;
      const counts = `mentioned in ${shareRunCount(a.mentions, a.mentionKnownRuns)} → ${shareRunCount(b.mentions, b.mentionKnownRuns)}`;
      const shift = b.mentions * a.mentionKnownRuns - a.mentions * b.mentionKnownRuns;
      if (shift < 0) {
        category = "matched_observed_drop";
        reason = `Observed drop on matched (${b.engine}, ${modelB}, ${routeB}) cell: ${counts}.${onePair}`;
      } else if (shift > 0) {
        category = "matched_observed_gain";
        reason = `Observed gain on matched (${b.engine}, ${modelB}, ${routeB}) cell: ${counts}.${onePair}`;
      } else {
        reason = `Same engine, model (${modelB}) and route (${routeB}): ${counts}.`;
      }
    } else if (primaryMetric === "citation") {
      engineAcc.shareA += a.citations / a.citationKnownRuns;
      engineAcc.shareB += b.citations / b.citationKnownRuns;
      const counts = `cited in ${shareRunCount(a.citations, a.citationKnownRuns)} → ${shareRunCount(b.citations, b.citationKnownRuns)}`;
      const shift = b.citations * a.citationKnownRuns - a.citations * b.citationKnownRuns;
      if (shift < 0) {
        category = "matched_observed_drop";
        reason = `Observed citation drop on matched (${b.engine}, ${modelB}, ${routeB}) cell: ${counts}.${onePair}`;
      } else if (shift > 0) {
        category = "matched_observed_gain";
        reason = `Observed citation gain on matched (${b.engine}, ${modelB}, ${routeB}) cell: ${counts}.${onePair}`;
      } else {
        reason = `Same engine, model (${modelB}) and route (${routeB}): ${counts}.`;
      }
    } else {
      const rankDesc = `mean rank #${aRankMean} → #${bRankMean} (${a.rankKnownRuns} run${a.rankKnownRuns === 1 ? "" : "s"} → ${b.rankKnownRuns} run${b.rankKnownRuns === 1 ? "" : "s"}; lower is better)`;
      const rShift = b.rankSum * a.rankKnownRuns - a.rankSum * b.rankKnownRuns;
      if (rShift > 0) {
        category = "matched_observed_drop";
        reason = `Observed rank drop on matched (${b.engine}, ${modelB}, ${routeB}) cell: ${rankDesc}.${onePair}`;
      } else if (rShift < 0) {
        category = "matched_observed_gain";
        reason = `Observed rank gain on matched (${b.engine}, ${modelB}, ${routeB}) cell: ${rankDesc}.${onePair}`;
      } else {
        reason = `Same engine, model (${modelB}) and route (${routeB}): ${rankDesc}.`;
      }
    }

    diagnostics.push({ ...row, category, reason });
  }

  if (repeatedCellCount > 0) {
    const repeatedMetricLabel =
      primaryMetric === "rank" ? "mean rank" : metricDisplayName(primaryMetric);
    warnings.push(
      `${repeatedCellCount} question/engine cells have repeated runs within a period; each compares its ${repeatedMetricLabel} across all runs (run counts shown), independent of row order.`,
    );
  }

  const mentionMatchedRateA =
    mentionMatchedCount > 0 ? pct(mentionMatchedShareA, mentionMatchedCount) : null;
  const mentionMatchedRateB =
    mentionMatchedCount > 0 ? pct(mentionMatchedShareB, mentionMatchedCount) : null;
  const mentionMatchedDeltaPts =
    mentionMatchedRateA !== null && mentionMatchedRateB !== null
      ? round1(mentionMatchedRateB - mentionMatchedRateA)
      : null;

  const citationMatchedRateA =
    citationMatchedCount > 0 ? pct(citationMatchedShareA, citationMatchedCount) : null;
  const citationMatchedRateB =
    citationMatchedCount > 0 ? pct(citationMatchedShareB, citationMatchedCount) : null;
  const citationMatchedDeltaPts =
    citationMatchedRateA !== null && citationMatchedRateB !== null
      ? round1(citationMatchedRateB - citationMatchedRateA)
      : null;

  const rankMatchedMeanA = mean(rankMatchedCellMeansA);
  const rankMatchedMeanB = mean(rankMatchedCellMeansB);
  const rankMatchedMeanDelta =
    rankMatchedMeanA !== null && rankMatchedMeanB !== null
      ? round1(rankMatchedMeanB - rankMatchedMeanA)
      : null;
  const rankMatchedMedianA = median(rankMatchedCellMeansA);
  const rankMatchedMedianB = median(rankMatchedCellMeansB);
  const rankMatchedMedianDelta =
    rankMatchedMedianA !== null && rankMatchedMedianB !== null
      ? round1(rankMatchedMedianB - rankMatchedMedianA)
      : null;

  const metrics = {
    mention: {
      present: mentionedCol !== null,
      column: mentionedCol,
      periodAKnownRows: mentionKnownA.length,
      periodAUnknownRows: mentionUnknownRowsA,
      periodBKnownRows: mentionKnownB.length,
      periodBUnknownRows: mentionUnknownRowsB,
      rawRateA: mentionRawRateA,
      rawRateB: mentionRawRateB,
      rawDeltaPts: mentionRawDeltaPts,
      matchedCount: mentionMatchedCount,
      unknownCellCount: mentionUnknownCellCount,
      matchedRateA: mentionMatchedRateA,
      matchedRateB: mentionMatchedRateB,
      matchedDeltaPts: mentionMatchedDeltaPts,
      observedDropsCount: mentionObservedDrops,
      observedGainsCount: mentionObservedGains,
      unchangedCount: mentionUnchanged,
    },
    citation: {
      present: citedCol !== null,
      column: citedCol,
      periodAKnownRows: citationKnownA.length,
      periodAUnknownRows: citationUnknownRowsA,
      periodBKnownRows: citationKnownB.length,
      periodBUnknownRows: citationUnknownRowsB,
      rawRateA: citationRawRateA,
      rawRateB: citationRawRateB,
      rawDeltaPts: citationRawDeltaPts,
      matchedCount: citationMatchedCount,
      unknownCellCount: citationUnknownCellCount,
      matchedRateA: citationMatchedRateA,
      matchedRateB: citationMatchedRateB,
      matchedDeltaPts: citationMatchedDeltaPts,
      observedDropsCount: citationObservedDrops,
      observedGainsCount: citationObservedGains,
      unchangedCount: citationUnchanged,
    },
    rank: {
      present: rankCol !== null,
      column: rankCol,
      direction: "lower_is_better",
      periodAKnownRows: rankValuesA.length,
      periodAUnknownRows: rankUnknownRowsA,
      periodBKnownRows: rankValuesB.length,
      periodBUnknownRows: rankUnknownRowsB,
      rawMeanA: rankRawMeanA,
      rawMeanB: rankRawMeanB,
      rawMeanDelta: rankRawMeanDelta,
      rawMedianA: rankRawMedianA,
      rawMedianB: rankRawMedianB,
      rawMedianDelta: rankRawMedianDelta,
      matchedCount: rankMatchedCount,
      unknownCellCount: rankUnknownCellCount,
      matchedMeanA: rankMatchedMeanA,
      matchedMeanB: rankMatchedMeanB,
      matchedMeanDelta: rankMatchedMeanDelta,
      matchedMedianA: rankMatchedMedianA,
      matchedMedianB: rankMatchedMedianB,
      matchedMedianDelta: rankMatchedMedianDelta,
      observedDropsCount: rankObservedDrops,
      observedGainsCount: rankObservedGains,
      unchangedCount: rankUnchanged,
    },
  };

  const matchedCount =
    primaryMetric === "mention"
      ? mentionMatchedCount
      : primaryMetric === "citation"
        ? citationMatchedCount
        : rankMatchedCount;
  const metricUnknownCount =
    primaryMetric === "mention"
      ? mentionUnknownCellCount
      : primaryMetric === "citation"
        ? citationUnknownCellCount
        : rankUnknownCellCount;
  const observedDropsCount =
    primaryMetric === "mention"
      ? mentionObservedDrops
      : primaryMetric === "citation"
        ? citationObservedDrops
        : rankObservedDrops;
  const observedGainsCount =
    primaryMetric === "mention"
      ? mentionObservedGains
      : primaryMetric === "citation"
        ? citationObservedGains
        : rankObservedGains;
  const unchangedCount =
    primaryMetric === "mention"
      ? mentionUnchanged
      : primaryMetric === "citation"
        ? citationUnchanged
        : rankUnchanged;

  const rawRateA =
    primaryMetric === "mention"
      ? mentionRawRateA
      : primaryMetric === "citation"
        ? citationRawRateA
        : null;
  const rawRateB =
    primaryMetric === "mention"
      ? mentionRawRateB
      : primaryMetric === "citation"
        ? citationRawRateB
        : null;
  const rawDeltaPts =
    primaryMetric === "mention"
      ? mentionRawDeltaPts
      : primaryMetric === "citation"
        ? citationRawDeltaPts
        : null;
  const matchedRateA =
    primaryMetric === "mention"
      ? mentionMatchedRateA
      : primaryMetric === "citation"
        ? citationMatchedRateA
        : null;
  const matchedRateB =
    primaryMetric === "mention"
      ? mentionMatchedRateB
      : primaryMetric === "citation"
        ? citationMatchedRateB
        : null;
  const matchedDeltaPts =
    primaryMetric === "mention"
      ? mentionMatchedDeltaPts
      : primaryMetric === "citation"
        ? citationMatchedDeltaPts
        : null;

  const totalUniqueCells = allKeys.length;
  const comparableCoveragePct = pct(matchedCount, totalUniqueCells);

  const noiseBand =
    primaryMetric === "rank"
      ? noiseBandNotEstimated(
          "Not estimated: the paired Agresti-Min proportion interval applies to binary share metrics, not ordinal rank.",
        )
      : repeatedMatchedCount === 0
        ? computePairedNoiseBand(matchedCount, observedDropsCount, observedGainsCount, matchedDeltaPts)
        : noiseBandNotEstimated(
            `Not estimated: ${repeatedMatchedCount} of ${matchedCount} matched cells have repeated runs, and the paired interval assumes one run per cell per period.`,
          );

  const engineNames = [
    ...new Set([...rowsA.map((r) => r.engine), ...rowsB.map((r) => r.engine)]),
  ].sort();

  const matchedEngineEvents = matchEngineEventsForWindow(
    periodALabel,
    periodBLabel,
    engineNames,
    normalized,
    input.engineEvents ?? VERIFIED_EXTERNAL_ENGINE_EVENTS,
  );

  const engines = engineNames.map((engine) => {
    const eA = rowsA.filter((r) => r.engine === engine);
    const eB = rowsB.filter((r) => r.engine === engine);
    const eDiags = diagnostics.filter((d) => d.engine === engine);
    const eDrift = eDiags.filter((d) => d.category === "route_or_model_drift").length;
    const acc = engineMatchedMap.get(engine);

    let eRawA = null;
    let eRawB = null;
    if (primaryMetric === "mention") {
      const kA = eA.filter((r) => r.mentioned !== null);
      const kB = eB.filter((r) => r.mentioned !== null);
      eRawA = kA.length > 0 ? pct(kA.filter((r) => r.mentioned === true).length, kA.length) : null;
      eRawB = kB.length > 0 ? pct(kB.filter((r) => r.mentioned === true).length, kB.length) : null;
    } else if (primaryMetric === "citation") {
      const kA = eA.filter((r) => r.cited !== null);
      const kB = eB.filter((r) => r.cited !== null);
      eRawA = kA.length > 0 ? pct(kA.filter((r) => r.cited === true).length, kA.length) : null;
      eRawB = kB.length > 0 ? pct(kB.filter((r) => r.cited === true).length, kB.length) : null;
    }

    const eMatchedCount = acc?.matchedCount ?? 0;
    const eMatchedA =
      primaryMetric !== "rank" && acc && acc.matchedCount > 0
        ? pct(acc.shareA, acc.matchedCount)
        : null;
    const eMatchedB =
      primaryMetric !== "rank" && acc && acc.matchedCount > 0
        ? pct(acc.shareB, acc.matchedCount)
        : null;

    const eRankRawA = rankCol
      ? mean(eA.map((r) => r.rank).filter((v) => v !== null))
      : null;
    const eRankRawB = rankCol
      ? mean(eB.map((r) => r.rank).filter((v) => v !== null))
      : null;
    const eRankMatchedA = acc && acc.rankCellMeansA.length > 0 ? mean(acc.rankCellMeansA) : null;
    const eRankMatchedB = acc && acc.rankCellMeansB.length > 0 ? mean(acc.rankCellMeansB) : null;

    return {
      engine,
      periodARows: eA.length,
      periodBRows: eB.length,
      rawRateA: eRawA,
      rawRateB: eRawB,
      rawDeltaPts: eRawA !== null && eRawB !== null ? round1(eRawB - eRawA) : null,
      matchedCount: eMatchedCount,
      matchedRateA: eMatchedA,
      matchedRateB: eMatchedB,
      matchedDeltaPts:
        eMatchedA !== null && eMatchedB !== null ? round1(eMatchedB - eMatchedA) : null,
      rawRankMeanA: eRankRawA,
      rawRankMeanB: eRankRawB,
      rawRankMeanDelta:
        eRankRawA !== null && eRankRawB !== null ? round1(eRankRawB - eRankRawA) : null,
      matchedRankMeanA: eRankMatchedA,
      matchedRankMeanB: eRankMatchedB,
      matchedRankMeanDelta:
        eRankMatchedA !== null && eRankMatchedB !== null
          ? round1(eRankMatchedB - eRankMatchedA)
          : null,
      driftCount: eDrift,
    };
  });

  const priority = {
    route_or_model_drift: 1,
    provenance_unknown: 2,
    metric_unknown: 3,
    matched_observed_drop: 4,
    matched_observed_gain: 5,
    panel_removed: 6,
    panel_added: 7,
    matched_unchanged: 8,
  };
  diagnostics.sort(
    (x, y) => priority[x.category] - priority[y.category] || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0),
  );

  const signed = (n) => `${n > 0 ? "+" : ""}${n} pts`;
  const signedOrUnknown = (n) => (n === null ? "n/a (missing period baseline)" : signed(n));
  const signedPos = (n) => `${n > 0 ? "+" : ""}${n} positions`;
  const signedPosOrUnknown = (n) =>
    n === null ? "n/a (missing period baseline)" : signedPos(n);

  const excludedCount =
    driftAffectedCount + provenanceUnknownCount + metricUnknownCount + panelTurnoverCount;
  const unknownClause =
    metricUnknownCount > 0
      ? primaryMetric === "rank"
        ? `, ${metricUnknownCount} lacked a numeric rank value (treated as unknown, never coerced to unmentioned)`
        : `, ${metricUnknownCount} lacked a recorded ${metricNoun(primaryMetric)} value (treated as unknown, never false)`
      : "";
  const outside =
    excludedCount === 0
      ? `All ${matchedCount} cells matched on the same known engine, model and route, none excluded.`
      : `${excludedCount} of ${totalUniqueCells} cells are outside the match: ${driftAffectedCount} changed model or route, ${provenanceUnknownCount} lacked engine, model or route provenance${unknownClause}, and ${panelTurnoverCount} changed prompts (${comparableCoveragePct}% comparable coverage).`;
  const hasObservedCellMovement = observedDropsCount > 0 || observedGainsCount > 0;
  const runNote =
    repeatedCellCount === 0
      ? hasObservedCellMovement
        ? " Each cell is one run per period: an observed change, not confirmed movement."
        : " Each cell is one run per period: no change was observed on matched cells."
      : ` ${repeatedCellCount} cells have repeated runs and ${runCountChangedCount} matched cells changed run count between periods; run counts are in the ledger.`;

  let verdictLevel;
  let verdictHeadline;
  let verdictDetail;

  if (primaryMetric === "rank") {
    const rankInsufficient = rankMatchedMeanDelta === null || comparableCoveragePct < 20;
    if (rankInsufficient) {
      verdictLevel = "insufficient_overlap";
      verdictHeadline = "These two periods cannot be compared apples-to-apples on rank.";
      const periodRankContext =
        rankRawMeanA !== null || rankRawMeanB !== null
          ? ` Observed raw ranks: ${periodALabel} ${rankRawMeanA !== null ? `mean #${rankRawMeanA} (n=${rankValuesA.length})` : "no numeric ranks"}, ${periodBLabel} ${rankRawMeanB !== null ? `mean #${rankRawMeanB} (n=${rankValuesB.length})` : "no numeric ranks"}.`
          : "";
      verdictDetail = `Only ${comparableCoveragePct}% of cells (${matchedCount} of ${totalUniqueCells}) share the same question, known engine, model, and route, and numeric rank values in both periods. ${driftAffectedCount} shifted model/route, ${provenanceUnknownCount} lacked engine, model, or route provenance${unknownClause}, and ${panelTurnoverCount} changed prompts between periods.${periodRankContext}`;
    } else if (
      excludedCount === 0 &&
      observedDropsCount === 0 &&
      observedGainsCount === 0 &&
      rankRawMeanDelta !== null &&
      rankRawMeanDelta !== 0
    ) {
      verdictLevel = "run_mix";
      verdictHeadline = `Every matched cell kept its rank; the rank headline's ${signedPos(rankRawMeanDelta)} is a different mix of runs, not engine or brand movement.`;
      verdictDetail = `${outside} Matched mean rank #${rankMatchedMeanA} → #${rankMatchedMeanB}, raw mean rank #${rankRawMeanA} → #${rankRawMeanB}: the raw mean pools every run, the matched mean weighs each cell once.${runNote}`;
    } else if (excludedCount === 0 && rankRawMeanDelta !== null && rankRawMeanDelta === rankMatchedMeanDelta) {
      verdictLevel = "observed_change";
      verdictHeadline =
        Math.abs(rankMatchedMeanDelta) >= 0.5
          ? "This rank shift also shows on strictly matched cells."
          : "Your rank is stable on matched prompts.";
      verdictDetail = hasObservedCellMovement
        ? `All ${matchedCount} compared cells ran on the same known engine, model, and route, with mean rank moving #${rankMatchedMeanA} → #${rankMatchedMeanB} (${signedPos(rankMatchedMeanDelta)}; median #${rankMatchedMedianA} → #${rankMatchedMedianB}; lower is better).${runNote}`
        : `All ${matchedCount} compared cells ran on the same known engine, model, and route with no observed rank change (mean #${rankMatchedMeanA} → #${rankMatchedMeanB}; median #${rankMatchedMedianA} → #${rankMatchedMedianB}; lower is better).${runNote}`;
    } else {
      verdictLevel = "mixed";
      verdictHeadline = `The raw mean rank moved ${signedPosOrUnknown(rankRawMeanDelta)}; the ${matchedCount} strictly matched cells moved ${signedPos(rankMatchedMeanDelta)} (lower is better).`;
      verdictDetail = `${outside}${runNote}`;
    }
  } else {
    const isCitation = primaryMetric === "citation";
    if (matchedDeltaPts === null || comparableCoveragePct < 20) {
      verdictLevel = "insufficient_overlap";
      verdictHeadline = isCitation
        ? "These two periods cannot be compared apples-to-apples on citation share."
        : "These two periods cannot be compared apples-to-apples.";
      verdictDetail =
        metricUnknownCount > 0
          ? `Only ${comparableCoveragePct}% of cells (${matchedCount} of ${totalUniqueCells}) share the same question, known engine, model, and route, and recorded ${metricNoun(primaryMetric)} values in both periods. ${driftAffectedCount} shifted model/route, ${provenanceUnknownCount} lacked engine, model, or route provenance${unknownClause}, and ${panelTurnoverCount} changed prompts between periods.`
          : `Only ${comparableCoveragePct}% of cells (${matchedCount} of ${totalUniqueCells}) share the same question and known engine, model, and route. ${driftAffectedCount} shifted model/route, ${provenanceUnknownCount} lacked engine, model, or route provenance, and ${panelTurnoverCount} changed prompts between periods.`;
    } else if (
      excludedCount === 0 &&
      observedDropsCount === 0 &&
      observedGainsCount === 0 &&
      rawDeltaPts !== null &&
      rawDeltaPts !== 0
    ) {
      verdictLevel = "run_mix";
      verdictHeadline = isCitation
        ? `Every matched cell kept its citation share; the citation headline's ${signed(rawDeltaPts)} is a different mix of runs, not engine or brand movement.`
        : `Every matched cell kept its mention share; the headline's ${signed(rawDeltaPts)} is a different mix of runs, not engine or brand movement.`;
      verdictDetail = `${outside} Matched ${matchedRateA}% → ${matchedRateB}%, headline ${rawRateA}% → ${rawRateB}%: the headline pools every run, the matched rate weighs each cell once.${runNote}`;
    } else if (excludedCount === 0 && rawDeltaPts !== null && rawDeltaPts === matchedDeltaPts) {
      verdictLevel = "observed_change";
      if (isCitation) {
        verdictHeadline =
          Math.abs(matchedDeltaPts) >= 5
            ? "This citation shift also shows on strictly matched cells."
            : "Your citation share is stable on matched prompts.";
        verdictDetail = hasObservedCellMovement
          ? `All ${matchedCount} compared cells ran on the same known engine, model, and route, moving ${signed(matchedDeltaPts)} in citation share (${matchedRateA}% → ${matchedRateB}%).${runNote}`
          : `All ${matchedCount} compared cells ran on the same known engine, model, and route with no observed citation share change (${matchedRateA}% → ${matchedRateB}%).${runNote}`;
      } else {
        verdictHeadline =
          Math.abs(matchedDeltaPts) >= 5
            ? "This shift also shows on strictly matched cells."
            : "Your visibility is stable on matched prompts.";
        verdictDetail = hasObservedCellMovement
          ? `All ${matchedCount} compared cells ran on the same known engine, model, and route, moving ${signed(matchedDeltaPts)} (${matchedRateA}% → ${matchedRateB}%).${runNote}`
          : `All ${matchedCount} compared cells ran on the same known engine, model, and route with no observed mention change (${matchedRateA}% → ${matchedRateB}%).${runNote}`;
      }
    } else {
      verdictLevel = "mixed";
      verdictHeadline = isCitation
        ? `The citation headline moved ${signedOrUnknown(rawDeltaPts)}; the ${matchedCount} strictly matched cells moved ${signed(matchedDeltaPts)}.`
        : `The headline moved ${signedOrUnknown(rawDeltaPts)}; the ${matchedCount} strictly matched cells moved ${signed(matchedDeltaPts)}.`;
      verdictDetail = `${outside}${runNote}`;
    }
  }

  return {
    checkerVersion: REPORT_CHECKER_VERSION,
    vendor,
    primaryMetric,
    availableMetrics,
    periodALabel,
    periodBLabel,
    totalRows: normalized.length,
    periodARows: rowsA.length,
    periodBRows: rowsB.length,
    rawRateA,
    rawRateB,
    rawDeltaPts,
    matchedCount,
    matchedRateA,
    matchedRateB,
    matchedDeltaPts,
    comparableCoveragePct,
    driftAffectedCount,
    provenanceUnknownCount,
    metricUnknownCount,
    mentionUnknownCount: mentionUnknownCellCount,
    mentionUnknownRowsCount: mentionUnknownRowsA + mentionUnknownRowsB,
    panelTurnoverCount,
    observedDropsCount,
    observedGainsCount,
    unchangedCount,
    repeatedCellCount,
    metrics,
    noiseBand,
    matchedEngineEvents,
    verdictLevel,
    verdictHeadline,
    verdictDetail,
    engines,
    rows: diagnostics,
    warnings,
  };
}

function formatRowChannelState(row, period, primaryMetric, availableMetrics) {
  const runs = period === "A" ? row.periodARuns : row.periodBRuns;
  if (runs === 0) return "—";
  const model = (period === "A" ? row.periodAModel : row.periodBModel) ?? "?";
  const route = (period === "A" ? row.periodARoute : row.periodBRoute) ?? "?";
  const mentions = period === "A" ? row.periodAMentions : row.periodBMentions;
  const mentionKnown = period === "A" ? row.periodAMentionKnownRuns : row.periodBMentionKnownRuns;
  const citations = period === "A" ? row.periodACitations : row.periodBCitations;
  const citationKnown = period === "A" ? row.periodACitationKnownRuns : row.periodBCitationKnownRuns;
  const rankMean = period === "A" ? row.periodARankMean : row.periodBRankMean;
  const rankKnown = period === "A" ? row.periodARankKnownRuns : row.periodBRankKnownRuns;

  let primaryText;
  if (primaryMetric === "mention") {
    primaryText =
      mentionKnown === 0
        ? `Mention unknown (0/${runs} known)`
        : mentionKnown < runs
          ? `Mentioned ${mentions}/${mentionKnown} known (${runs - mentionKnown} unknown)`
          : `Mentioned ${mentions}/${runs}`;
  } else if (primaryMetric === "citation") {
    primaryText =
      citationKnown === 0
        ? `Citation unknown (0/${runs} known)`
        : citationKnown < runs
          ? `Cited ${citations}/${citationKnown} known (${runs - citationKnown} unknown)`
          : `Cited ${citations}/${runs}`;
  } else {
    primaryText =
      rankKnown === 0
        ? `Rank unknown (0/${runs} ranked)`
        : rankKnown < runs
          ? `Rank #${rankMean} (${rankKnown}/${runs} ranked)`
          : `Rank #${rankMean} (${runs}/${runs})`;
  }

  const extras = [];
  if (primaryMetric !== "citation" && availableMetrics.includes("citation")) {
    extras.push(citationKnown > 0 ? `Cited ${citations}/${citationKnown}` : "Cited unknown");
  }
  if (primaryMetric !== "rank" && availableMetrics.includes("rank")) {
    extras.push(rankMean !== null ? `Rank #${rankMean}` : "Rank unknown");
  }
  const extraSuffix = extras.length > 0 ? `; ${extras.join(", ")}` : "";
  return `${primaryText}${extraSuffix} (${model}, ${route})`;
}

export function generateClientMemoMarkdown(result, inputSha256Hex, engineLogVersion, options = {}) {
  const opts =
    engineLogVersion && typeof engineLogVersion === "object"
      ? engineLogVersion
      : { ...(options ?? {}), engineLogVersion };
  const resolvedLogVersion = opts.engineLogVersion ?? opts.changeLogId ?? null;
  const resolvedEventsSource = opts.engineEventsSource ?? null;
  const resolvedEventsAsOf = opts.engineEventsAsOf ?? null;
  const resolvedSignatureKid = opts.signatureKid ?? null;

  const sign = (n) => (n === null ? "n/a" : `${n > 0 ? "+" : ""}${n} pts`);
  const rateText = (n) => (n === null ? "unknown" : `${n}%`);
  const rankText = (n) => (n === null ? "unknown" : `#${n}`);
  const primaryLabel = metricDisplayName(result.primaryMetric);
  const primaryTitle =
    result.primaryMetric === "citation"
      ? "Citation Share"
      : result.primaryMetric === "rank"
        ? "Rank (lower is better)"
        : "Mention Share";

  const headlineRow =
    result.primaryMetric === "rank"
      ? `| Headline Mean Rank Change (Raw Export) | ${rankText(result.metrics.rank.rawMeanA)} → ${rankText(result.metrics.rank.rawMeanB)} (${formatRankDelta(result.metrics.rank.rawMeanDelta)}; median ${rankText(result.metrics.rank.rawMedianA)} → ${rankText(result.metrics.rank.rawMedianB)}) |`
      : `| Headline ${primaryTitle} Change (Raw Export) | ${rateText(result.rawRateA)} → ${rateText(result.rawRateB)} (${sign(result.rawDeltaPts)}) |`;

  const matchedRow =
    result.primaryMetric === "rank"
      ? `| Matched Apples-to-Apples Rank Change | ${result.metrics.rank.matchedMeanA !== null ? `${rankText(result.metrics.rank.matchedMeanA)} → ${rankText(result.metrics.rank.matchedMeanB)} (${formatRankDelta(result.metrics.rank.matchedMeanDelta)}; median ${rankText(result.metrics.rank.matchedMedianA)} → ${rankText(result.metrics.rank.matchedMedianB)})` : "Insufficient matched overlap"} |`
      : `| Matched Apples-to-Apples ${primaryTitle} Change | ${result.matchedRateA !== null ? `${rateText(result.matchedRateA)} → ${rateText(result.matchedRateB)} (${sign(result.matchedDeltaPts)})` : "Insufficient matched overlap"} |`;

  const channelRows = [];
  if (result.metrics.mention.present) {
    const m = result.metrics.mention;
    channelRows.push(
      `| Mention share | ${rateText(m.rawRateA)} → ${rateText(m.rawRateB)} (${sign(m.rawDeltaPts)}) | ${m.matchedRateA !== null ? `${rateText(m.matchedRateA)} → ${rateText(m.matchedRateB)} (${sign(m.matchedDeltaPts)}, n=${m.matchedCount})` : `Insufficient overlap (n=${m.matchedCount})`} | ${m.periodAUnknownRows + m.periodBUnknownRows} unknown rows |`,
    );
  } else {
    channelRows.push(
      `| Mention share | Held (no mention column in export) | Held (not inferred from citation or rank) | ${result.mentionUnknownRowsCount} rows without mention |`,
    );
  }
  if (result.metrics.citation.present) {
    const c = result.metrics.citation;
    channelRows.push(
      `| Citation share | ${rateText(c.rawRateA)} → ${rateText(c.rawRateB)} (${sign(c.rawDeltaPts)}) | ${c.matchedRateA !== null ? `${rateText(c.matchedRateA)} → ${rateText(c.matchedRateB)} (${sign(c.matchedDeltaPts)}, n=${c.matchedCount})` : `Insufficient overlap (n=${c.matchedCount})`} | ${c.periodAUnknownRows + c.periodBUnknownRows} unknown rows |`,
    );
  }
  if (result.metrics.rank.present) {
    const r = result.metrics.rank;
    channelRows.push(
      `| Rank (lower is better) | Mean ${rankText(r.rawMeanA)} → ${rankText(r.rawMeanB)} (${formatRankDelta(r.rawMeanDelta)}); median ${rankText(r.rawMedianA)} → ${rankText(r.rawMedianB)} | ${r.matchedMeanA !== null ? `Mean ${rankText(r.matchedMeanA)} → ${rankText(r.matchedMeanB)} (${formatRankDelta(r.matchedMeanDelta)}, n=${r.matchedCount}); median ${rankText(r.matchedMedianA)} → ${rankText(r.matchedMedianB)}` : `Insufficient overlap (n=${r.matchedCount})`} | ${r.periodAUnknownRows + r.periodBUnknownRows} unranked rows |`,
    );
  }

  const engineTable =
    result.primaryMetric === "rank"
      ? [
          "| Engine | Raw Mean Rank | Matched Mean Rank | Matched Cells | Drift Cells |",
          "| --- | --- | --- | --- | --- |",
          ...result.engines.map(
            (e) =>
              `| ${e.engine} | ${rankText(e.rawRankMeanA)} → ${rankText(e.rawRankMeanB)} (${formatRankDelta(e.rawRankMeanDelta)}) | ${e.matchedRankMeanA !== null ? `${rankText(e.matchedRankMeanA)} → ${rankText(e.matchedRankMeanB)} (${formatRankDelta(e.matchedRankMeanDelta)})` : "n/a"} | ${e.matchedCount} | ${e.driftCount} |`,
          ),
        ]
      : [
          `| Engine | Raw ${primaryTitle} Delta | Matched ${primaryTitle} Delta | Matched Cells | Drift Cells |`,
          "| --- | --- | --- | --- | --- |",
          ...result.engines.map(
            (e) =>
              `| ${e.engine} | ${sign(e.rawDeltaPts)} | ${sign(e.matchedDeltaPts)} | ${e.matchedCount} | ${e.driftCount} |`,
          ),
        ];

  const engineEventsSourceDetail = (() => {
    if (!resolvedEventsSource) return null;
    const parts = [`\`${resolvedEventsSource}\``];
    if (resolvedEventsSource === "live_verified") {
      parts.push(
        resolvedSignatureKid
          ? `(Ed25519 signature verified, kid \`${resolvedSignatureKid}\`)`
          : "(Ed25519 signature verified)",
      );
    } else if (resolvedEventsSource === "live_unverified") {
      parts.push("(live fetch succeeded; signature not verified)");
    } else if (resolvedEventsSource === "bundled_fallback") {
      parts.push(`(live fetch unavailable; fell back to bundled ${resolvedEventsAsOf ?? BUNDLED_ENGINE_EVENTS_AS_OF} snapshot)`);
    } else if (resolvedEventsSource === "bundled") {
      parts.push(`(offline bundled ${resolvedEventsAsOf ?? BUNDLED_ENGINE_EVENTS_AS_OF} snapshot; zero network calls)`);
    } else if (resolvedEventsSource === "local_file") {
      parts.push("(local JSON file; zero network calls)");
    }
    return parts.join(" ");
  })();

  const lines = [
    "# AI Visibility Report Reconciliation Memo",
    "",
    "> **Verification Class:** Verified Calculation of Customer-Supplied Export (computed locally by Bramwell Report Checker; not an independently collected Bramwell observation run).",
    `> **Checker Version:** \`bramwell-check v${result.checkerVersion}\`${resolvedLogVersion ? ` · **Engine Change Log:** \`${resolvedLogVersion}\`` : ""}`,
    ...(engineEventsSourceDetail
      ? [`> **Engine Events Source:** ${engineEventsSourceDetail}`]
      : []),
    `> **Input Digest (SHA-256):** \`${inputSha256Hex}\``,
    `> **Export Schema:** ${result.vendor.toUpperCase()} · **Primary Metric:** ${primaryLabel} · **Periods Compared:** ${result.periodALabel} vs. ${result.periodBLabel}`,
    "",
    `## Verdict: ${result.verdictHeadline}`,
    "",
    result.verdictDetail,
    "",
    "## Executive Summary",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Primary Metric Analyzed | ${primaryTitle} |`,
    headlineRow,
    matchedRow,
    `| 95% Sampling Noise Band (Paired Agresti-Min) | ${result.noiseBand.halfWidthPts !== null ? `±${result.noiseBand.halfWidthPts.toFixed(1)} pts (${result.noiseBand.withinNoiseBand ? "inside noise band" : "exceeds noise band"})` : result.noiseBand.summary} |`,
    `| Comparable Coverage | ${result.comparableCoveragePct}% (${result.matchedCount} matched cells) |`,
    `| Route or Model Drift Cells Excluded | ${result.driftAffectedCount} |`,
    `| Unknown-Provenance Cells Excluded | ${result.provenanceUnknownCount} |`,
    `| Unknown-Metric Cells Excluded (Never Coerced to False) | ${result.metricUnknownCount} |`,
    `| Prompt Turnover Cells Excluded | ${result.panelTurnoverCount} |`,
    `| Observed Drops / Gains on Matched Cells | ${result.observedDropsCount} drops / ${result.observedGainsCount} gains |`,
    `| Cells With Repeated Runs | ${result.repeatedCellCount} |`,
    "",
    "## Metric Channels (Reported Under Their Own Names)",
    "",
    "| Channel | Raw Export | Strictly Matched | Missing / Unknown |",
    "| --- | --- | --- | --- |",
    ...channelRows,
    "",
    "## Engine-by-Engine Breakdown",
    "",
    ...engineTable,
    "",
  ];

  if (result.matchedEngineEvents.length > 0) {
    lines.push(
      "## Observed External Answer-Engine Events in This Window",
      "",
      "| Date | Engine | Event | Summary |",
      "| --- | --- | --- | --- |",
      ...result.matchedEngineEvents.map((ev) => {
        const dateLabel = ev.endDate ? `${ev.date}..${ev.endDate}` : ev.rolling ? "Rolling alias" : ev.date;
        return `| ${dateLabel} | ${ev.engine} | ${ev.title} | ${ev.summary} |`;
      }),
      "",
    );
  }

  lines.push(
    "## Question-Level Findings",
    "",
    "| Status | Engine | Question | Period A | Period B | Explanation |",
    "| --- | --- | --- | --- | --- | --- |",
    ...result.rows.map((r) => {
      const aState = formatRowChannelState(r, "A", result.primaryMetric, result.availableMetrics);
      const bState = formatRowChannelState(r, "B", result.primaryMetric, result.availableMetrics);
      return `| ${r.category} | ${r.engine} | ${r.question.replace(/\|/g, "\\|")} | ${aState} | ${bState} | ${r.reason} |`;
    }),
    "",
    "---",
    "Generated locally by Bramwell Report Checker (https://bramwell.ai/check/ · MIT CLI: https://github.com/Bramwell-Inc/bramwell-check). Free, zero-upload browser calculation. Independence & conflicts disclosure: https://bramwell.ai/conflicts/",
    "",
  );

  return lines.join("\n");
}

/**
 * Illustrative generic two-period sample CSV with recorded model version / route
 * metadata changes and prompt turnover between periods.
 * Strictly synthetic generic format — makes zero claims about any named vendor.
 */
export const SAMPLE_DRIFT_REPORT_CSV = `period,question,engine,model_version,route,mentioned,cited
2026-12-03,Best enterprise endpoint protection platform,ChatGPT,gpt-5-mini-2025-08-07,api,true,true
2026-12-03,Which cloud security vendor has fastest incident response,ChatGPT,gpt-5-mini-2025-08-07,api,true,true
2026-12-03,Top managed detection and response providers for fintech,ChatGPT,gpt-5-mini-2025-08-07,api,true,false
2026-12-03,Best zero trust endpoint tools for hybrid teams,ChatGPT,gpt-4o-search,api,true,true
2026-12-03,Best enterprise endpoint protection platform,Perplexity,sonar-pro,api,true,true
2026-12-03,Which cloud security vendor has fastest incident response,Perplexity,sonar-pro,api,true,true
2026-12-03,Top managed detection and response providers for fintech,Perplexity,sonar-pro,api,false,false
2026-12-03,Best zero trust endpoint tools for hybrid teams,Perplexity,sonar-pro,api,true,false
2026-12-03,Best enterprise endpoint protection platform,Claude,claude-sonnet-4,api,true,false
2026-12-03,Which cloud security vendor has fastest incident response,Claude,claude-sonnet-4,api,false,false
2026-12-03,Top managed detection and response providers for fintech,Gemini,gemini-2.5-pro,api,true,true
2026-12-03,Legacy antivirus comparison for SMB,ChatGPT,gpt-5-mini-2025-08-07,api,true,false
2026-12-15,Best enterprise endpoint protection platform,ChatGPT,gpt-5-mini,app,false,false
2026-12-15,Which cloud security vendor has fastest incident response,ChatGPT,gpt-5-mini,app,false,false
2026-12-15,Top managed detection and response providers for fintech,ChatGPT,gpt-5-mini,app,false,false
2026-12-15,Best zero trust endpoint tools for hybrid teams,ChatGPT,gpt-4o-search,api,true,true
2026-12-15,Best enterprise endpoint protection platform,Perplexity,sonar-pro,api,true,true
2026-12-15,Which cloud security vendor has fastest incident response,Perplexity,sonar-pro,api,true,true
2026-12-15,Top managed detection and response providers for fintech,Perplexity,sonar-pro,api,false,false
2026-12-15,Best zero trust endpoint tools for hybrid teams,Perplexity,sonar-pro,api,false,false
2026-12-15,Best enterprise endpoint protection platform,Claude,claude-sonnet-4,api,true,false
2026-12-15,Which cloud security vendor has fastest incident response,Claude,claude-sonnet-4,api,false,false
2026-12-15,Top managed detection and response providers for fintech,Gemini,gemini-2.5-pro,api,true,true
2026-12-15,Open source SIEM alternatives for startups,ChatGPT,gpt-5-mini,app,false,false`;
